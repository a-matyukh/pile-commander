import { describe, expect, test } from 'bun:test'
import { handle, key_of, UPLOAD_MAX_BYTES, type Deps, type Env } from './index'
import { sign_token, sign_upload_token } from './token'

const env: Env = {
	B2_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com',
	B2_REGION: 'eu-central-003',
	B2_BUCKET: 'pile-commander-eu',
	B2_KEY_ID: '003test0000000000000000001',
	B2_APPLICATION_KEY: 'K003testsecretkeyforvectorsonly0000000',
	FILES_TOKEN_SECRET: 'test-secret-0123456789abcdef0123456789',
	B2_WRITE_KEY_ID: '003test0000000000000000002',
	B2_WRITE_APPLICATION_KEY: 'K003testwritekeyforvectorsonly00000000',
}
const NOW = new Date('2026-12-16T10:00:00.000Z')
const EXPIRES = Math.floor(NOW.getTime() / 1000) + 900
const KEY = 'ws-1/0f6a1d2e-1111-4222-8333-444455556666.png'
const ORIGIN = 'https://files.pile-commander.net'

async function link(key = KEY, expires = EXPIRES): Promise<string> {
	const path = key.split('/').map(encodeURIComponent).join('/')
	return `${ORIGIN}/${path}?e=${expires}&s=${await sign_token(env.FILES_TOKEN_SECRET, key, expires)}`
}

/** A cache, a storage that answers `answer`, and a record of what was asked */
function world(answer: (url: string, init?: RequestInit) => Response, with_cache = true) {
	const kept = new Map<string, Response>()
	const asked: { url: string; range: string | null }[] = []
	const waits: Promise<unknown>[] = []
	const deps: Deps = {
		cache: with_cache
			? {
					match: async (request: RequestInfo | URL) => kept.get(String(request instanceof Request ? request.url : request))?.clone(),
					put: async (request: RequestInfo | URL, response: Response) => {
						kept.set(String(request instanceof Request ? request.url : request), new Response(await response.arrayBuffer(), response))
					},
				} as Deps['cache']
			: null,
		fetch: async (url, init) => {
			asked.push({ url, range: new Headers(init.headers).get('range') })
			return answer(url, init)
		},
		now: () => NOW,
		wait_until: promise => { waits.push(promise) },
	}
	return { deps, kept, asked, settle: () => Promise.all(waits) }
}

const png = () => new Response(new Uint8Array([1, 2, 3, 4]), {
	headers: { 'content-type': 'image/png', 'content-length': '4', etag: '"abc"', 'content-disposition': 'inline' },
})

describe('handle', () => {
	test('a valid link reads the object from the private bucket and passes it on', async () => {
		const w = world(png)
		const response = await handle(new Request(await link()), env, w.deps)
		expect(response.status).toBe(200)
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]))
		expect(response.headers.get('content-type')).toBe('image/png')
		expect(response.headers.get('access-control-allow-origin')).toBe('*')
		expect(response.headers.get('x-content-type-options')).toBe('nosniff')
		expect(w.asked).toHaveLength(1)
		const storage = new URL(w.asked[0]!.url)
		expect(storage.origin).toBe(env.B2_ENDPOINT)
		expect(storage.pathname).toBe(`/pile-commander-eu/${KEY}`)
		expect(storage.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/)
		// the reader's token never reaches the storage
		expect(w.asked[0]!.url).not.toContain('&s=')
	})

	test('an expired, forged or missing token is refused before the bucket is asked', async () => {
		const w = world(png)
		const expired = await link(KEY, Math.floor(NOW.getTime() / 1000) - 1)
		const other_file = (await link()).replace('0f6a1d2e', '1f6a1d2e')
		for (const url of [expired, other_file, `${ORIGIN}/${KEY}`]) {
			expect((await handle(new Request(url), env, w.deps)).status).toBe(403)
		}
		expect(w.asked).toHaveLength(0)
	})

	test('the second reader of a file gets it from the cache, whatever its token', async () => {
		const w = world(png)
		await (await handle(new Request(await link()), env, w.deps)).arrayBuffer()
		await w.settle()
		const later = await link(KEY, EXPIRES + 60)
		const response = await handle(new Request(later), env, w.deps)
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]))
		expect(w.asked).toHaveLength(1)
		// kept for everyone, handed to the reader as theirs alone
		expect(w.kept.get(`${ORIGIN}/${KEY}`)?.headers.get('cache-control')).toContain('public')
		expect(response.headers.get('cache-control')).toContain('private')
		expect(response.headers.get('x-files-cache')).toBe('hit')
	})

	test('a cached file still needs a valid token', async () => {
		const w = world(png)
		await (await handle(new Request(await link()), env, w.deps)).arrayBuffer()
		await w.settle()
		expect((await handle(new Request(`${ORIGIN}/${KEY}?e=${EXPIRES}&s=${'0'.repeat(64)}`), env, w.deps)).status).toBe(403)
	})

	test('a range read (video seeking) goes to the bucket with its range and is not kept', async () => {
		const w = world(() => new Response(new Uint8Array([2, 3]), {
			status: 206,
			headers: { 'content-type': 'video/mp4', 'content-length': '2', 'content-range': 'bytes 1-2/4' },
		}))
		const response = await handle(new Request((await link('ws-1/clip.mp4')), { headers: { range: 'bytes=1-2' } }), env, w.deps)
		expect(response.status).toBe(206)
		expect(response.headers.get('content-range')).toBe('bytes 1-2/4')
		expect(w.asked[0]!.range).toBe('bytes=1-2')
		await w.settle()
		expect(w.kept.size).toBe(0)
	})

	test('without a cache (no custom domain) every read goes to the bucket', async () => {
		const w = world(png, false)
		await (await handle(new Request(await link()), env, w.deps)).arrayBuffer()
		await (await handle(new Request(await link()), env, w.deps)).arrayBuffer()
		expect(w.asked).toHaveLength(2)
	})

	test('a missing object is 404, any other storage failure 502 without its details', async () => {
		const missing = world(() => new Response('<Error>NoSuchKey</Error>', { status: 404 }))
		expect((await handle(new Request(await link()), env, missing.deps)).status).toBe(404)
		const broken = world(() => new Response('<Error>SignatureDoesNotMatch</Error>', { status: 403 }))
		const response = await handle(new Request(await link()), env, broken.deps)
		expect(response.status).toBe(502)
		expect(await response.text()).not.toContain('Signature')
	})

	test('CORS preflight answers, other methods are refused', async () => {
		const w = world(png)
		const preflight = await handle(new Request(await link(), { method: 'OPTIONS' }), env, w.deps)
		expect(preflight.status).toBe(204)
		expect(preflight.headers.get('access-control-allow-headers')).toContain('Range')
		expect((await handle(new Request(await link(), { method: 'DELETE' }), env, w.deps)).status).toBe(405)
		expect(w.asked).toHaveLength(0)
	})
})

const STAGING = 'uploads/blob/0f6a1d2e-1111-4222-8333-444455556666/1f6a1d2e-1111-4222-8333-444455556666.png'

async function upload_link(key = STAGING, size = 4, expires = EXPIRES): Promise<string> {
	return `${ORIGIN}/${key}?e=${expires}&n=${size}&s=${await sign_upload_token(env.FILES_TOKEN_SECRET, key, expires, size)}`
}

function put(url: string, body: Uint8Array<ArrayBuffer>, headers: Record<string, string> = {}): Request {
	return new Request(url, { method: 'PUT', body, headers: { 'content-length': String(body.byteLength), 'content-type': 'image/png', ...headers } })
}

describe('uploads', () => {
	const bytes = new Uint8Array([1, 2, 3, 4])

	test('a signed upload streams the body to the staging key with the write key and its exact length', async () => {
		const seen: { url: string; init: RequestInit; body: Uint8Array }[] = []
		const w = world(() => new Response(null, { status: 200 }))
		w.deps.fetch = async (url, init) => {
			seen.push({ url, init, body: new Uint8Array(await new Response(init.body).arrayBuffer()) })
			return new Response(null, { status: 200 })
		}
		const response = await handle(put(await upload_link(), bytes), env, w.deps)
		expect(response.status).toBe(200)
		expect(response.headers.get('access-control-allow-origin')).toBe('*')
		const storage = new URL(seen[0]!.url)
		expect(storage.pathname).toBe(`/pile-commander-eu/${STAGING}`)
		expect(storage.searchParams.get('X-Amz-Credential')).toStartWith(`${env.B2_WRITE_KEY_ID}/`)
		expect(storage.searchParams.get('X-Amz-SignedHeaders')).toBe('content-length;host')
		expect(new Headers(seen[0]!.init.headers).get('content-length')).toBe('4')
		expect(new Headers(seen[0]!.init.headers).get('content-type')).toBe('image/png')
		expect(seen[0]!.body).toEqual(bytes)
	})

	test('a read link, another size, a tampered expiry or another key cannot write', async () => {
		const w = world(() => new Response(null, { status: 200 }))
		const read = `${ORIGIN}/${STAGING}?e=${EXPIRES}&n=4&s=${await sign_token(env.FILES_TOKEN_SECRET, STAGING, EXPIRES)}`
		const other_size = (await upload_link()).replace('&n=4&', '&n=5&')
		const later = (await upload_link()).replace(`e=${EXPIRES}`, `e=${EXPIRES + 1}`)
		for (const url of [read, other_size, later]) expect((await handle(put(url, bytes), env, w.deps)).status).toBe(403)
		// outside the staging area, even with a valid signature for it
		const outside = 'ws-1/0f6a1d2e-1111-4222-8333-444455556666.png'
		expect((await handle(put(await upload_link(outside), bytes), env, w.deps)).status).toBe(403)
		expect(w.asked).toHaveLength(0)
	})

	test('a body of another length is refused before the storage is asked', async () => {
		const w = world(() => new Response(null, { status: 200 }))
		const response = await handle(put(await upload_link(STAGING, 5), bytes, { 'content-length': '4' }), env, w.deps)
		expect(response.status).toBe(400)
		expect(w.asked).toHaveLength(0)
	})

	test('a file above the Worker limit is not taken here', async () => {
		const w = world(() => new Response(null, { status: 200 }))
		const size = UPLOAD_MAX_BYTES + 1
		const response = await handle(new Request(await upload_link(STAGING, size), { method: 'PUT', body: 'x', headers: { 'content-length': String(size) } }), env, w.deps)
		expect(response.status).toBe(413)
		expect(w.asked).toHaveLength(0)
	})

	test('without the write key uploads answer 503 and reads still work', async () => {
		const w = world(png)
		const reads_only = { ...env, B2_WRITE_KEY_ID: undefined, B2_WRITE_APPLICATION_KEY: undefined }
		expect((await handle(put(await upload_link(), bytes), reads_only, w.deps)).status).toBe(503)
		expect((await handle(new Request(await link()), reads_only, w.deps)).status).toBe(200)
	})

	test('a refusal by the storage is a plain 400, without its details', async () => {
		const w = world(() => new Response('<Error>SignatureDoesNotMatch</Error>', { status: 403 }))
		const response = await handle(put(await upload_link(), bytes), env, w.deps)
		expect(response.status).toBe(400)
		expect(await response.text()).not.toContain('Signature')
	})

	test('CORS lets a page send the upload with its type', async () => {
		const w = world(png)
		const preflight = await handle(new Request(await upload_link(), { method: 'OPTIONS' }), env, w.deps)
		expect(preflight.headers.get('access-control-allow-methods')).toContain('PUT')
		expect(preflight.headers.get('access-control-allow-headers')).toContain('Content-Type')
	})
})

describe('configuration', () => {
	test('without its secrets the Worker serves nothing, so a missing secret is never a known one', async () => {
		const w = world(png)
		for (const missing of ['FILES_TOKEN_SECRET', 'B2_KEY_ID', 'B2_APPLICATION_KEY'] as const) {
			const bare = { ...env, [missing]: undefined } as unknown as Env
			expect((await handle(new Request(await link()), bare, w.deps)).status).toBe(503)
		}
		const short = { ...env, FILES_TOKEN_SECRET: 'short' }
		expect((await handle(new Request(await link()), short, w.deps)).status).toBe(503)
		expect(w.asked).toHaveLength(0)
	})
})

describe('key_of', () => {
	test('decodes each segment and refuses paths that are not keys', () => {
		expect(key_of('/ws/a%20b.png')).toBe('ws/a b.png')
		expect(key_of('/')).toBeNull()
		expect(key_of('/ws/../x')).toBeNull()
		expect(key_of('/ws//x')).toBeNull()
		expect(key_of('/ws/%E0%A4%A')).toBeNull()
	})
})
