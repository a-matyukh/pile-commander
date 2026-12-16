/**
 * Reading from the private bucket: a presigned GET (AWS Signature Version 4,
 * query form) the Worker makes for itself, with WebCrypto. The same request
 * as apps/backend/src/s3_presign.ts makes for a reader today, held to the
 * same output in storage.test.ts, including how the object answers
 * (`response-content-type`, `response-content-disposition`).
 */

export type StorageConfig = {
	/** e.g. https://s3.eu-central-003.backblazeb2.com */
	endpoint: string
	region: string
	bucket: string
	key_id: string
	application_key: string
}

const encoder = new TextEncoder()

/** RFC 3986, as SigV4 wants it: everything but unreserved characters is escaped */
function encode_part(value: string): string {
	return encodeURIComponent(value).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
}

/** A key as a path, each segment escaped (s3_copy.ts `encode_key`) */
export function encode_key(key: string): string {
	return key.split('/').map(encode_part).join('/')
}

function amz_date(now: Date): string {
	return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function hex(bytes: ArrayBuffer): string {
	return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('')
}

async function hmac(key: ArrayBuffer | Uint8Array<ArrayBuffer>, data: string): Promise<ArrayBuffer> {
	const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
	return crypto.subtle.sign('HMAC', imported, encoder.encode(data))
}

/**
 * How a stored object answers (s3_presign.ts `response_overrides`, which
 * says why): pictures, video, sound and PDF in place with the type their
 * extension stands for, everything else as a download
 */
const SHOWN_IN_PLACE: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	bmp: 'image/bmp',
	avif: 'image/avif',
	mp4: 'video/mp4',
	webm: 'video/webm',
	mov: 'video/quicktime',
	mkv: 'video/x-matroska',
	ogv: 'video/ogg',
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	ogg: 'audio/ogg',
	flac: 'audio/flac',
	m4a: 'audio/mp4',
	aac: 'audio/aac',
	pdf: 'application/pdf',
}

export function response_overrides(key: string): Record<string, string> {
	const ext = /\.([a-z0-9]{1,16})$/i.exec(key)?.[1]?.toLowerCase() ?? ''
	const type = SHOWN_IN_PLACE[ext]
	return type
		? { 'response-content-type': type, 'response-content-disposition': 'inline' }
		: { 'response-content-disposition': 'attachment' }
}

type SignInput = {
	method: string
	key: string
	/** headers the request must carry with exactly these values, besides host */
	signed_headers: Record<string, string>
	query: Record<string, string>
	expires_in: number
	now: Date
}

/** A SigV4 presigned URL, query form, UNSIGNED-PAYLOAD (s3_presign.ts `presign_v4`) */
async function presign(config: StorageConfig, input: SignInput): Promise<string> {
	const base = new URL(/^https?:\/\//.test(config.endpoint) ? config.endpoint : `https://${config.endpoint}`)
	const path = `/${encode_key(config.bucket)}/${encode_key(input.key)}`
	const stamp = amz_date(input.now)
	const date = stamp.slice(0, 8)
	const scope = `${date}/${config.region}/s3/aws4_request`
	const headers: Record<string, string> = { host: base.host }
	for (const [name, value] of Object.entries(input.signed_headers)) headers[name.toLowerCase()] = value
	const names = Object.keys(headers).sort()
	const query: [string, string][] = [
		['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
		['X-Amz-Credential', `${config.key_id}/${scope}`],
		['X-Amz-Date', stamp],
		['X-Amz-Expires', String(input.expires_in)],
		['X-Amz-SignedHeaders', names.join(';')],
		...Object.entries(input.query),
	]
	const canonical_query = query.map(([name, value]) => `${encode_part(name)}=${encode_part(value)}`).sort().join('&')
	const canonical_request = [
		input.method,
		path,
		canonical_query,
		names.map(name => `${name}:${headers[name]!.trim().replace(/\s+/g, ' ')}\n`).join(''),
		names.join(';'),
		'UNSIGNED-PAYLOAD',
	].join('\n')
	const string_to_sign = [
		'AWS4-HMAC-SHA256',
		stamp,
		scope,
		hex(await crypto.subtle.digest('SHA-256', encoder.encode(canonical_request))),
	].join('\n')
	const k_date = await hmac(encoder.encode(`AWS4${config.application_key}`), date)
	const k_region = await hmac(k_date, config.region)
	const k_service = await hmac(k_region, 's3')
	const k_signing = await hmac(k_service, 'aws4_request')
	const signature = hex(await hmac(k_signing, string_to_sign))
	return `${base.origin}${path}?${canonical_query}&X-Amz-Signature=${signature}`
}

/** GET /<bucket>/<key>, path-style, good for `expires_in` seconds */
export function presign_get(config: StorageConfig, key: string, expires_in: number, now: Date): Promise<string> {
	return presign(config, { method: 'GET', key, signed_headers: {}, query: response_overrides(key), expires_in, now })
}

/**
 * PUT /<bucket>/<key> good for exactly `size` bytes: the length is signed,
 * so the storage refuses a body of any other size (s3_presign.ts
 * `create_sized_presign`)
 */
export function presign_put(config: StorageConfig, key: string, size: number, expires_in: number, now: Date): Promise<string> {
	return presign(config, { method: 'PUT', key, signed_headers: { 'content-length': String(size) }, query: {}, expires_in, now })
}
