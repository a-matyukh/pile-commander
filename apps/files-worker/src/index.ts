import { presign_get, presign_put, type StorageConfig } from './storage'
import { verify_token, verify_upload_token } from './token'

/**
 * Cloud files on our own address: `GET /<key>?e=<expiry>&s=<signature>`.
 *
 * Some networks block the storage's own domain (Backblaze B2 in Belarus
 * without a VPN) but not Cloudflare. The backend hands out links to this
 * Worker instead of presigned storage URLs (apps/backend/src/files_worker.ts);
 * the Worker checks the link (token.ts), reads the object from the private
 * bucket with its own key (storage.ts) and passes it on.
 *
 * Objects never change under their key (every upload gets a new one), so a
 * whole-file answer is kept in the edge cache by the key alone, without the
 * token, and served to the next holder of a valid link. The Cache API works
 * on a custom domain only; without one (`*.workers.dev`) it does nothing and every read
 * goes to the bucket.
 *
 * Uploads come the same way for networks that block the storage:
 * `PUT /<staging key>?e=<expiry>&n=<size>&s=<signature>`, only into the
 * staging area (`uploads/blob/…`), with the exact size the backend checked
 * the quota for. The Worker writes with a second, write-only key limited to
 * `uploads/`; the backend's finalize copies the object out as before.
 */

export type Env = {
	B2_ENDPOINT: string
	B2_REGION: string
	B2_BUCKET: string
	B2_KEY_ID: string
	B2_APPLICATION_KEY: string
	FILES_TOKEN_SECRET: string
	/** write-only, limited to `uploads/`; without them uploads answer 503 */
	B2_WRITE_KEY_ID?: string
	B2_WRITE_APPLICATION_KEY?: string
}

/** What the Worker needs from its platform, so tests can stand in for it */
export type Deps = {
	cache: Pick<Cache, 'match' | 'put'> | null
	fetch: (url: string, init: RequestInit) => Promise<Response>
	now: () => Date
	wait_until: (promise: Promise<unknown>) => void
}

/** The edge cache keeps an object up to this size (Cloudflare's limit is 512 MB) */
export const CACHE_MAX_BYTES = 512 * 1024 * 1024

/** How long the Worker's own storage link lives: it is used at once */
const STORAGE_LINK_SECONDS = 60

/** Headers of the storage's answer that the reader gets */
const PASSED_HEADERS = [
	'content-type',
	'content-length',
	'content-range',
	'content-disposition',
	'accept-ranges',
	'etag',
	'last-modified',
]

const CORS: Record<string, string> = {
	'access-control-allow-origin': '*',
	'access-control-allow-methods': 'GET, HEAD, PUT, OPTIONS',
	'access-control-allow-headers': 'Range, Content-Type',
	'access-control-expose-headers': 'Content-Length, Content-Range, Content-Type, Content-Disposition, ETag',
	'access-control-max-age': '86400',
}

/** Nothing in a stored file may run as a page on this address */
const SAFETY: Record<string, string> = {
	'x-content-type-options': 'nosniff',
	'content-security-policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
	'cross-origin-resource-policy': 'cross-origin',
}

function plain(status: number, text: string): Response {
	return new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...CORS, ...SAFETY } })
}

/** The object key from the path, or null when the path is not one */
export function key_of(pathname: string): string | null {
	const segments = pathname.replace(/^\/+/, '').split('/')
	if (!segments[0]) return null
	try {
		const decoded = segments.map(segment => decodeURIComponent(segment))
		if (decoded.some(segment => !segment || segment === '.' || segment === '..')) return null
		return decoded.join('/')
	} catch {
		return null
	}
}

function storage_config(env: Env): StorageConfig {
	return {
		endpoint: env.B2_ENDPOINT,
		region: env.B2_REGION,
		bucket: env.B2_BUCKET,
		key_id: env.B2_KEY_ID,
		application_key: env.B2_APPLICATION_KEY,
	}
}

/** The staging keys the backend registers (apps/backend/src/uploads.ts STAGING_KEY_RE, blobs only) */
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export const UPLOAD_KEY_RE = new RegExp(`^uploads/blob/${UUID}/${UUID}(\\.[a-z0-9]{1,16})?$`)

/**
 * One request body through this Worker is capped by Cloudflare (100 MB on
 * the Free and Pro plans); the backend sends larger files straight to the
 * storage (files_worker.ts WORKER_UPLOAD_MAX_BYTES, the same number)
 */
export const UPLOAD_MAX_BYTES = 95_000_000

/** A reader's answer: what the storage said, plus CORS and the safety headers */
function for_reader(source: Response, body: BodyInit | null, cache_control: string): Response {
	const headers = new Headers({ ...CORS, ...SAFETY, 'cache-control': cache_control })
	for (const name of PASSED_HEADERS) {
		const value = source.headers.get(name)
		if (value !== null) headers.set(name, value)
	}
	return new Response(body, { status: source.status, headers })
}

/** Whether a whole-file read came from the edge cache: for measuring, nothing reads it */
function with_cache_state(response: Response, state: 'hit' | 'miss'): Response {
	response.headers.set('x-files-cache', state)
	return response
}

/** The token secret and the bucket key are set (as Worker secrets) and usable */
export function configured(env: Env): boolean {
	return (env.FILES_TOKEN_SECRET ?? '').length >= 32 && !!env.B2_KEY_ID && !!env.B2_APPLICATION_KEY && !!env.B2_BUCKET
}

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
	// a missing secret must never become a known one ("undefined")
	if (!configured(env)) return plain(503, 'Not configured')
	if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
	if (request.method === 'PUT') return handle_upload(request, env, deps)
	if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, 'Method not allowed')

	const url = new URL(request.url)
	const key = key_of(url.pathname)
	if (!key) return plain(404, 'Not found')
	const now = deps.now()
	const allowed = await verify_token(
		env.FILES_TOKEN_SECRET,
		key,
		url.searchParams.get('e'),
		url.searchParams.get('s'),
		Math.floor(now.getTime() / 1000),
	)
	if (!allowed) return plain(403, 'This link has expired or is not valid')

	const range = request.headers.get('range')
	// whole-file reads only: a range answer is served and not kept
	const cacheable = request.method === 'GET' && !range && deps.cache !== null
	const cache_key = new Request(`${url.origin}${url.pathname}`, { method: 'GET' })
	if (cacheable) {
		const hit = await deps.cache!.match(cache_key)
		if (hit) return with_cache_state(for_reader(hit, hit.body, 'private, max-age=3600'), 'hit')
	}

	const link = await presign_get(storage_config(env), key, STORAGE_LINK_SECONDS, now)
	const upstream = await deps.fetch(link, { method: request.method, headers: range ? { range } : {} })
	if (upstream.status === 404) return plain(404, 'Not found')
	if (!upstream.ok && upstream.status !== 304) {
		if (upstream.status === 416) return for_reader(upstream, null, 'no-store')
		return plain(502, 'Storage did not answer')
	}

	const size = Number(upstream.headers.get('content-length') ?? NaN)
	if (cacheable && upstream.status === 200 && upstream.body && size >= 0 && size <= CACHE_MAX_BYTES) {
		const [to_reader, to_cache] = upstream.body.tee()
		const kept = for_reader(upstream, to_cache, 'public, max-age=31536000, immutable')
		deps.wait_until(deps.cache!.put(cache_key, kept).catch(() => {}))
		return with_cache_state(for_reader(upstream, to_reader, 'private, max-age=3600'), 'miss')
	}
	return for_reader(upstream, request.method === 'HEAD' ? null : upstream.body, 'private, max-age=3600')
}

/** PUT: the body goes to the staging key, exactly the signed size, nothing else */
async function handle_upload(request: Request, env: Env, deps: Deps): Promise<Response> {
	if (!env.B2_WRITE_KEY_ID || !env.B2_WRITE_APPLICATION_KEY) return plain(503, 'Uploads are not configured')
	const url = new URL(request.url)
	const key = key_of(url.pathname)
	if (!key || !UPLOAD_KEY_RE.test(key)) return plain(403, 'Not an upload address')
	const size = url.searchParams.get('n')
	const now = deps.now()
	const allowed = await verify_upload_token(
		env.FILES_TOKEN_SECRET,
		key,
		url.searchParams.get('e'),
		size,
		url.searchParams.get('s'),
		Math.floor(now.getTime() / 1000),
	)
	if (!allowed) return plain(403, 'This link has expired or is not valid')
	const length = Number(size)
	if (length > UPLOAD_MAX_BYTES) return plain(413, 'Too large for this address')
	// the storage checks the signed length too; refusing here spares the bytes
	if (request.headers.get('content-length') !== size) return plain(400, 'The body is not the announced size')

	const config: StorageConfig = { ...storage_config(env), key_id: env.B2_WRITE_KEY_ID, application_key: env.B2_WRITE_APPLICATION_KEY }
	const link = await presign_put(config, key, length, STORAGE_LINK_SECONDS, now)
	const headers: Record<string, string> = { 'content-length': size! }
	const type = request.headers.get('content-type')
	if (type) headers['content-type'] = type
	const upstream = await deps.fetch(link, { method: 'PUT', headers, body: request.body })
	if (upstream.ok) return new Response(null, { status: 200, headers: { ...CORS, ...SAFETY } })
	// a refused signature here means the body did not match the signed length
	if (upstream.status === 400 || upstream.status === 403) return plain(400, 'The storage refused the upload')
	return plain(502, 'Storage did not answer')
}

type WorkerContext = { waitUntil(promise: Promise<unknown>): void }

export default {
	fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
		const edge = (globalThis as { caches?: { default?: Cache } }).caches?.default ?? null
		return handle(request, env, {
			cache: edge,
			fetch: (input, init) => fetch(input, init),
			now: () => new Date(),
			wait_until: promise => ctx.waitUntil(promise),
		})
	},
}
