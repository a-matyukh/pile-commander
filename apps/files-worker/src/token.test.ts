import { describe, expect, test } from 'bun:test'
import { sign_token, sign_upload_token, verify_token, verify_upload_token } from './token'

/** node:crypto HMAC-SHA256('test-secret', 'v1\nws-1/file.png\n1797000000'), as the backend signs */
const FROM_BACKEND = '77b0e04f858d720de8867d007fab17be2c87a70c042925ea1e521c2540ab07f0'
const NOW = 1_796_999_000

describe('tokens', () => {
	test('the Worker signs exactly as the backend does', async () => {
		expect(await sign_token('test-secret', 'ws-1/file.png', 1_797_000_000)).toBe(FROM_BACKEND)
	})

	test('a valid, unexpired link is accepted', async () => {
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797000000', FROM_BACKEND, NOW)).toBe(true)
	})

	test('an expired link is refused', async () => {
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797000000', FROM_BACKEND, 1_797_000_000)).toBe(false)
	})

	test('the signature does not open another file, another expiry or with another secret', async () => {
		expect(await verify_token('test-secret', 'ws-1/other.png', '1797000000', FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797999999', FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_token('other-secret', 'ws-1/file.png', '1797000000', FROM_BACKEND, NOW)).toBe(false)
	})

	test('a missing or malformed link is refused', async () => {
		expect(await verify_token('test-secret', 'ws-1/file.png', null, FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797000000', null, NOW)).toBe(false)
		expect(await verify_token('test-secret', 'ws-1/file.png', '17e9', FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797000000', 'zz', NOW)).toBe(false)
		expect(await verify_token('test-secret', 'ws-1/file.png', '1797000000', FROM_BACKEND.slice(2), NOW)).toBe(false)
	})
})

/** node:crypto HMAC-SHA256('test-secret', 'put1\nuploads/blob/ws/id.png\n1797000000\n1234') */
const UPLOAD_FROM_BACKEND = '48183983f7e2013f9aca541103adf9449d0284ab1440d6f6e8a9309b21b0d551'

describe('upload tokens', () => {
	const key = 'uploads/blob/ws/id.png'

	test('the Worker signs an upload exactly as the backend does', async () => {
		expect(await sign_upload_token('test-secret', key, 1_797_000_000, 1234)).toBe(UPLOAD_FROM_BACKEND)
	})

	test('an upload link holds only for its key, expiry and size', async () => {
		expect(await verify_upload_token('test-secret', key, '1797000000', '1234', UPLOAD_FROM_BACKEND, NOW)).toBe(true)
		expect(await verify_upload_token('test-secret', key, '1797000000', '1235', UPLOAD_FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_upload_token('test-secret', key, '1797000000', null, UPLOAD_FROM_BACKEND, NOW)).toBe(false)
		expect(await verify_upload_token('test-secret', key, '1797000000', '1234', UPLOAD_FROM_BACKEND, 1_797_000_000)).toBe(false)
	})

	test('a read link never opens a write, nor a write link a read', async () => {
		const read = await sign_token('test-secret', key, 1_797_000_000)
		expect(await verify_upload_token('test-secret', key, '1797000000', '1234', read, NOW)).toBe(false)
		expect(await verify_token('test-secret', key, '1797000000', UPLOAD_FROM_BACKEND, NOW)).toBe(false)
	})
})
