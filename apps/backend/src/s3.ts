import { S3Client } from "bun";
import type { Env } from "./env";
import { create_s3_copy, type ObjectCopy, type S3CopyConfig } from "./s3_copy";
import { create_worker_get, create_worker_put } from "./files_worker";
import { create_get_presign, create_sized_presign, type GetPresign, type SizedPresign } from "./s3_presign";

/**
 * Bun's S3 client plus what it does not offer: a server-side copy
 * (s3_copy.ts) — finalize and fork re-keying copy inside the storage, with
 * no bytes through this process — and an upload URL good for one exact size
 * (s3_presign.ts). All speak the plain S3 API, so the store stays swappable
 */
export type Storage = S3Client & {
	copy: ObjectCopy;
	presign_sized: SizedPresign;
	/**
	 * a download link for a reader: it says how the object answers
	 * (s3_presign.ts), through the files Worker when one is set (files_worker.ts)
	 */
	presign_get: GetPresign;
};

export function storage_config(env: Env): S3CopyConfig {
	return {
		endpoint: env.b2_endpoint,
		region: env.b2_region,
		bucket: env.b2_bucket,
		access_key_id: env.b2_key_id,
		secret_access_key: env.b2_application_key,
	};
}

// Backblaze B2 speaks the S3-compatible API; Bun's native client handles
// signing, presigning and multipart — no AWS SDK involved
export function create_s3(env: Env): Storage {
	const client = new S3Client({
		endpoint: env.b2_endpoint,
		region: env.b2_region,
		bucket: env.b2_bucket,
		accessKeyId: env.b2_key_id,
		secretAccessKey: env.b2_application_key,
	});
	return Object.assign(client, {
		copy: create_s3_copy(storage_config(env)),
		presign_sized: env.files_worker?.uploads
			? create_worker_put(env.files_worker, create_sized_presign(storage_config(env)))
			: create_sized_presign(storage_config(env)),
		presign_get: env.files_worker ? create_worker_get(env.files_worker) : create_get_presign(storage_config(env)),
	});
}
