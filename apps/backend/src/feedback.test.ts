import { ai_env } from "./env";
import { describe, expect, test } from "bun:test";
import { ApiError } from "./auth";
import type { Env } from "./env";
import {
	FEEDBACK_ATTACHMENT_MAX,
	FEEDBACK_ATTACHMENT_MAX_BYTES,
	FEEDBACK_MESSAGE_MAX,
	delete_feedback,
	handle_feedback,
	prune_feedback_attachments,
	prune_feedback_notes,
	erase_feedback_of,
	type EraseFeedback,
	normalize_feedback_attachments,
	normalize_feedback_category,
	normalize_feedback_message,
	type DeleteFeedback,
	type FeedbackDeps,
	type FeedbackInsert,
	type PruneFeedback,
	type FeedbackUpload,
	type SignUploads,
} from "./feedback";

function feedback_env(overrides: Partial<Env> = {}): Env {
	return {
		port: 3000,
		supabase_url: "https://proj.supabase.co",
		supabase_publishable_key: "sb_publishable_x",
		supabase_service_role_key: "service-role",
		background_workers: true,
		b2_endpoint: "https://s3.example",
		b2_region: "us",
		b2_bucket: "b",
		b2_key_id: "k",
		b2_application_key: "a",
		presign_get_ttl_seconds: 900,
		presign_put_ttl_seconds: 3600,
		presign_put_sign_length: false,
		account_delete_max_auth_age_seconds: 600,
		trusted_proxy_hops: 1,
		hub_preview_max_bytes: 2 * 1024 * 1024,
		gc_cron: "*/5 * * * *",
		gc_batch_size: 100,
		gc_max_attempts: 25,
		gc_min_age_hours: 24,
		reconcile_cron: "0 4 * * *",
		reconcile_grace_hours: 24,
		polar: { access_token: null, webhook_secret: null, server: "sandbox", api_version: "2027-01", products: new Map(), ai_packs: [], ai_custom: null, ai_starter: null },
		ai: ai_env({}),
		send_email_hook_secret: null,
		signup_hook_secret: null,
		turnstile_secret_key: null,
		plunk_webhook_secret: null,
		plunk_secret_key: null,
		plunk_from_email: null,
		plunk_from_name: null,
		public_app_url: null,
		abuse_email: null,
		moderation_digest_email: null,
		moderation_digest_cron: "0 9 * * 1",
		moderation_mail_cron: "* * * * *",
		feedback_origins: ["https://pile-commander.app"],
		feedback_daily_max: 300,
		feedback_daily_attachments_max: 200,
		feedback_attachment_days: 90,
		feedback_note_days: 365,
		egress: { mode: "off", alert_day_fraction: 0.25, visitor_fraction: 0.05, alert_email: null },
		ops: { alert_email: null, errors_per_window: 5, database_alert_bytes: 6 * 1024 ** 3, storage_alert_bytes: 1024 ** 4, bounces_per_day: 5 },
		deriv: {
			mode: "off",
			cron: "*/1 * * * *",
			batch_size: 4,
			max_attempts: 5,
			retry_backoff_minutes: 60,
			tick_budget_ms: 20_000,
			image_edge: 1600,
			image_quality: 78,
			max_pixels: 40_000_000,
			min_source_bytes: 262_144,
			max_source_bytes: 67_108_864,
			video: false,
			ffmpeg_path: "ffmpeg",
			poster_edge: 1280,
			poster_quality: 78,
			poster_timeout_ms: 20_000,
			poster_seek_seconds: 1,
			poster_max_output_bytes: 8_388_608,
			source_presign_ttl_seconds: 120,
		},
		...overrides,
	};
}

function valid_body(overrides: Record<string, unknown> = {}) {
	return {
		email: "ada@example.com",
		category: "idea",
		message: "please add folders",
		...overrides,
	};
}

function feedback_request(body: unknown): Request {
	return new Request("http://backend/feedback", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

const silent_sign: SignUploads = async () => {
	throw new Error("sign_uploads should not run");
};

/** A quiet day and a signed-in caller, unless the test says otherwise */
function deps(insert: FeedbackInsert, sign_uploads: SignUploads, more: Partial<FeedbackDeps> = {}): Partial<FeedbackDeps> {
	return {
		insert,
		sign_uploads,
		day: async () => ({ notes: 0, attachments: 0 }),
		signed_in: async () => true,
		...more,
	};
}

describe("normalize_feedback_category", () => {
	test("accepts the three labels, case-insensitive", () => {
		expect(normalize_feedback_category("bug")).toBe("bug");
		expect(normalize_feedback_category(" Idea ")).toBe("idea");
		expect(normalize_feedback_category("OTHER")).toBe("other");
	});

	test("refuses missing or unknown values", () => {
		expect(normalize_feedback_category(null)).toBeNull();
		expect(normalize_feedback_category("")).toBeNull();
		expect(normalize_feedback_category("feature")).toBeNull();
	});
});

describe("normalize_feedback_message", () => {
	test("trims and accepts a short note", () => {
		expect(normalize_feedback_message("  hello  ")).toBe("hello");
	});

	test("refuses empty, whitespace-only, or overlong values", () => {
		expect(normalize_feedback_message(null)).toBeNull();
		expect(normalize_feedback_message("")).toBeNull();
		expect(normalize_feedback_message("   ")).toBeNull();
		expect(normalize_feedback_message("x".repeat(FEEDBACK_MESSAGE_MAX))).toHaveLength(
			FEEDBACK_MESSAGE_MAX,
		);
		expect(normalize_feedback_message("x".repeat(FEEDBACK_MESSAGE_MAX + 1))).toBeNull();
	});
});

describe("normalize_feedback_attachments", () => {
	test("treats missing as none", () => {
		expect(normalize_feedback_attachments(undefined)).toEqual([]);
		expect(normalize_feedback_attachments(null)).toEqual([]);
		expect(normalize_feedback_attachments([])).toEqual([]);
	});

	test("accepts up to five image claims", () => {
		const five = Array.from({ length: FEEDBACK_ATTACHMENT_MAX }, () => ({
			mime: "image/png",
			size: 12,
		}));
		expect(normalize_feedback_attachments(five)).toHaveLength(5);
		expect(normalize_feedback_attachments([{ mime: "image/jpg", size: 3 }])).toEqual([
			{ mime: "image/jpeg", size: 3 },
		]);
	});

	test("refuses a sixth file, a bad mime, or an oversize claim", () => {
		const six = Array.from({ length: FEEDBACK_ATTACHMENT_MAX + 1 }, () => ({
			mime: "image/png",
			size: 12,
		}));
		expect(normalize_feedback_attachments(six)).toBeNull();
		expect(normalize_feedback_attachments([{ mime: "application/pdf", size: 12 }])).toBeNull();
		expect(normalize_feedback_attachments([{ mime: "image/png", size: 0 }])).toBeNull();
		expect(
			normalize_feedback_attachments([
				{ mime: "image/png", size: FEEDBACK_ATTACHMENT_MAX_BYTES + 1 },
			]),
		).toBeNull();
		expect(normalize_feedback_attachments("nope")).toBeNull();
	});
});

describe("handle_feedback", () => {
	test("503 when the service role is unset", async () => {
		await expect(
			handle_feedback(
				feedback_env({ supabase_service_role_key: null }),
				feedback_request(valid_body()),
			),
		).rejects.toMatchObject({ status: 503 } satisfies Partial<ApiError>);
	});

	test("400 on missing or invalid fields", async () => {
		const insert: FeedbackInsert = async () => ({ error: null });
		await expect(
			handle_feedback(feedback_env(), feedback_request({}), deps(insert, silent_sign)),
		).rejects.toMatchObject({ status: 400, message: "invalid email" } satisfies Partial<ApiError>);
		await expect(
			handle_feedback(
				feedback_env(),
				feedback_request(valid_body({ email: "nope" })),
				deps(insert, silent_sign),
			),
		).rejects.toMatchObject({ status: 400, message: "invalid email" } satisfies Partial<ApiError>);
		await expect(
			handle_feedback(
				feedback_env(),
				feedback_request(valid_body({ category: "feature" })),
				deps(insert, silent_sign),
			),
		).rejects.toMatchObject({
			status: 400,
			message: "invalid category",
		} satisfies Partial<ApiError>);
		await expect(
			handle_feedback(
				feedback_env(),
				feedback_request(valid_body({ message: "   " })),
				deps(insert, silent_sign),
			),
		).rejects.toMatchObject({
			status: 400,
			message: "invalid message",
		} satisfies Partial<ApiError>);
		await expect(
			handle_feedback(
				feedback_env(),
				feedback_request(valid_body({ attachments: [{ mime: "image/png", size: 0 }] })),
				deps(insert, silent_sign),
			),
		).rejects.toMatchObject({
			status: 400,
			message: "invalid attachments",
		} satisfies Partial<ApiError>);
	});

	test("400 on a non-object body", async () => {
		const req = new Request("http://backend/feedback", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: "[]",
		});
		await expect(handle_feedback(feedback_env(), req)).rejects.toMatchObject({
			status: 400,
			message: "expected a JSON object body",
		});
	});

	test("honeypot returns ok without inserting or signing", async () => {
		const rows: unknown[] = [];
		const insert: FeedbackInsert = async (row) => {
			rows.push(row);
			return { error: null };
		};
		const res = await handle_feedback(
			feedback_env(),
			feedback_request(valid_body({ website: "https://spam", attachments: [{ mime: "image/png", size: 8 }] })),
			deps(insert, silent_sign),
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(rows).toEqual([]);
	});

	test("inserts a normalized row with no uploads", async () => {
		const rows: unknown[] = [];
		const insert: FeedbackInsert = async (row) => {
			rows.push(row);
			return { error: null };
		};
		const res = await handle_feedback(
			feedback_env(),
			feedback_request({
				email: "  Ada@Example.COM ",
				category: " Bug ",
				message: "  the board jumped  ",
			}),
			deps(insert, silent_sign),
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true, uploads: [] });
		expect(rows).toHaveLength(1);
		const row = rows[0] as {
			id: string;
			email: string;
			category: string;
			message: string;
			attachments: unknown[];
		};
		expect(row.email).toBe("ada@example.com");
		expect(row.category).toBe("bug");
		expect(row.message).toBe("the board jumped");
		expect(row.attachments).toEqual([]);
		expect(row.id).toMatch(/^[0-9a-f-]{36}$/);
	});

	test("mints signed upload URLs for five images", async () => {
		const signed: string[] = [];
		const insert: FeedbackInsert = async (row) => {
			expect(row.attachments).toHaveLength(5);
			expect(row.attachments.every((item) => item.path.startsWith(`${row.id}/`))).toBe(true);
			return { error: null };
		};
		const sign: SignUploads = async (paths) => {
			signed.push(...paths);
			return paths.map(
				(path): FeedbackUpload => ({
					path,
					token: `t-${path}`,
					signedUrl: `https://storage.example/${path}`,
				}),
			);
		};
		const claims = [
			{ mime: "image/png", size: 10 },
			{ mime: "image/jpeg", size: 20 },
			{ mime: "image/webp", size: 30 },
			{ mime: "image/gif", size: 40 },
			{ mime: "image/jpg", size: 50 },
		];
		const res = await handle_feedback(
			feedback_env(),
			feedback_request(valid_body({ attachments: claims })),
			deps(insert, sign),
		);
		expect(res.status).toBe(200);
		const body = (await res.json()) as { ok: boolean; uploads: FeedbackUpload[] };
		expect(body.ok).toBe(true);
		expect(body.uploads).toHaveLength(5);
		expect(signed).toHaveLength(5);
		expect(body.uploads[0]?.signedUrl).toContain("https://storage.example/");
		expect(body.uploads.map((item) => item.path.split(".").pop()).sort()).toEqual([
			"gif",
			"jpg",
			"jpg",
			"png",
			"webp",
		]);
	});
});

describe("handle_feedback: what one day may bring", () => {
	const stored: FeedbackInsert = async () => ({ error: null });
	const signs: SignUploads = async (paths) => paths.map((path) => ({ path, token: "t", signedUrl: `https://s/${path}` }));
	const shot = [{ mime: "image/png", size: 8 }];

	test("screenshots are taken from a signed-in person only; a note in words from anyone", async () => {
		let inserted = 0;
		const insert: FeedbackInsert = async () => {
			inserted += 1;
			return { error: null };
		};
		const anonymous = { signed_in: async () => false };
		await expect(
			handle_feedback(feedback_env(), feedback_request(valid_body({ attachments: shot })), deps(insert, silent_sign, anonymous)),
		).rejects.toMatchObject({ status: 401, extra: { reason: "attachments_need_sign_in" } });
		expect(inserted).toBe(0);

		const words = await handle_feedback(feedback_env(), feedback_request(valid_body()), deps(insert, silent_sign, anonymous));
		expect(words.status).toBe(200);
		expect(inserted).toBe(1);
	});

	test("past the day's notes the form is told to come back, and nothing is stored", async () => {
		let inserted = 0;
		const insert: FeedbackInsert = async () => {
			inserted += 1;
			return { error: null };
		};
		const env = feedback_env({ feedback_daily_max: 3 });
		const full = { day: async () => ({ notes: 3, attachments: 0 }) };
		await expect(
			handle_feedback(env, feedback_request(valid_body()), deps(insert, silent_sign, full)),
		).rejects.toMatchObject({ status: 429 });
		expect(inserted).toBe(0);

		const room = { day: async () => ({ notes: 2, attachments: 0 }) };
		expect((await handle_feedback(env, feedback_request(valid_body()), deps(insert, silent_sign, room))).status).toBe(200);
	});

	test("the day's screenshots are counted for everyone together", async () => {
		const env = feedback_env({ feedback_daily_attachments_max: 10 });
		const nearly = { day: async () => ({ notes: 5, attachments: 9 }) };
		const two = [...shot, ...shot];
		await expect(
			handle_feedback(env, feedback_request(valid_body({ attachments: two })), deps(stored, signs, nearly)),
		).rejects.toMatchObject({ status: 429 });
		// one still fits, and a note without screenshots is not held back by them
		expect((await handle_feedback(env, feedback_request(valid_body({ attachments: shot })), deps(stored, signs, nearly))).status).toBe(200);
		const at_cap = { day: async () => ({ notes: 5, attachments: 10 }) };
		expect((await handle_feedback(env, feedback_request(valid_body()), deps(stored, silent_sign, at_cap))).status).toBe(200);
	});

	test("the trap answers ok before anything is counted or checked", async () => {
		const res = await handle_feedback(
			feedback_env(),
			feedback_request(valid_body({ website: "https://spam", attachments: shot })),
			deps(stored, silent_sign, {
				signed_in: async () => { throw new Error("should not be asked"); },
				day: async () => { throw new Error("should not be counted"); },
			}),
		);
		expect(await res.json()).toEqual({ ok: true });
	});
});

describe("prune_feedback_attachments", () => {
	const NOW = Date.UTC(2026, 10, 24);
	const shots = (id: string) => [{ path: `${id}/a.png`, mime: "image/png" as const, size_bytes: 8 }];

	function ops_over(rows: { id: string }[], fail: { remove?: string; clear?: string } = {}) {
		const removed: string[] = [];
		const cleared: string[] = [];
		const asked: { before: string; limit: number }[] = [];
		const ops: PruneFeedback = {
			old_with_attachments: async (before, limit) => {
				asked.push({ before, limit });
				return rows.map((row) => ({ id: row.id, attachments: shots(row.id) }));
			},
			remove_objects: async (paths) => {
				if (fail.remove && paths.some((path) => path.startsWith(fail.remove!))) return { error: { message: "storage down" } };
				removed.push(...paths);
				return { error: null };
			},
			clear_attachments: async (id) => {
				if (id === fail.clear) return { error: { message: "db down" } };
				cleared.push(id);
				return { error: null };
			},
		};
		return { ops, removed, cleared, asked };
	}

	test("the files go first, then the note forgets them; the note itself stays", async () => {
		const h = ops_over([{ id: "n1" }, { id: "n2" }]);
		expect(await prune_feedback_attachments(90, h.ops, NOW)).toBe(2);
		expect(h.removed).toEqual(["n1/a.png", "n2/a.png"]);
		expect(h.cleared).toEqual(["n1", "n2"]);
		expect(h.asked[0]?.before).toBe(new Date(NOW - 90 * 24 * 60 * 60 * 1000).toISOString());
	});

	test("a note whose files could not be removed keeps listing them for the next run", async () => {
		const h = ops_over([{ id: "n1" }, { id: "n2" }], { remove: "n1" });
		expect(await prune_feedback_attachments(90, h.ops, NOW)).toBe(1);
		expect(h.cleared).toEqual(["n2"]);
	});

	test("a failed update is not counted as done", async () => {
		const h = ops_over([{ id: "n1" }], { clear: "n1" });
		expect(await prune_feedback_attachments(90, h.ops, NOW)).toBe(0);
	});
});

describe("feedback notes are not kept forever", () => {
	const NOW = Date.UTC(2026, 10, 25);
	type Note = { id: string; email: string; attachments: { path: string; mime: "image/png"; size_bytes: number }[] };
	const note = (id: string, email: string, shots = 0): Note => ({
		id,
		email,
		attachments: Array.from({ length: shots }, (_, i) => ({ path: `${id}/${i}.png`, mime: "image/png" as const, size_bytes: 8 })),
	});

	function store(notes: Note[], fail: { remove?: string; row?: string } = {}) {
		const removed: string[] = [];
		const asked: string[] = [];
		const ops: EraseFeedback = {
			older_than: async (before) => {
				asked.push(before);
				return notes.slice();
			},
			sent_from: async (email, limit) => notes.filter((item) => item.email === email).slice(0, limit),
			remove_objects: async (paths) => {
				if (fail.remove && paths.some((path) => path.startsWith(fail.remove!))) return { error: { message: "storage down" } };
				removed.push(...paths);
				return { error: null };
			},
			remove_row: async (id) => {
				if (id === fail.row) return { error: { message: "db down" } };
				notes.splice(notes.findIndex((item) => item.id === id), 1);
				return { error: null };
			},
		};
		return { ops, notes, removed, asked };
	}

	test("a note past its time goes with its screenshots, the files first", async () => {
		const h = store([note("n1", "a@example.com", 2), note("n2", "b@example.com")]);
		expect(await prune_feedback_notes(365, h.ops, NOW)).toBe(2);
		expect(h.removed).toEqual(["n1/0.png", "n1/1.png"]);
		expect(h.notes).toEqual([]);
		expect(h.asked[0]).toBe(new Date(NOW - 365 * 24 * 60 * 60 * 1000).toISOString());
	});

	test("a note whose screenshots could not be removed stays for the next run", async () => {
		const h = store([note("n1", "a@example.com", 1), note("n2", "a@example.com", 1)], { remove: "n1" });
		expect(await prune_feedback_notes(365, h.ops, NOW)).toBe(1);
		expect(h.notes.map((item) => item.id)).toEqual(["n1"]);
	});

	test("erasing by address takes every note of that address, however it is typed, and no other", async () => {
		const mine = Array.from({ length: 150 }, (_, i) => note(`m${i}`, "ann@example.com", i === 0 ? 1 : 0));
		const h = store([...mine, note("other", "bob@example.com", 1)]);
		expect(await erase_feedback_of("  Ann@Example.com ", h.ops)).toBe(150);
		expect(h.notes.map((item) => item.id)).toEqual(["other"]);
		expect(h.removed).toEqual(["m0/0.png"]);
	});

	test("erasing stops when nothing can be deleted, and takes no address that is not one", async () => {
		const h = store([note("n1", "ann@example.com")], { row: "n1" });
		expect(await erase_feedback_of("ann@example.com", h.ops)).toBe(0);
		expect(await erase_feedback_of("not an address", h.ops)).toBe(0);
		expect(h.notes).toHaveLength(1);
	});
});

describe("delete_feedback", () => {
	test("removes storage objects then the row", async () => {
		const removed: string[] = [];
		const deleted: string[] = [];
		const ops: DeleteFeedback = {
			load: async () => ({
				attachments: [
					{ path: "aaa/1.png", mime: "image/png", size_bytes: 8 },
					{ path: "aaa/2.jpg", mime: "image/jpeg", size_bytes: 9 },
				],
			}),
			remove_objects: async (paths) => {
				removed.push(...paths);
				return { error: null };
			},
			remove_row: async (id) => {
				deleted.push(id);
				return { error: null };
			},
		};
		await delete_feedback(feedback_env(), "aaa", ops);
		expect(removed).toEqual(["aaa/1.png", "aaa/2.jpg"]);
		expect(deleted).toEqual(["aaa"]);
	});

	test("404 when the row is missing", async () => {
		const ops: DeleteFeedback = {
			load: async () => null,
			remove_objects: async () => ({ error: null }),
			remove_row: async () => ({ error: null }),
		};
		await expect(delete_feedback(feedback_env(), "missing", ops)).rejects.toMatchObject({
			status: 404,
		} satisfies Partial<ApiError>);
	});
});
