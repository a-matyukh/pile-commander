import { describe, expect, test } from 'bun:test'
import { encode_key, presign_get, presign_put, response_overrides } from './storage'

/** Test credentials, not a real key */
const config = {
	endpoint: 'https://s3.eu-central-003.backblazeb2.com',
	region: 'eu-central-003',
	bucket: 'pile-commander-eu',
	key_id: '003test0000000000000000001',
	application_key: 'K003testsecretkeyforvectorsonly0000000',
}
const now = new Date('2026-12-16T10:20:30.000Z')

/**
 * The backend's own presign (apps/backend/src/s3_presign.ts
 * `create_get_presign`) for the same keys, time and credentials: the Worker
 * must ask the storage exactly as the backend does today
 */
const FROM_BACKEND = {
	png: 'https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/ws-1/0f6a1d2e-1111-4222-8333-444455556666.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=003test0000000000000000001%2F20261216%2Feu-central-003%2Fs3%2Faws4_request&X-Amz-Date=20261216T102030Z&X-Amz-Expires=60&X-Amz-SignedHeaders=host&response-content-disposition=inline&response-content-type=image%2Fpng&X-Amz-Signature=bd87bd665854f3341af68a236c1311a3a6dc248d863b3d48f344bcfca0c96a17',
	thumb: 'https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/deriv/ws/blob/thumb.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=003test0000000000000000001%2F20261216%2Feu-central-003%2Fs3%2Faws4_request&X-Amz-Date=20261216T102030Z&X-Amz-Expires=60&X-Amz-SignedHeaders=host&response-content-disposition=inline&response-content-type=image%2Fwebp&X-Amz-Signature=c860f896fdddb78d00954557dd5c7387d84a9d53bea64bba5f42c7190ffcae23',
	text: 'https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/ws/a%20b%20%281%29%21.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=003test0000000000000000001%2F20261216%2Feu-central-003%2Fs3%2Faws4_request&X-Amz-Date=20261216T102030Z&X-Amz-Expires=60&X-Amz-SignedHeaders=host&response-content-disposition=attachment&X-Amz-Signature=6f31af0d705cc627196129c179f8d728b8dabf77c818c254648771e137d48e73',
}

describe('presign_get', () => {
	test('signs a picture exactly as the backend does, shown in place with its type', async () => {
		expect(await presign_get(config, 'ws-1/0f6a1d2e-1111-4222-8333-444455556666.png', 60, now)).toBe(FROM_BACKEND.png)
	})

	test('signs a preview under deriv/ the same way', async () => {
		expect(await presign_get(config, 'deriv/ws/blob/thumb.webp', 60, now)).toBe(FROM_BACKEND.thumb)
	})

	test('escapes a key with spaces and RFC 3986 characters, and hands other files over as downloads', async () => {
		expect(await presign_get(config, 'ws/a b (1)!.txt', 60, now)).toBe(FROM_BACKEND.text)
	})
})

describe('response_overrides', () => {
	test('a stored HTML or SVG file never answers as a page', () => {
		expect(response_overrides('ws/page.html')).toEqual({ 'response-content-disposition': 'attachment' })
		expect(response_overrides('ws/logo.svg')).toEqual({ 'response-content-disposition': 'attachment' })
		expect(response_overrides('ws/clip.MP4')).toEqual({ 'response-content-type': 'video/mp4', 'response-content-disposition': 'inline' })
	})
})

test('encode_key escapes each segment and keeps the slashes', () => {
	expect(encode_key('ws/a b/c?.png')).toBe('ws/a%20b/c%3F.png')
})

/** apps/backend/src/s3_presign.ts `create_sized_presign`, same key, size, time and test credentials */
const PUT_FROM_BACKEND = 'https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/uploads/blob/0f6a1d2e-1111-4222-8333-444455556666/1f6a1d2e-1111-4222-8333-444455556666.png?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=003test0000000000000000002%2F20261216%2Feu-central-003%2Fs3%2Faws4_request&X-Amz-Date=20261216T102030Z&X-Amz-Expires=60&X-Amz-SignedHeaders=content-length%3Bhost&X-Amz-Signature=e98cff293fbbd7303c7591e01197c09ae8df2e225bfe9ffde4cb1dfd0c5414d7'

test('presign_put signs the exact length as the backend does', async () => {
	const write = { ...config, key_id: '003test0000000000000000002', application_key: 'K003testwritekeyforvectorsonly00000000' }
	const key = 'uploads/blob/0f6a1d2e-1111-4222-8333-444455556666/1f6a1d2e-1111-4222-8333-444455556666.png'
	expect(await presign_put(write, key, 1234, 60, now)).toBe(PUT_FROM_BACKEND)
})
