import { describe, expect, test } from "bun:test";
import { create_worker_get, create_worker_put, files_worker_from, sign_files_token, sign_upload_token, WORKER_UPLOAD_MAX_BYTES } from "./files_worker";

/** The same vector the Worker's token.test.ts holds its WebCrypto signing to */
const VECTOR = "77b0e04f858d720de8867d007fab17be2c87a70c042925ea1e521c2540ab07f0";

describe("files Worker links", () => {
	test("the backend signs the same text as the Worker checks", () => {
		expect(sign_files_token("test-secret", "ws-1/file.png", 1_797_000_000)).toBe(VECTOR);
	});

	test("a link names the Worker, the escaped key, the expiry and the signature", () => {
		const now = () => new Date("2026-12-16T10:00:00.000Z");
		const get = create_worker_get({ url: "https://files.pile-commander.workers.dev/", token_secret: "test-secret" }, now);
		const link = new URL(get("ws-1/a b.png", 900));
		const expires_at = Math.floor(now().getTime() / 1000) + 900;
		expect(link.origin).toBe("https://files.pile-commander.workers.dev");
		expect(link.pathname).toBe("/ws-1/a%20b.png");
		expect(link.searchParams.get("e")).toBe(String(expires_at));
		expect(link.searchParams.get("s")).toBe(sign_files_token("test-secret", "ws-1/a b.png", expires_at));
		// nothing of the storage or its key leaks into the reader's link
		expect(link.search).not.toContain("Amz");
	});
});

describe("files_worker_from", () => {
	const secret = "0123456789abcdef0123456789abcdef";

	test("unset means presigned links, as before", () => {
		expect(files_worker_from({})).toBeNull();
		expect(files_worker_from({ FILES_WORKER_URL: "  " })).toBeNull();
	});

	test("a URL and a long secret turn it on", () => {
		expect(files_worker_from({ FILES_WORKER_URL: "https://files.pile-commander.workers.dev/", FILES_TOKEN_SECRET: secret }))
			.toEqual({ url: "https://files.pile-commander.workers.dev", token_secret: secret, uploads: false });
		expect(files_worker_from({ FILES_WORKER_URL: "http://localhost:8787", FILES_TOKEN_SECRET: secret })?.url)
			.toBe("http://localhost:8787");
	});

	test("a URL without a usable secret, or not https, stops the start", () => {
		expect(() => files_worker_from({ FILES_WORKER_URL: "https://files.example" })).toThrow("FILES_TOKEN_SECRET");
		expect(() => files_worker_from({ FILES_WORKER_URL: "https://files.example", FILES_TOKEN_SECRET: "short" })).toThrow("FILES_TOKEN_SECRET");
		expect(() => files_worker_from({ FILES_WORKER_URL: "http://files.example", FILES_TOKEN_SECRET: secret })).toThrow("https");
		expect(() => files_worker_from({ FILES_WORKER_URL: "files", FILES_TOKEN_SECRET: secret })).toThrow("not a URL");
	});
});

describe("files Worker uploads", () => {
	const now = () => new Date("2026-12-16T10:00:00.000Z");
	const config = { url: "https://files.pile-commander.workers.dev", token_secret: "test-secret", uploads: true };
	const direct = (input: { key: string }) => `https://s3.example/bucket/${input.key}?X-Amz-Signature=direct`;
	const key = "uploads/blob/0f6a1d2e-1111-4222-8333-444455556666/1f6a1d2e-1111-4222-8333-444455556666.png";

	test("the backend signs an upload as the Worker checks it", () => {
		// the Worker's token.test.ts holds its WebCrypto signing to the same vector
		expect(sign_upload_token("test-secret", "uploads/blob/ws/id.png", 1_797_000_000, 1234))
			.toBe("48183983f7e2013f9aca541103adf9449d0284ab1440d6f6e8a9309b21b0d551");
	});

	test("an upload up to the Worker limit gets a Worker link with its exact size", () => {
		const put = create_worker_put(config, direct, now);
		const link = new URL(put({ key, content_length: 1234, expires_in: 3600 }));
		const expires_at = Math.floor(now().getTime() / 1000) + 3600;
		expect(link.origin).toBe(config.url);
		expect(link.pathname).toBe(`/${key}`);
		expect(link.searchParams.get("n")).toBe("1234");
		expect(link.searchParams.get("s")).toBe(sign_upload_token("test-secret", key, expires_at, 1234));
		expect(put({ key, content_length: WORKER_UPLOAD_MAX_BYTES, expires_in: 60 })).toStartWith(config.url);
	});

	test("a larger file goes straight to the storage", () => {
		const put = create_worker_put(config, direct, now);
		expect(put({ key, content_length: WORKER_UPLOAD_MAX_BYTES + 1, expires_in: 60 })).toContain("X-Amz-Signature=direct");
	});

	test("FILES_WORKER_UPLOADS turns uploads on, off by default, anything else stops the start", () => {
		const base = { FILES_WORKER_URL: "https://files.example", FILES_TOKEN_SECRET: "0123456789abcdef0123456789abcdef" };
		expect(files_worker_from(base)?.uploads).toBe(false);
		expect(files_worker_from({ ...base, FILES_WORKER_UPLOADS: "on" })?.uploads).toBe(true);
		expect(files_worker_from({ ...base, FILES_WORKER_UPLOADS: "off" })?.uploads).toBe(false);
		expect(() => files_worker_from({ ...base, FILES_WORKER_UPLOADS: "yes" })).toThrow("on or off");
	});
});
