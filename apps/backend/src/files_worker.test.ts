import { describe, expect, test } from "bun:test";
import { create_worker_get, files_worker_from, sign_files_token } from "./files_worker";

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
			.toEqual({ url: "https://files.pile-commander.workers.dev", token_secret: secret });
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
