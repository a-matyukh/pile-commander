/**
 * The short-lived permission to read one stored object through this Worker.
 *
 * The backend decides who may read a file (presign, blobs.ts) and, instead
 * of a presigned storage URL, hands out `/<key>?e=<expiry>&s=<signature>`:
 * an HMAC-SHA256 over the key and the expiry with a secret the backend and
 * the Worker share (FILES_TOKEN_SECRET). The Worker only checks it, so who
 * may read stays decided in one place.
 *
 * The backend signs with node:crypto (apps/backend/src/files_worker.ts);
 * both sides are held to the same fixed vector in their tests.
 */

const encoder = new TextEncoder()

/** What is signed: a version, the object key (decoded), the expiry in Unix seconds */
export function token_message(key: string, expires_at: number): string {
	return `v1\n${key}\n${expires_at}`
}

function hex(bytes: ArrayBuffer): string {
	return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}

function from_hex(text: string): Uint8Array<ArrayBuffer> | null {
	if (!/^(?:[0-9a-f]{2})+$/.test(text)) return null
	const out = new Uint8Array(new ArrayBuffer(text.length / 2))
	for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16)
	return out
}

async function hmac_key(secret: string, usage: KeyUsage): Promise<CryptoKey> {
	return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}

export async function sign_token(secret: string, key: string, expires_at: number): Promise<string> {
	const signature = await crypto.subtle.sign('HMAC', await hmac_key(secret, 'sign'), encoder.encode(token_message(key, expires_at)))
	return hex(signature)
}

/**
 * Whether `signature` is the backend's for this key and expiry, and the
 * expiry has not passed. `crypto.subtle.verify` compares in constant time
 */
export async function verify_token(
	secret: string,
	key: string,
	expires_at: string | null,
	signature: string | null,
	now_seconds: number,
): Promise<boolean> {
	if (!expires_at || !signature || !/^\d{1,12}$/.test(expires_at)) return false
	const expiry = Number(expires_at)
	if (expiry <= now_seconds) return false
	const bytes = from_hex(signature)
	if (!bytes || bytes.length !== 32) return false
	return crypto.subtle.verify('HMAC', await hmac_key(secret, 'verify'), bytes, encoder.encode(token_message(key, expiry)))
}
