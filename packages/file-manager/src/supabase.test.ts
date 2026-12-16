import { describe, expect, test } from "bun:test"
import type { SupabaseClient } from "@supabase/supabase-js"
import { StorageUnreachableError } from "./storageUnreachable"
import createCloudFileManager, {
	decode_text_content,
	first_embed,
	inert_document_mime,
	is_text_mime,
	list_workspace_connections,
	list_workspace_entries,
	list_workspace_strokes,
	mime_from_name,
	retry_after_ms,
} from "./supabase"

describe("inert_document_mime", () => {
	test("active document types open as plain text", () => {
		expect(inert_document_mime("text/html")).toBe("text/plain")
		expect(inert_document_mime("text/html; charset=utf-8")).toBe("text/plain")
		expect(inert_document_mime("image/svg+xml")).toBe("text/plain")
		expect(inert_document_mime("application/xhtml+xml")).toBe("text/plain")
		expect(inert_document_mime("text/javascript")).toBe("text/plain")
	})

	test("inert types keep their mime", () => {
		expect(inert_document_mime("text/markdown")).toBe("text/markdown")
		expect(inert_document_mime("application/json")).toBe("application/json")
		expect(inert_document_mime("text/csv")).toBe("text/csv")
		expect(inert_document_mime(null)).toBe("text/plain")
	})
})

describe("decode_text_content", () => {
	test("decodes plain UTF-8 text", () => {
		expect(decode_text_content(new TextEncoder().encode("hello\nworld"))).toBe("hello\nworld")
	})

	test("decodes multi-byte UTF-8", () => {
		const text = "привет, мир — ünïcödé"
		expect(decode_text_content(new TextEncoder().encode(text))).toBe(text)
	})

	test("rejects payloads with NUL bytes (Postgres text cannot store them)", () => {
		expect(decode_text_content(new Uint8Array([0x50, 0x4b, 0x00, 0x00]))).toBeNull()
	})

	test("rejects invalid UTF-8 instead of lossy replacement chars", () => {
		expect(decode_text_content(new Uint8Array([0xff, 0xfe, 0xfd]))).toBeNull()
	})

	test("accepts empty content", () => {
		expect(decode_text_content(new Uint8Array([]))).toBe("")
	})
})

describe("first_embed", () => {
	test("unwraps a 1:1 object and a 1:n array", () => {
		const listing = { description: "hi", preview_key: "hub/a/b.jpg" }
		expect(first_embed(listing)).toEqual(listing)
		expect(first_embed([listing])).toEqual(listing)
		expect(first_embed([])).toBeNull()
		expect(first_embed(null)).toBeNull()
	})
})

describe("text/binary routing", () => {
	test("unknown extensions default to text/plain", () => {
		expect(mime_from_name("archive.xyz123")).toBe("text/plain")
		expect(mime_from_name("no_extension")).toBe("text/plain")
	})

	test("text/plain is routed to the content column", () => {
		expect(is_text_mime("text/plain")).toBe(true)
		expect(is_text_mime("application/octet-stream")).toBe(false)
	})
})

describe("retry_after_ms", () => {
	test("waits the backend's Retry-After seconds", () => {
		expect(retry_after_ms("7", 0)).toBe(7000)
		expect(retry_after_ms(" 12 ", 3)).toBe(12000)
	})

	test("clamps to 1–60 seconds", () => {
		expect(retry_after_ms("0", 0)).toBe(1000)
		expect(retry_after_ms("600", 0)).toBe(60000)
	})

	test("backs off exponentially without a usable header", () => {
		expect(retry_after_ms(null, 0)).toBe(1000)
		expect(retry_after_ms(null, 3)).toBe(8000)
		expect(retry_after_ms("", 1)).toBe(2000)
		expect(retry_after_ms("Wed, 21 Oct 2026 07:28:00 GMT", 2)).toBe(4000)
		expect(retry_after_ms(null, 10)).toBe(60000)
	})
})

describe("upload_file put_blob", () => {
	test("a binary file is sent through the injected put, not the webview", async () => {
		const puts: { url: string; type: string; size: number }[] = []
		const progress: number[] = []
		const folder = {
			id: "root-id",
			workspace_id: "ws",
			parent_id: null,
			name: "",
			kind: "folder" as const,
			mime: null,
			path: "/",
			xattrs: {},
			storage_key: null,
			size_bytes: null,
			deleted_at: null,
			updated_by: null,
			updated_by_client: null,
			updated_at: "",
			content_modified_at: null,
		}
		const query = {
			select: () => query,
			eq: () => query,
			is: () => query,
			maybeSingle: async () => ({ data: folder, error: null }),
		}
		const client = {
			from: () => query,
			auth: {
				getSession: async () => ({ data: { session: { access_token: "token" } } }),
			},
		} as unknown as SupabaseClient
		const original = globalThis.fetch
		globalThis.fetch = (async (input: string | URL | Request) => {
			const path = String(input)
			if (path.endsWith("/presign/upload")) {
				return new Response(JSON.stringify({
					storage_key: "uploads/blob/ws/id.mp4",
					url: "https://b2.example/put",
				}))
			}
			if (path.endsWith("/finalize")) {
				return new Response(JSON.stringify({
					entry: { ...folder, id: "file-id", parent_id: "root-id", name: "sea.mp4", kind: "file", mime: "video/mp4", path: "/sea.mp4" },
					size_bytes: 4,
				}))
			}
			throw new Error(`unexpected fetch ${path}`)
		}) as typeof fetch
		try {
			const fm = createCloudFileManager({
				client,
				workspace_id: "ws",
				backend_url: "https://backend.example",
				put_blob: async (url, content_type, data, on_progress) => {
					puts.push({ url, type: content_type, size: data.size })
					on_progress?.(data.size, data.size)
				},
			})
			const child = await fm.upload_file("/", "sea.mp4", new Blob([Uint8Array.from([1, 2, 3, 4])]), "video/mp4", (loaded) => {
				progress.push(loaded)
			})
			expect(puts).toEqual([{ url: "https://b2.example/put", type: "video/mp4", size: 4 }])
			expect(progress).toEqual([4])
			expect(child).toMatchObject({ id: "/sea.mp4", name: "sea.mp4", type: "file" })
		} finally {
			globalThis.fetch = original
		}
	})

	test("a put that never reached storage tells the app its URL, then fails as before", async () => {
		const folder = {
			id: "root-id", workspace_id: "ws", parent_id: null, name: "", kind: "folder" as const, mime: null,
			path: "/", xattrs: {}, storage_key: null, size_bytes: null, deleted_at: null, updated_by: null,
			updated_by_client: null, updated_at: "", content_modified_at: null,
		}
		const query = { select: () => query, eq: () => query, is: () => query, maybeSingle: async () => ({ data: folder, error: null }) }
		const client = {
			from: () => query,
			auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
		} as unknown as SupabaseClient
		const original = globalThis.fetch
		globalThis.fetch = (async (input: string | URL | Request) => {
			const path = String(input)
			if (path.endsWith("/presign/upload")) {
				return new Response(JSON.stringify({ storage_key: "uploads/blob/ws/id.png", url: "https://b2.example/put" }))
			}
			throw new Error(`unexpected fetch ${path}`)
		}) as typeof fetch
		const unreachable: string[] = []
		try {
			const fm = createCloudFileManager({
				client,
				workspace_id: "ws",
				backend_url: "https://backend.example",
				put_blob: async () => { throw new StorageUnreachableError("blob upload could not connect") },
				on_storage_unreachable: url => { unreachable.push(url) },
			})
			await expect(fm.upload_file("/", "a.png", new Blob([Uint8Array.from([1])]), "image/png")).rejects.toBeInstanceOf(StorageUnreachableError)
			expect(unreachable).toEqual(["https://b2.example/put"])
		} finally {
			globalThis.fetch = original
		}
	})
})

describe("replace_file", () => {
	const file = {
		id: "33333333-3333-4333-8333-333333333333",
		workspace_id: "ws",
		parent_id: "root-id",
		name: "photo.png",
		kind: "file" as const,
		mime: "image/png",
		path: "/photo.png",
		xattrs: {},
		storage_key: "ws/old.png",
		size_bytes: 4,
		deleted_at: null,
		updated_by: null,
		updated_by_client: null,
		updated_at: "",
		content_modified_at: null,
	}

	function manager(handler: (path: string, body: Record<string, unknown>) => Response) {
		const puts: string[] = []
		const query = {
			select: () => query,
			eq: () => query,
			is: () => query,
			maybeSingle: async () => ({ data: file, error: null }),
		}
		const client = {
			from: () => query,
			auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
		} as unknown as SupabaseClient
		globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
			const path = String(input)
			const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
			return handler(path, body)
		}) as typeof fetch
		const fm = createCloudFileManager({
			client,
			workspace_id: "ws",
			backend_url: "https://backend.example",
			put_blob: async (url) => { puts.push(url) },
		})
		return { fm, puts }
	}

	test("presign carries replace and finalize names only the row", async () => {
		const original = globalThis.fetch
		const seen: { path: string; body: Record<string, unknown> }[] = []
		const { fm, puts } = manager((path, body) => {
			seen.push({ path, body })
			if (path.endsWith("/presign/upload")) {
				return new Response(JSON.stringify({
					storage_key: "uploads/blob/ws/ticket.png",
					url: "https://b2.example/put",
					replace: file.id,
				}))
			}
			if (path.endsWith("/finalize")) {
				return new Response(JSON.stringify({ entry: file, size_bytes: 4 }))
			}
			throw new Error(`unexpected fetch ${path}`)
		})
		try {
			const result = await fm.replace_file("/photo.png", new Blob([Uint8Array.from([1, 2, 3, 4])]), "image/png")
			expect(result).toBe("replaced")
			expect(puts).toEqual(["https://b2.example/put"])
			expect(seen[0]?.body).toMatchObject({ replace: file.id, workspace_id: "ws", size_bytes: 4 })
			expect(seen[1]?.body).toEqual({
				storage_key: "uploads/blob/ws/ticket.png",
				replace: file.id,
				mime: "image/png",
				client_id: expect.any(String),
			})
			expect(seen[1]?.body).not.toHaveProperty("parent_id")
			expect(seen[1]?.body).not.toHaveProperty("name")
			expect(seen[1]?.body).not.toHaveProperty("id")
		} finally {
			globalThis.fetch = original
		}
	})

	test("a presign that does not echo replace uploads nothing", async () => {
		const original = globalThis.fetch
		let calls = 0
		const { fm, puts } = manager((path) => {
			calls += 1
			if (path.endsWith("/presign/upload")) {
				return new Response(JSON.stringify({
					storage_key: "uploads/blob/ws/ticket.png",
					url: "https://b2.example/put",
				}))
			}
			throw new Error(`unexpected fetch ${path}`)
		})
		try {
			expect(await fm.replace_file("/photo.png", new Blob([Uint8Array.from([1])]), "image/png")).toBe("unsupported")
			expect(puts).toEqual([])
			expect(await fm.replace_file("/photo.png", new Blob([Uint8Array.from([1])]), "image/png")).toBe("unsupported")
			expect(calls).toBe(1)
		} finally {
			globalThis.fetch = original
		}
	})
})

describe("workspace listings", () => {
	const key_of = (index: number) => `row-${String(index).padStart(5, "0")}`

	/**
	 * A PostgREST-style builder over rows keyed `row-00000…`, read the way the
	 * database reads them: the filters, then the order, then the limit.
	 * `between_pages` runs after each page is served, as another writer would.
	 */
	function paged_client(total: number, key: "id" | "record_id" = "id", between_pages?: (keys: string[]) => void) {
		const keys = Array.from({ length: total }, (_, index) => key_of(index))
		const calls: { table: string; filters: string[]; order: string; after: string | null; limit: number }[] = []
		const client = {
			from(table: string) {
				const call = { table, filters: [] as string[], order: "", after: null as string | null, limit: 0 }
				const builder = {
					select() { return builder },
					eq(column: string, value: string) { call.filters.push(`${column}=${value}`); return builder },
					is(column: string, value: null) { call.filters.push(`${column} is ${value}`); return builder },
					gt(column: string, value: string) {
						if (column !== key) throw new Error(`paged by ${column}, not ${key}`)
						call.after = value
						return builder
					},
					order(column: string) { call.order = column; return builder },
					limit(count: number) {
						call.limit = count
						calls.push(call)
						const rows = keys
							.filter(row => call.after === null || row > call.after)
							.slice(0, count)
							.map(row => ({ [key]: row }))
						between_pages?.(keys)
						return Promise.resolve({ data: rows, error: null })
					},
				}
				return builder
			},
		}
		return { client: client as unknown as SupabaseClient, calls }
	}

	test("reads every page of live entries, each from the last key of the one before", async () => {
		const { client, calls } = paged_client(1001)
		const rows = await list_workspace_entries(client, "ws-1")
		expect(rows).toHaveLength(1001)
		expect(calls.map(call => [call.after, call.limit])).toEqual([[null, 1000], [key_of(999), 1000]])
		expect(calls[0]!.filters).toEqual(["workspace_id=ws-1", "deleted_at is null"])
	})

	test("a row deleted between two pages does not push a live one out of the list", async () => {
		// row 5 goes after the first page is read: by offset, page two would start one row late
		let removed = false
		const { client } = paged_client(1500, "id", (keys) => {
			if (removed) return
			removed = true
			keys.splice(5, 1)
		})
		const rows = await list_workspace_entries(client, "ws-1") as unknown as { id: string }[]
		const listed = new Set(rows.map(row => row.id))
		expect(listed.size).toBe(rows.length)
		// every row that is still there was listed
		for (let index = 0; index < 1500; index++) {
			if (index !== 5) expect(listed.has(key_of(index))).toBe(true)
		}
	})

	test("a listing that ends exactly on a page reads one empty page and stops", async () => {
		const { client, calls } = paged_client(1000)
		expect(await list_workspace_entries(client, "ws-1")).toHaveLength(1000)
		expect(calls).toHaveLength(2)
	})

	test("ink and edges of the whole workspace, each paged by its own key", async () => {
		const strokes = paged_client(3)
		expect(await list_workspace_strokes(strokes.client, "ws-1")).toHaveLength(3)
		expect(strokes.calls[0]).toMatchObject({ table: "folder_strokes", filters: ["workspace_id=ws-1"], order: "id" })

		const edges = paged_client(1001, "record_id")
		expect(await list_workspace_connections(edges.client, "ws-1")).toHaveLength(1001)
		expect(edges.calls[0]).toMatchObject({ table: "folder_connections", filters: ["workspace_id=ws-1"], order: "record_id" })
		expect(edges.calls[1]!.after).toBe(key_of(999))
	})
})

describe("cloud pile images", () => {
	type Row = {
		id: string
		workspace_id: string
		parent_id: string | null
		name: string
		kind: "folder" | "file"
		mime: string | null
		path: string
		xattrs: Record<string, string>
		storage_key: string | null
		size_bytes: number | null
		deleted_at: string | null
		updated_by: null
		updated_by_client: null
		updated_at: string
		content_modified_at: null
	}

	function blank(partial: Partial<Row> & Pick<Row, "id" | "parent_id" | "name" | "kind" | "path">): Row {
		return {
			workspace_id: "ws",
			mime: null,
			xattrs: {},
			storage_key: null,
			size_bytes: null,
			deleted_at: null,
			updated_by: null,
			updated_by_client: null,
			updated_at: "",
			content_modified_at: null,
			...partial,
		}
	}

	function world(options?: {
		purge_error?: string
		/** a database before the null-removes merge: refuses null values */
		old_merge?: boolean
		/** another client writes this key right before each merge lands */
		concurrent_key?: string
		/** The server clock: rows written get it as updated_at */
		now?: () => string
		/** a database with sweep_pile_images; without it the RPC is "not found", as in an older schema */
		server_sweep?: boolean
		/** a cleanup drops the file right as the next freshen reaches it */
		freshen_misses_once?: boolean
	}) {
		const now = () => options?.now?.() ?? ""
		const rows = new Map<string, Row>()
		rows.set("root", blank({ id: "root", parent_id: null, name: "", kind: "folder", path: "/" }))
		const puts: string[] = []
		const calls = { merges: 0, updates: 0, sweeps: 0, deletes: 0 }
		let freshen_misses = options?.freshen_misses_once ?? false
		const live = (path: string) => [...rows.values()].find(row => row.path === path && row.deleted_at === null) ?? null

		const client = {
			from() {
				const filters: Record<string, string> = {}
				const nulls = new Set<string>()
				const builder = {
					select: () => builder,
					eq: (column: string, value: string) => { filters[column] = value; return builder },
					is: (column: string) => { nulls.add(column); return builder },
					insert(patch: Row) {
						return {
							select: () => ({
								single: async () => {
									const parent = [...rows.values()].find(row => row.id === patch.parent_id)
									const taken = [...rows.values()].some(row =>
										row.parent_id === patch.parent_id && row.name === patch.name && row.deleted_at === null)
									if (taken) return { data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "entries_sibling_name_unique"' } }
									const row = blank({
										...patch,
										path: parent && parent.path !== "/" ? `${parent.path}/${patch.name}` : `/${patch.name}`,
										updated_at: now(),
									})
									rows.set(row.id, row)
									return { data: row, error: null }
								},
							}),
						}
					},
					update(patch: Partial<Row>) {
						calls.updates += 1
						return {
							eq: async (_column: string, value: string) => {
								const row = [...rows.values()].find(item => item.id === value)
								if (row) Object.assign(row, patch, { updated_at: now() })
								return { error: null }
							},
						}
					},
					maybeSingle: async () => {
						if (filters.id === undefined) return { data: live(filters.path ?? ""), error: null }
						const row = rows.get(filters.id) ?? null
						return { data: row && (!nulls.has("deleted_at") || row.deleted_at === null) ? row : null, error: null }
					},
				}
				return builder
			},
			rpc: async (name: string, args: Record<string, unknown>) => {
				if (name === "folder_read") {
					const folder = live(String(args.p_path))
					if (!folder) return { data: null, error: { message: `entry not found: ${args.p_path}` } }
					const children = [...rows.values()].filter(row => row.parent_id === folder.id && row.deleted_at === null)
					return { data: { folder, children }, error: null }
				}
				if (name === "merge_entry_xattrs") {
					calls.merges += 1
					const items = args.p_items as { path: string; xattrs: Record<string, string | null> }[]
					if (options?.old_merge && items.some(item => Object.values(item.xattrs).some(value => value === null))) {
						return { data: null, error: { message: "merge_entry_xattrs: every item needs a path and string xattr values" } }
					}
					const refused: { path: string; status: string }[] = []
					for (const item of items) {
						if (freshen_misses && Object.keys(item.xattrs).length === 0) {
							freshen_misses = false
							const gone = live(item.path)
							if (gone) rows.delete(gone.id)
						}
						const row = live(item.path)
						if (!row) { refused.push({ path: item.path, status: "missing" }); continue }
						if (item.xattrs.cover === "TOO") { refused.push({ path: item.path, status: "too_large" }); continue }
						if (options?.concurrent_key) row.xattrs = { ...row.xattrs, [options.concurrent_key]: "theirs" }
						const next: Record<string, string> = { ...row.xattrs }
						for (const [key, value] of Object.entries(item.xattrs)) {
							if (value === null) delete next[key]
							else next[key] = value
						}
						row.xattrs = next
						row.updated_at = now()
					}
					return { data: refused, error: null }
				}
				if (name === "sweep_pile_images") {
					if (!options?.server_sweep) {
						return { data: null, error: { code: "PGRST202", message: "Could not find the function public.sweep_pile_images" } }
					}
					calls.sweeps += 1
					const folder = live(String(args.p_path))
					const pile = folder && [...rows.values()].find(row => row.parent_id === folder.id && row.name === ".pile" && row.deleted_at === null)
					if (!folder || !pile) return { data: 0, error: null }
					const roles = args.p_roles as string[]
					let dropped = 0
					for (const row of [...rows.values()]) {
						if (row.parent_id !== pile.id || row.kind !== "file" || row.deleted_at) continue
						const role = row.name.split("-")[0]!
						if (!roles.includes(role) || folder.xattrs[role] === `pile:${row.name}`) continue
						if (Date.parse(folder.updated_at) - Date.parse(row.updated_at) < 60 * 60 * 1000) continue
						rows.delete(row.id)
						dropped += 1
					}
					return { data: dropped, error: null }
				}
				if (name === "delete_entry") {
					calls.deletes += 1
					const row = rows.get(String(args.p_entry))
					if (!row || row.deleted_at) return { error: { message: "delete_entry: entry not found" } }
					row.deleted_at = "now"
					return { error: null }
				}
				if (name === "restore_entry") {
					const row = rows.get(String(args.p_entry))
					if (!row?.deleted_at) return { error: { message: "restore_entry: entry not found in trash" } }
					const parent = rows.get(row.parent_id ?? "")
					if (parent?.deleted_at) return { error: { message: "restore_entry: parent is in trash" } }
					const taken = [...rows.values()].some(other =>
						other.id !== row.id && other.parent_id === row.parent_id && other.name === row.name && other.deleted_at === null)
					if (taken) {
						const dot = row.name.lastIndexOf(".")
						row.name = dot > 0 ? `${row.name.slice(0, dot)} (1)${row.name.slice(dot)}` : `${row.name} (1)`
						row.path = parent && parent.path !== "/" ? `${parent.path}/${row.name}` : `/${row.name}`
					}
					row.deleted_at = null
					return { error: null }
				}
				if (name === "purge_entry") {
					if (options?.purge_error) return { error: { message: options.purge_error } }
					const row = rows.get(String(args.p_entry))
					if (!row?.deleted_at) return { error: { message: "purge_entry: entry not found in trash" } }
					rows.delete(row.id)
					return { error: null }
				}
				return { data: null, error: { message: `unexpected rpc ${name}` } }
			},
			auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
		} as unknown as SupabaseClient

		const fm = createCloudFileManager({
			client,
			workspace_id: "ws",
			backend_url: "https://backend.example",
			put_blob: async (url) => { puts.push(url) },
		})
		return { fm, rows, puts, live, calls }
	}

	/** finalize stamps new files with this clock (the backend's) */
	let finalize_now = () => ""
	/** The backend in install_fetch is an older one, without presign by path */
	let presign_by_path_refused = false
	/** Which kind of presign each picture read used */
	const presigns: string[] = []
	/** every presign's query string, in order */
	const presign_queries: string[] = []

	function install_fetch(rows: Map<string, { id: string; parent_id: string | null; name: string; kind: string; path: string; deleted_at: string | null }>, bytes: Uint8Array) {
		const original = globalThis.fetch
		globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
			const path = String(input)
			if (path.endsWith("/presign/upload")) {
				return new Response(JSON.stringify({ storage_key: "uploads/blob/ws/ticket.webp", url: "https://b2.example/put" }))
			}
			if (path.endsWith("/finalize")) {
				const body = JSON.parse(String(init?.body ?? "{}")) as { parent_id: string; name: string; id: string; mime: string }
				const parent = [...rows.values()].find(row => row.id === body.parent_id)
				const taken = [...rows.values()].some(row => row.parent_id === body.parent_id && row.name === body.name && row.deleted_at === null)
				if (taken) return new Response(JSON.stringify({ error: "an entry with this name already exists" }), { status: 409 })
				const row = {
					id: body.id,
					workspace_id: "ws",
					parent_id: body.parent_id,
					name: body.name,
					kind: "file" as const,
					mime: body.mime,
					path: parent && parent.path !== "/" ? `${parent.path}/${body.name}` : `/${body.name}`,
					xattrs: {},
					storage_key: "ws/blob",
					size_bytes: bytes.byteLength,
					deleted_at: null,
					updated_by: null,
					updated_by_client: null,
					updated_at: finalize_now(),
					content_modified_at: null,
				}
				rows.set(row.id, row)
				return new Response(JSON.stringify({ entry: row, size_bytes: bytes.byteLength }))
			}
			if (path.includes("/presign?")) {
				const query = new URL(path).searchParams
				if (query.has("path")) {
					// an older backend knows only entry ids
					if (presign_by_path_refused) return new Response(JSON.stringify({ error: "invalid entry id" }), { status: 400 })
					const found = [...rows.values()].some(row => row.path === query.get("path") && row.deleted_at === null)
					if (!found) return new Response(JSON.stringify({ error: "blob not found" }), { status: 404 })
				}
				presigns.push(query.has("path") ? "path" : "entry")
				presign_queries.push(query.toString())
				return new Response(JSON.stringify({ url: "https://b2.example/get", expires_in: 60 }))
			}
			if (path === "https://b2.example/get") {
				const copy = new Uint8Array(bytes.byteLength)
				copy.set(bytes)
				return new Response(copy)
			}
			throw new Error(`unexpected fetch ${path}`)
		}) as typeof fetch
		return () => { globalThis.fetch = original }
	}

	function files_named(rows: Map<string, { name: string; kind: string; deleted_at: string | null }>, role: string) {
		return [...rows.values()].filter(row => row.kind === "file" && row.deleted_at === null && row.name.startsWith(`${role}-`))
	}

	test("writes a cover into .pile, reads it back, and purges the previous file on replace", async () => {
		const { fm, rows } = world()
		const first_bytes = new Uint8Array([1, 2, 3])
		const second_bytes = new Uint8Array([1, 2, 4])
		const restore = install_fetch(rows, first_bytes)
		try {
			const first = await fm.write_pile_image("/", "cover", first_bytes)
			expect(first).toMatch(/^pile:cover-[0-9a-f]{8}\.webp$/)
			expect(files_named(rows, "cover")).toHaveLength(1)
			await expect(fm.read_pile_image("/", first)).resolves.toEqual(first_bytes)
			await expect(fm.read_pile_image("/missing", first)).resolves.toBeNull()

			const second = await fm.write_pile_image("/", "cover", second_bytes)
			await fm.set_xattr("/", "cover", second)
			const left = files_named(rows, "cover")
			expect(left.map(row => row.name)).toEqual([second.slice("pile:".length)])
			expect([...rows.values()].filter(row => row.deleted_at)).toEqual([])
		} finally {
			restore()
		}
	})

	test("two parallel writes of one picture share .pile and one file", async () => {
		const { fm, rows, puts } = world()
		const bytes = new Uint8Array([7, 7, 7])
		const restore = install_fetch(rows, bytes)
		try {
			const [a, b] = await Promise.all([
				fm.write_pile_image("/", "cover", bytes),
				fm.write_pile_image("/", "cover", bytes),
			])
			expect(a).toBe(b)
			expect([...rows.values()].filter(row => row.name === ".pile" && row.deleted_at === null)).toHaveLength(1)
			expect(files_named(rows, "cover")).toHaveLength(1)
			expect(puts.length).toBeGreaterThan(0)
		} finally {
			restore()
		}
	})

	test("setting the cover to none purges the file and leaves nothing in the trash", async () => {
		const { fm, rows } = world()
		const restore = install_fetch(rows, new Uint8Array([4]))
		try {
			const token = await fm.write_pile_image("/", "cover", new Uint8Array([4]))
			await fm.set_xattr("/", "cover", token)
			await fm.set_xattr("/", "cover", "none")
			expect(files_named(rows, "cover")).toEqual([])
			expect([...rows.values()].filter(row => row.deleted_at)).toEqual([])
		} finally {
			restore()
		}
	})

	test("listings hide .pile, and the picture is still listed at that path", async () => {
		const { fm, rows } = world()
		const restore = install_fetch(rows, new Uint8Array([1]))
		try {
			await fm.write_pile_image("/", "cover", new Uint8Array([1]))
			expect((await fm.FolderChildren("/")).map(child => child.name)).not.toContain(".pile")
			const pile = await fm.FolderChildren("/.pile")
			expect(pile.map(child => child.name)).toEqual([expect.stringMatching(/^cover-[0-9a-f]{8}\.webp$/)])
			const listed = await fm.folder_with_children_xattrs("/")
			expect(listed.children.map(child => child.name)).not.toContain(".pile")
		} finally {
			restore()
		}
	})

	test("a picture cleanup failure leaves the xattr written", async () => {
		const { fm, rows, live } = world({ purge_error: "storage down" })
		const restore = install_fetch(rows, new Uint8Array([4]))
		const logged: unknown[][] = []
		const original = console.error
		console.error = (...args: unknown[]) => { logged.push(args) }
		try {
			const token = await fm.write_pile_image("/", "cover", new Uint8Array([4]))
			await fm.set_xattr("/", "cover", token)
			await expect(fm.set_xattr("/", "cover", "none")).resolves.toBeUndefined()
			expect(live("/")?.xattrs.cover).toBe("none")
			expect(logged.some(args => args[0] === "pile image cleanup failed")).toBe(true)
		} finally {
			console.error = original
			restore()
		}
	})

	test("remove_xattr removes one key in the merge: a key another client wrote meanwhile survives", async () => {
		const { fm, live, calls } = world({ concurrent_key: "view" })
		await fm.set_xattr("/", "icon", "tabler:star")
		await fm.remove_xattr("/", "icon")
		expect(live("/")?.xattrs).toEqual({ view: "theirs" })
		expect(calls.updates).toBe(0)
	})

	test("remove_xattr on a database without the null merge falls back to the rewrite, once", async () => {
		const { fm, live, calls } = world({ old_merge: true })
		await fm.set_xattr("/", "icon", "tabler:star")
		await fm.set_xattr("/", "view", "grid")
		const merges_before = calls.merges
		await fm.remove_xattr("/", "icon")
		expect(live("/")?.xattrs).toEqual({ view: "grid" })
		expect(calls.merges - merges_before).toBe(1)
		expect(calls.updates).toBe(1)
		await fm.remove_xattr("/", "view")
		expect(live("/")?.xattrs).toEqual({})
		// remembered: no second refused merge
		expect(calls.merges - merges_before).toBe(1)
		expect(calls.updates).toBe(2)
	})

	test("cleanup leaves an unnamed picture younger than an hour; an older one goes", async () => {
		let clock = Date.parse("2026-11-04T10:00:00Z")
		const at = () => new Date(clock).toISOString()
		const { fm, rows } = world({ now: at })
		finalize_now = at
		const restore = install_fetch(rows, new Uint8Array([1]))
		try {
			const old = await fm.write_pile_image("/", "cover", new Uint8Array([1]))
			clock += 2 * 60 * 60 * 1000
			const named = await fm.write_pile_image("/", "cover", new Uint8Array([2]))
			clock += 60 * 1000
			// the next picture, uploaded, its attribute not written yet
			const next = await fm.write_pile_image("/", "cover", new Uint8Array([3]))
			clock += 60 * 1000
			await fm.set_xattr("/", "cover", named)
			const left = files_named(rows, "cover").map(row => row.name).sort()
			expect(left).toEqual([named, next].map(token => token.slice("pile:".length)).sort())
			expect(left).not.toContain(old.slice("pile:".length))
		} finally {
			finalize_now = () => ""
			restore()
		}
	})

	test("choosing an old picture again freshens it, so the cleanup keeps it", async () => {
		let clock = Date.parse("2026-11-04T10:00:00Z")
		const at = () => new Date(clock).toISOString()
		const { fm, rows } = world({ now: at })
		finalize_now = at
		const restore = install_fetch(rows, new Uint8Array([1]))
		try {
			const again = await fm.write_pile_image("/", "cover", new Uint8Array([1]))
			const current = await fm.write_pile_image("/", "cover", new Uint8Array([2]))
			await fm.set_xattr("/", "cover", current)
			clock += 2 * 60 * 60 * 1000
			// two hours later the first picture, unnamed, is chosen again
			await expect(fm.write_pile_image("/", "cover", new Uint8Array([1]))).resolves.toBe(again)
			clock += 1000
			// a cleanup from another write runs before its attribute is written
			await fm.set_xattr("/", "cover", current)
			expect(files_named(rows, "cover").map(row => row.name)).toContain(again.slice("pile:".length))
		} finally {
			finalize_now = () => ""
			restore()
		}
	})

	test("a database with the sweep RPC cleans up in one call, with the same rule", async () => {
		let clock = Date.parse("2026-11-04T10:00:00Z")
		const at = () => new Date(clock).toISOString()
		const { fm, rows, calls } = world({ now: at, server_sweep: true })
		finalize_now = at
		const restore = install_fetch(rows, new Uint8Array([1]))
		try {
			const old = await fm.write_pile_image("/", "cover", new Uint8Array([1]))
			clock += 2 * 60 * 60 * 1000
			const named = await fm.write_pile_image("/", "cover", new Uint8Array([2]))
			clock += 60 * 1000
			const next = await fm.write_pile_image("/", "cover", new Uint8Array([3]))
			clock += 60 * 1000
			await fm.set_xattr("/", "cover", named)
			const left = files_named(rows, "cover").map(row => row.name).sort()
			expect(left).toEqual([named, next].map(token => token.slice("pile:".length)).sort())
			expect(left).not.toContain(old.slice("pile:".length))
			expect(calls.sweeps).toBe(1)
			expect(calls.deletes).toBe(0)
		} finally {
			finalize_now = () => ""
			restore()
		}
	})

	test("an old picture chosen again that a cleanup took at that moment is uploaded again", async () => {
		let clock = Date.parse("2026-11-04T10:00:00Z")
		const at = () => new Date(clock).toISOString()
		const { fm, rows, puts } = world({ now: at, freshen_misses_once: true })
		finalize_now = at
		const restore = install_fetch(rows, new Uint8Array([1]))
		try {
			const again = await fm.write_pile_image("/", "cover", new Uint8Array([1]))
			const current = await fm.write_pile_image("/", "cover", new Uint8Array([2]))
			await fm.set_xattr("/", "cover", current)
			clock += 2 * 60 * 60 * 1000
			const uploads = puts.length
			await expect(fm.write_pile_image("/", "cover", new Uint8Array([1]))).resolves.toBe(again)
			// the freshen found it gone: the bytes went up once more, and the file is there
			expect(puts.length).toBe(uploads + 2)
			expect(files_named(rows, "cover").map(row => row.name)).toContain(again.slice("pile:".length))
		} finally {
			finalize_now = () => ""
			restore()
		}
	})

	test("a tile asks for the preview; an original on request never does", async () => {
		const { fm, rows } = world()
		const bytes = new Uint8Array([5, 6])
		const restore = install_fetch(rows, bytes)
		try {
			const token = await fm.write_pile_image("/", "cover", bytes)
			const path = `/.pile/${token.slice("pile:".length)}`
			presign_queries.length = 0
			await fm.get_media_src(path, { preview: true })
			await fm.get_media_src(path)
			await fm.get_media_src(path, { preview: true, original: true })
			expect(presign_queries.map(query => [query.includes("preview=1"), query.includes("original=1")])).toEqual([
				[true, false],
				[false, false],
				[false, true],
			])
		} finally {
			restore()
		}
	})

	test("a picture is read with one presign by path; an older backend falls back to the id lookup", async () => {
		const { fm, rows } = world()
		const bytes = new Uint8Array([5, 6])
		const restore = install_fetch(rows, bytes)
		presigns.length = 0
		try {
			const token = await fm.write_pile_image("/", "cover", bytes)
			await expect(fm.read_pile_image("/", token)).resolves.toEqual(bytes)
			expect(presigns).toEqual(["path"])

			const older = world()
			const restore_older = install_fetch(older.rows, bytes)
			presign_by_path_refused = true
			presigns.length = 0
			try {
				const again = await older.fm.write_pile_image("/", "cover", bytes)
				await expect(older.fm.read_pile_image("/", again)).resolves.toEqual(bytes)
				await expect(older.fm.read_pile_image("/", again)).resolves.toEqual(bytes)
				// one refused try, then the id lookup for both reads
				expect(presigns).toEqual(["entry", "entry"])
			} finally {
				presign_by_path_refused = false
				restore_older()
			}
		} finally {
			restore()
		}
	})

	test("a refused xattr path does not purge its picture", async () => {
		const { fm, rows } = world()
		const bytes = new Uint8Array([4])
		const restore = install_fetch(rows, bytes)
		try {
			const token = await fm.write_pile_image("/", "cover", bytes)
			await fm.set_xattr("/", "cover", token)
			const { missing } = await fm.set_xattrs([{ id: "/", xattrs: { cover: "TOO" } }])
			expect(missing).toEqual(["/"])
			expect(files_named(rows, "cover")).toHaveLength(1)
		} finally {
			restore()
		}
	})

	describe("delete with a receipt", () => {
		function seeded() {
			const w = world()
			w.rows.set("box", blank({ id: "box", parent_id: "root", name: "box", kind: "folder", path: "/box" }))
			w.rows.set("a", blank({ id: "a", parent_id: "box", name: "a.md", kind: "file", path: "/box/a.md" }))
			return w
		}

		test("a deleted file comes back by its row id, as \"name (1)\" when its name was taken", async () => {
			const { fm, rows } = seeded()
			const receipt = await fm.remove_with_receipt!("/box/a.md")
			expect(receipt).toEqual({ id: "/box/a.md", ticket: "a" })
			expect(rows.get("a")!.deleted_at).not.toBeNull()

			expect(await fm.restore_removed!(receipt!)).toEqual({ id: "/box/a.md" })
			expect(rows.get("a")!.deleted_at).toBeNull()

			const again = await fm.remove_with_receipt!("/box/a.md")
			rows.set("a2", blank({ id: "a2", parent_id: "box", name: "a.md", kind: "file", path: "/box/a.md" }))
			expect(await fm.restore_removed!(again!)).toEqual({ id: "/box/a (1).md" })
		})

		test("a purged entry, or one whose folder went to the trash, cannot come back", async () => {
			const { fm, rows } = seeded()
			const receipt = await fm.remove_with_receipt!("/box/a.md")
			rows.get("box")!.deleted_at = "later"
			expect(await fm.restore_removed!(receipt!)).toBe("gone")
			rows.delete("a")
			expect(await fm.restore_removed!(receipt!)).toBe("gone")
		})

		test("an entry someone brought back already is where they put it", async () => {
			const { fm, rows } = seeded()
			const receipt = await fm.remove_with_receipt!("/box/a.md")
			Object.assign(rows.get("a")!, { deleted_at: null, name: "a (1).md", path: "/box/a (1).md" })
			expect(await fm.restore_removed!(receipt!)).toEqual({ id: "/box/a (1).md" })
		})
	})
})

describe("read_text_files", () => {
	function batch_client(rows: (paths: string[]) => unknown[]) {
		const calls: { table: string; select: string; filters: string[]; paths: string[] }[] = []
		const client = {
			from(table: string) {
				const call = { table, select: "", filters: [] as string[], paths: [] as string[] }
				const builder = {
					select(columns: string) { call.select = columns; return builder },
					eq(column: string, value: string) { call.filters.push(`${column}=${value}`); return builder },
					in(_column: string, values: string[]) { call.paths = values; return builder },
					is(column: string, value: null) {
						call.filters.push(`${column} is ${value}`)
						calls.push(call)
						return Promise.resolve({ data: rows(call.paths), error: null })
					},
				}
				return builder
			},
		} as unknown as SupabaseClient
		const fm = createCloudFileManager({ client, workspace_id: "ws", backend_url: "https://backend.example" })
		return { fm, calls }
	}

	test("reads a folder's notes with their text in one request, leaving out files and missing ones", async () => {
		const { fm, calls } = batch_client(() => [
			{ path: "/a.md", storage_key: null, entry_contents: { content: "A" } },
			{ path: "/b.txt", storage_key: null, entry_contents: [{ content: "" }] },
			{ path: "/pic.png", storage_key: "k", entry_contents: null },
		])
		const found = await fm.read_text_files!(["/a.md", "/b.txt", "/pic.png", "/gone.md", "/a.md"])
		expect([...found]).toEqual([["/a.md", "A"], ["/b.txt", ""]])
		expect(calls).toHaveLength(1)
		expect(calls[0]).toMatchObject({
			table: "entries",
			select: "path, storage_key, entry_contents(content)",
			filters: ["workspace_id=ws", "deleted_at is null"],
			paths: ["/a.md", "/b.txt", "/pic.png", "/gone.md"],
		})
	})

	test("splits many or long paths into requests that fit a URL", async () => {
		const { fm, calls } = batch_client(() => [])
		const many = Array.from({ length: 130 }, (_, index) => `/n${index}.md`)
		await fm.read_text_files!(many)
		expect(calls.map(call => call.paths.length)).toEqual([60, 60, 10])

		calls.length = 0
		const long = Array.from({ length: 4 }, (_, index) => `/${"x".repeat(1400)}${index}.md`)
		await fm.read_text_files!(long)
		expect(calls.map(call => call.paths.length)).toEqual([2, 2])
	})
})
