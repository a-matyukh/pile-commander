import { createHmac } from "node:crypto";
import { encode_key } from "./s3_copy";
import type { GetPresign } from "./s3_presign";

/**
 * Download links through our own Worker (apps/files-worker) instead of
 * presigned storage URLs: some networks block the storage's domain
 * (Backblaze B2 in Belarus without a VPN) but not Cloudflare.
 *
 * The link is `<worker>/<key>?e=<expiry>&s=<signature>`, an HMAC-SHA256
 * over the key and the expiry with FILES_TOKEN_SECRET, which only the
 * backend and the Worker hold. Who may read a file is decided here, as
 * before; the Worker only checks the link, reads the object from the
 * private bucket and answers as the presigned URL would have
 * (`response_overrides`). Same lifetime as a presigned GET.
 *
 * Off unless FILES_WORKER_URL is set (env.ts): links then stay presigned.
 */

export type FilesWorkerConfig = {
	/** e.g. https://files.pile-commander.workers.dev */
	url: string;
	/** shared with the Worker; at least 32 characters */
	token_secret: string;
};

/** What is signed; the Worker's token.ts signs and checks the same text */
export function token_message(key: string, expires_at: number): string {
	return `v1\n${key}\n${expires_at}`;
}

export function sign_files_token(secret: string, key: string, expires_at: number): string {
	return createHmac("sha256", secret).update(token_message(key, expires_at), "utf8").digest("hex");
}

/** A `GetPresign` that answers with Worker links (s3.ts picks it when configured) */
export function create_worker_get(config: FilesWorkerConfig, now: () => Date = () => new Date()): GetPresign {
	const base = config.url.replace(/\/+$/, "");
	return (key, expires_in) => {
		const expires_at = Math.floor(now().getTime() / 1000) + expires_in;
		const signature = sign_files_token(config.token_secret, key, expires_at);
		return `${base}/${encode_key(key)}?e=${expires_at}&s=${signature}`;
	};
}

/**
 * FILES_WORKER_URL and FILES_TOKEN_SECRET, or null when the first is unset.
 * A URL without a usable secret stops the start: links nobody can open
 */
export function files_worker_from(source: Record<string, string | undefined>): FilesWorkerConfig | null {
	const url = source.FILES_WORKER_URL?.trim();
	if (!url) return null;
	let parsed: URL;
	try {
		parsed = new URL(url);
	} catch {
		throw new Error("FILES_WORKER_URL is not a URL");
	}
	const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
	if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) {
		throw new Error("FILES_WORKER_URL must be https");
	}
	const token_secret = source.FILES_TOKEN_SECRET?.trim() ?? "";
	if (token_secret.length < 32) {
		throw new Error("FILES_WORKER_URL is set: FILES_TOKEN_SECRET must be at least 32 characters");
	}
	return { url: parsed.origin, token_secret };
}
