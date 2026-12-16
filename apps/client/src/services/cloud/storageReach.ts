import { reactive } from 'vue'

/**
 * Files come straight from storage (B2), which some networks block (Belarus
 * without a VPN) while our backend and database still answer. When a storage
 * request fails with no HTTP answer at all, one check tells that case from
 * being offline or a passing blip: storage does not answer, the backend does.
 * The app then says, once per session, that a VPN usually helps
 * (StorageBlockedToast). Nothing is checked until something has failed.
 */
export const storage_reach = reactive({ blocked: false })

/** `backend_url` of client.ts, read here so storageFetch.ts stays free of the Supabase client */
const BACKEND_URL: string = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:3000'

const PROBE_TIMEOUT_MS = 8_000
/** A failure soon after a check that found storage answering is not checked again */
const RECHECK_AFTER_MS = 60_000

/** Whether anything answers at `origin` */
export type Probe = (origin: string) => Promise<boolean>

/** An opaque answer counts: the request went through, whatever the server said */
export const answers: Probe = async (origin) => {
	try {
		await fetch(`${origin}/`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
		return true
	} catch {
		return false
	}
}

let checking = false
let checked_at = -Infinity

/** A request the caller gave up on is not a network failure */
function is_abort(error: unknown): boolean {
	return error instanceof DOMException && error.name === 'AbortError'
}

/** Storage is always https; the backend may be http in development */
function origin_of(url: string, protocols: string[]): string | null {
	try {
		const parsed = new URL(url)
		return protocols.includes(parsed.protocol) ? parsed.origin : null
	} catch {
		return null
	}
}

/**
 * A request to the storage at `url` ended without an HTTP answer: checks
 * whether this network blocks storage. Resolves once the check is done
 */
export async function report_storage_failure(
	url: string,
	error?: unknown,
	probe: Probe = answers,
	now: () => number = Date.now,
): Promise<void> {
	if (storage_reach.blocked || checking || is_abort(error)) return
	if (typeof navigator !== 'undefined' && navigator.onLine === false) return
	if (now() - checked_at < RECHECK_AFTER_MS) return
	const storage = origin_of(url, ['https:'])
	const backend = origin_of(BACKEND_URL, ['https:', 'http:'])
	if (!storage || !backend || storage === backend) return
	checking = true
	try {
		const [storage_answers, backend_answers] = await Promise.all([probe(storage), probe(backend)])
		checked_at = now()
		if (!storage_answers && backend_answers) storage_reach.blocked = true
	} finally {
		checking = false
	}
}

/** For tests: a fresh session */
export function reset_storage_reach(): void {
	storage_reach.blocked = false
	checking = false
	checked_at = -Infinity
}
