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

/**
 * What an upload link signs: its own prefix, so a read link never opens a
 * write; the staging key, the expiry, and the exact size in bytes
 */
export function upload_message(key: string, expires_at: number, size: number): string {
	return `put1\n${key}\n${expires_at}\n${size}`
}

async function sign(secret: string, message: string): Promise<string> {
	return hex(await crypto.subtle.sign('HMAC', await hmac_key(secret, 'sign'), encoder.encode(message)))
}

export async function sign_token(secret: string, key: string, expires_at: number): Promise<string> {
	return sign(secret, token_message(key, expires_at))
}

export async function sign_upload_token(secret: string, key: string, expires_at: number, size: number): Promise<string> {
	return sign(secret, upload_message(key, expires_at, size))
}

/** The expiry as a number if it is one and has not passed */
function live_expiry(expires_at: string | null, now_seconds: number): number | null {
	if (!expires_at || !/^\d{1,12}$/.test(expires_at)) return null
	const expiry = Number(expires_at)
	return expiry > now_seconds ? expiry : null
}

async function matches(secret: string, message: string, signature: string | null): Promise<boolean> {
	const bytes = signature ? from_hex(signature) : null
	if (!bytes || bytes.length !== 32) return false
	return crypto.subtle.verify('HMAC', await hmac_key(secret, 'verify'), bytes, encoder.encode(message))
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
	const expiry = live_expiry(expires_at, now_seconds)
	return expiry !== null && matches(secret, token_message(key, expiry), signature)
}

/** The same for an upload link, which also names the exact size */
export async function verify_upload_token(
	secret: string,
	key: string,
	expires_at: string | null,
	size: string | null,
	signature: string | null,
	now_seconds: number,
): Promise<boolean> {
	const expiry = live_expiry(expires_at, now_seconds)
	if (expiry === null || !size || !/^\d{1,15}$/.test(size)) return false
	return matches(secret, upload_message(key, expiry, Number(size)), signature)
}
