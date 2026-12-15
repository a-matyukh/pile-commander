import { ref } from 'vue'
import {
	active_step,
	createBrowserFileManager,
	createFileManager,
	workspace_root_info,
	type FileManager,
	type WorkspaceRootInfo,
} from '@pile-commander/file-manager'
import type { Drive, DriveRoot } from '@/domain/Drive'
import type { LoadWorkspaceOptions, WorkspaceStore } from '@/domain/Store'
import type { WorkspacesListItem } from '@/domain/WorkspacesList'
import { t } from '@/i18n'
import { is_desktop } from '@/isDesktop'
import { require_browser_storage } from '@/services/workspace/browserStorage'
import { normalize_workspace_id, path_separator } from '@/services/workspace/paths'
import { pending_entry_xattr } from '@/services/workspace/xattrs'
import cloud from '@/store/cloud'
import { require_supabase } from '@/services/cloud/client'
import { keep_cloud_roots, kept_cloud_roots, root_info_with_kept } from '@/services/cloud/rootInfoMemory'
import { cloud_workspaces_ready, cloud_workspaces_synced } from './cloud_list'
import { DEMO_ROOT, public_roots } from './public_roots'
import { createWorkspaceStore } from '@/store/createWorkspaceStore'
import { adopt_workspace } from '@/store/index'
import { open_workspace_store } from '@/store/helpers/openWorkspaceStore'

/** Passed only to the Explorer's local file manager. The old UI does not use it. */
export const explorer_local_file_manager_options = { remove_to_trash: true } as const

export function create_explorer_local_file_manager(): FileManager {
	return createFileManager('local', explorer_local_file_manager_options)
}

export const BROWSER_ROOT = '/browser-desktops'

export type ExplorerDriveDeps = {
	is_desktop: boolean
	home_path(): Promise<string>
	local_file_manager(): FileManager
	open_cloud(item: WorkspacesListItem, opts?: LoadWorkspaceOptions): Promise<WorkspaceStore>
	/** The demo pack, in memory: changes are not saved */
	open_demo?(): Promise<WorkspaceStore>
	cloud_roots(): Promise<DriveRoot[]>
	/**
	 * A cloud root's name, for opening its store: from the list already in
	 * hand, without `cloud_roots`' look-ahead reads of every root. Without it
	 * the name comes from `cloud_roots`
	 */
	cloud_root_name?(root_id: string): Promise<string | undefined>
	/**
	 * The name once the list is in (at launch it may still be loading): a
	 * root opened before it is named then, instead of waiting for the list
	 */
	cloud_root_name_later?(root_id: string): Promise<string | undefined>
	/**
	 * Whether the cloud's list says this root is writable; undefined when the
	 * list does not know it. A known answer opens the root without asking again
	 */
	cloud_root_can_write?(root_id: string): boolean | undefined
	browser_file_manager(): Promise<FileManager>
	adopt(workspace: WorkspaceStore | null): void
	/** How long the cloud's stores stay open after the user leaves the cloud (tests shorten it) */
	cloud_warm_ms?: number
}

/**
 * Leaving the cloud for ~ and coming back must not read it all again: the
 * cloud's open folders stay open (their lists, and the live channel that
 * keeps them current) this long after the user leaves the cloud
 */
export const CLOUD_WARM_MS = 10 * 60_000

/**
 * A root's store opened for a transition but not shown yet. It is held, so
 * no sweep closes it while the transition reads its folder. `commit` shows
 * it (the current root, adopted, then a sweep); `release` lets it go. Either
 * ends the hold; the second call does nothing.
 */
export type PreparedRoot = {
	store: WorkspaceStore
	/** False when the transition lost or the drive was closed: nothing changes */
	commit(still_current?: () => boolean): boolean
	release(): void
}

export type ExplorerDrives = {
	/** The sources the user picks: this Mac or browser storage, and the cloud */
	drives(): Drive[]
	/** Any drive by id, also the ones that are not sources: a publication ("public"), the demo */
	drive(id: string): Drive | null
	/** Opens the root's store and shows it, without disposing stores Drive still holds. */
	open(drive_id: string, root_id: string, still_current?: () => boolean): Promise<WorkspaceStore>
	/**
	 * Opens the root's store without showing it: the root on screen stays
	 * current until `commit`, so a transition that fails or is dropped leaves
	 * it as it was
	 */
	prepare(drive_id: string, root_id: string, folder_hint?: string): Promise<PreparedRoot>
	/** `prepare` for a local path: under ~ the home root, anything else its own root */
	prepare_local_path(path: string): Promise<PreparedRoot>
	/** A path under ~ uses the home store. Anything else becomes its own local root. */
	open_local_path(path: string, still_current?: () => boolean): Promise<WorkspaceStore>
	/** Desktop opens ~. The web app opens the browser-storage root. */
	open_default(): Promise<WorkspaceStore>
	/** Roots the tree currently has expanded. Unlisted open stores are disposed. */
	set_expanded(root_ids: Iterable<string>, drive_id?: string | null): void
	/**
	 * Keeps a root's store open while an operation uses it (a transfer into a
	 * collapsed root). The release lets the next sweep close it, and sweeps
	 */
	hold(root_id: string): () => void
	/** Closes every store Drive holds and forgets outside roots. Does not close a store it does not hold. */
	dispose_all(): void
}

const store_key = (drive_id: string, root_id: string) => `${drive_id}\0${root_id}`

export function is_within(path: string, root: string): boolean {
	const id = normalize_workspace_id(path)
	const base = normalize_workspace_id(root)
	if (id === base) return true
	const sep = path_separator(base)
	const prefix = base === sep ? sep : base + sep
	return id.startsWith(prefix)
}

function basename_of(path: string): string {
	const trimmed = normalize_workspace_id(path)
	const sep = path_separator(trimmed)
	const index = trimmed.lastIndexOf(sep)
	return index === -1 ? trimmed : trimmed.slice(index + 1)
}

async function ensure_browser_root(): Promise<void> {
	const storage = require_browser_storage()
	if (await storage.has(BROWSER_ROOT)) return
	await storage.apply({
		entries: [{ path: BROWSER_ROOT, type: 'folder', xattrs: {} }],
	})
}

export function create_explorer_drives(deps: ExplorerDriveDeps): ExplorerDrives {
	const stores = new Map<string, WorkspaceStore>()
	const opening = new Map<string, Promise<WorkspaceStore>>()
	const outside = new Set<string>()
	const expanded = new Set<string>()
	const holds = new Map<string, number>()
	let home: string | null = null
	let current_root_id: string | null = null
	/** The drive of the store on screen: another drive's expanded roots are not kept */
	let current_drive_id: string | null = null
	/** The drive whose tree reported `expanded` */
	let expanded_drive_id: string | null = null
	let epoch = 0
	const warm_ms = deps.cloud_warm_ms ?? CLOUD_WARM_MS
	/** Cloud stores that were on screen or expanded: only these stay warm */
	const shown = new Set<string>()
	/** Cloud stores left behind, with when they close */
	const warm = new Map<string, { until: number; timer: ReturnType<typeof setTimeout> }>()

	const home_id = async () => {
		home ??= normalize_workspace_id(await deps.home_path())
		return home
	}

	const kept = (root_id: string) => root_id === current_root_id || expanded.has(root_id) || holds.has(root_id)

	/**
	 * A store stays while it is on screen, held by an operation, or expanded in
	 * the tree of the drive on screen. Leaving a publication or the demo for
	 * another drive closes their stores (and a publication's live channel)
	 */
	const kept_store = (key: string) => {
		const drive_id = key.slice(0, key.indexOf('\0'))
		const root_id = key.slice(key.indexOf('\0') + 1)
		if (holds.has(root_id)) return true
		if (drive_id === current_drive_id && root_id === current_root_id) return true
		return drive_id === expanded_drive_id && expanded.has(root_id)
	}

	/**
	 * Away from the cloud: another drive is current, or the tree lists another
	 * drive. Moving between cloud roots closes the one left, as before
	 */
	const away_from_cloud = () =>
		current_drive_id !== 'cloud' || (expanded_drive_id !== null && expanded_drive_id !== 'cloud')

	const cool = (key: string) => {
		const entry = warm.get(key)
		if (!entry) return
		clearTimeout(entry.timer)
		warm.delete(key)
	}

	/** True while the store stays open although nothing keeps it */
	const stays_warm = (key: string) => {
		const entry = warm.get(key)
		if (entry) return Date.now() < entry.until
		if (!key.startsWith('cloud\0') || !shown.has(key) || !away_from_cloud()) return false
		warm.set(key, {
			until: Date.now() + warm_ms,
			timer: setTimeout(() => sweep(), warm_ms),
		})
		return true
	}

	const sweep = () => {
		for (const [key, store] of stores) {
			const root_id = key.slice(key.indexOf('\0') + 1)
			if (kept_store(key)) {
				if (!holds.has(root_id)) shown.add(key)
				cool(key)
				continue
			}
			if (!store.is_disposed && stays_warm(key)) continue
			cool(key)
			shown.delete(key)
			store.dispose()
			stores.delete(key)
			outside.delete(root_id)
		}
	}

	async function local_store(root_id: string, name: string): Promise<WorkspaceStore> {
		const workspace = await createWorkspaceStore(
			{ id: root_id, type: 'local', name },
			deps.local_file_manager(),
			{ root_folder_id: root_id, shallow_root: true },
		)
		if (!workspace) throw new Error(t('app_errors.drive_open_failed', { name }))
		return workspace
	}

	async function load_store(drive_id: string, root_id: string, folder_hint?: string): Promise<WorkspaceStore> {
		if (drive_id === 'local') {
			const home_path = await home_id()
			const name = root_id === home_path ? t('source.local') : basename_of(root_id)
			return local_store(root_id, name)
		}
		if (drive_id === 'browser') {
			const fm = await deps.browser_file_manager()
			const workspace = await createWorkspaceStore(
				{ id: root_id, type: 'browser', name: t('source.browser_disk') },
				fm,
				{ root_folder_id: root_id },
			)
			if (!workspace) throw new Error(t('app_errors.browser_storage_failed'))
			return workspace
		}
		if (drive_id === 'cloud') {
			const name = deps.cloud_root_name
				? await active_step('root_name', () => deps.cloud_root_name!(root_id))
				: (await active_step('cloud_roots', () => deps.cloud_roots())).find(item => item.id === root_id)?.name
			const known_can_write = deps.cloud_root_can_write?.(root_id)
			const opts: LoadWorkspaceOptions = {}
			if (folder_hint) opts.also_read = folder_hint
			if (known_can_write !== undefined) opts.known_can_write = known_can_write
			const store = await deps.open_cloud(
				{ id: root_id, type: 'cloud', name: name ?? root_id },
				Object.keys(opts).length ? opts : undefined,
			)
			if (!name && deps.cloud_root_name_later) {
				void deps.cloud_root_name_later(root_id).then((later) => {
					if (later && !store.is_disposed) store.name = later
				})
			}
			return store
		}
		if (drive_id === 'public') {
			// Someone's publication: read-only, as the old public viewer
			return deps.open_cloud(
				{ id: root_id, type: 'cloud', name: public_roots.get(root_id)?.name ?? root_id },
				{ public_readonly: true },
			)
		}
		if (drive_id === 'demo' && deps.open_demo) return deps.open_demo()
		throw new Error(`Unknown drive “${drive_id}”`)
	}

	async function store_for(drive_id: string, root_id: string, folder_hint?: string): Promise<WorkspaceStore> {
		const key = store_key(drive_id, root_id)
		const existing = stores.get(key)
		if (existing && !existing.is_disposed) return existing
		stores.delete(key)
		const pending = opening.get(key)
		if (pending) return pending
		const epoch_at_start = epoch
		const job = load_store(drive_id, root_id, folder_hint).then(
			(store) => {
				opening.delete(key)
				if (epoch_at_start !== epoch) {
					store.dispose()
					throw new Error('Drive was closed')
				}
				stores.set(key, store)
				// The window's undo history finds the store again by this
				store.history_ref = { drive_id, root_id }
				return store
			},
			(error: unknown) => {
				opening.delete(key)
				throw error
			},
		)
		opening.set(key, job)
		return job
	}

	async function open(
		drive_id: string,
		root_id: string,
		still_current?: () => boolean,
	): Promise<WorkspaceStore> {
		const epoch_at_start = epoch
		const store = await store_for(drive_id, root_id)
		if (epoch_at_start !== epoch || store.is_disposed) return store
		// A lost transition must not adopt, and must not dispose: it often
		// shares this store with the winner (two folders of one root). The
		// next successful open sweeps a root nobody kept; dispose_all does too.
		if (still_current && !still_current()) return store
		current_root_id = root_id
		current_drive_id = drive_id
		deps.adopt(store)
		sweep()
		return store
	}

	function hold(root_id: string) {
		holds.set(root_id, (holds.get(root_id) ?? 0) + 1)
		let released = false
		return () => {
			if (released) return
			released = true
			const left = (holds.get(root_id) ?? 1) - 1
			if (left > 0) holds.set(root_id, left)
			else holds.delete(root_id)
			sweep()
		}
	}

	async function prepare(drive_id: string, root_id: string, folder_hint?: string): Promise<PreparedRoot> {
		const epoch_at_start = epoch
		// Held from the start: another transition's sweep must not close the
		// store while this one reads its folder (they may share it)
		const release_hold = hold(root_id)
		let store: WorkspaceStore
		try {
			store = await store_for(drive_id, root_id, folder_hint)
		} catch (error) {
			release_hold()
			throw error
		}
		let done = false
		return {
			store,
			commit(still_current) {
				if (done) return false
				done = true
				if (epoch_at_start !== epoch || store.is_disposed || (still_current && !still_current())) {
					release_hold()
					return false
				}
				current_root_id = root_id
				current_drive_id = drive_id
				deps.adopt(store)
				// the sweep now keeps this root as the current one
				release_hold()
				return true
			},
			release() {
				if (done) return
				done = true
				release_hold()
			},
		}
	}

	async function local_root(path: string): Promise<string> {
		const id = normalize_workspace_id(path)
		const home_path = await home_id()
		if (!is_within(id, home_path)) outside.add(id)
		return is_within(id, home_path) ? home_path : id
	}

	function dispose_all() {
		epoch += 1
		for (const store of stores.values()) store.dispose()
		stores.clear()
		for (const entry of warm.values()) clearTimeout(entry.timer)
		warm.clear()
		shown.clear()
		opening.clear()
		outside.clear()
		expanded.clear()
		holds.clear()
		current_root_id = null
		current_drive_id = null
		expanded_drive_id = null
	}

	const local_drive = (): Drive => ({
		id: 'local',
		kind: 'local',
		name: t('source.this_mac'),
		icon: 'tabler:device-desktop',
		trash: 'system',
		async roots() {
			const id = await home_id()
			const roots: DriveRoot[] = [{ id, name: t('source.local'), can_write: true }]
			for (const outside_id of outside) {
				if (!kept(outside_id)) continue
				roots.push({ id: outside_id, name: basename_of(outside_id), can_write: true })
			}
			return roots
		},
		store_for: (root_id) => store_for('local', root_id),
	})

	const browser_drive = (): Drive => ({
		id: 'browser',
		kind: 'browser',
		name: t('source.browser_disk'),
		icon: 'tabler:database',
		trash: null,
		async roots() {
			return [{ id: BROWSER_ROOT, name: t('source.browser_disk'), can_write: true }]
		},
		store_for: (root_id) => store_for('browser', root_id),
	})

	const cloud_drive = (): Drive => ({
		id: 'cloud',
		kind: 'cloud',
		name: t('source.cloud'),
		icon: 'tabler:cloud',
		trash: 'page',
		async roots() {
			return deps.cloud_roots()
		},
		store_for: (root_id) => store_for('cloud', root_id),
	})

	const public_drive = (): Drive => ({
		id: 'public',
		// a cloud workspace underneath: its folders start at "/"
		kind: 'cloud',
		name: t('source.hub'),
		icon: 'tabler:world',
		trash: null,
		// Only the publication on screen: the others opened this session are not "here"
		async roots() {
			const root = current_drive_id === 'public' && current_root_id ? public_roots.get(current_root_id) : undefined
			return root ? [{ id: root.id, name: root.name, can_write: false }] : []
		},
		store_for: (root_id) => store_for('public', root_id),
	})

	const demo_drive = (): Drive => ({
		id: 'demo',
		kind: 'demo',
		name: 'Demo',
		icon: 'tabler:sparkles',
		trash: null,
		async roots() {
			return [{ id: DEMO_ROOT, name: 'Demo', can_write: true }]
		},
		store_for: (root_id) => store_for('demo', root_id),
	})

	const drives = () => deps.is_desktop
		? [local_drive(), cloud_drive()]
		: [browser_drive(), cloud_drive()]

	return {
		drives,
		drive(id: string) {
			if (id === 'public') return public_drive()
			if (id === 'demo') return demo_drive()
			return drives().find(item => item.id === id) ?? null
		},
		open,
		prepare,
		async prepare_local_path(path: string) {
			return prepare('local', await local_root(path))
		},
		async open_local_path(path: string, still_current?: () => boolean) {
			return open('local', await local_root(path), still_current)
		},
		open_default: () => deps.is_desktop
			? home_id().then(id => open('local', id))
			: open('browser', BROWSER_ROOT),
		hold,
		set_expanded(root_ids: Iterable<string>, drive_id: string | null = current_drive_id) {
			expanded_drive_id = drive_id
			expanded.clear()
			for (const id of root_ids) expanded.add(id)
			sweep()
		},
		dispose_all,
	}
}

let cloud_roots_in_flight: Promise<DriveRoot[]> | null = null

/**
 * Bumped when a read behind the shown list finds the cloud's top-level
 * folders changed: whoever lists them (the tree) asks again
 */
export const cloud_roots_revision = ref(0)

/** A read behind the list just finished: showing it again does not start another */
const BEHIND_AGAIN_MS = 2000
let behind_in_flight: Promise<void> | null = null
let behind_done_at = 0

function with_info(
	list: readonly { id: string; name: string; can_write: boolean }[],
	info: Record<string, WorkspaceRootInfo>,
): DriveRoot[] {
	// A view still being saved shows on the closed root too: the list read before the write landed must not put the old one back
	return list.map((root) => {
		const pending = pending_entry_xattr('/', 'view', root.id)
		const view = pending === undefined ? info[root.id]?.view : (pending ?? undefined)
		return { id: root.id, name: root.name, can_write: root.can_write, view, subfolders: info[root.id]?.subfolders }
	})
}

/** The cloud's answer: its list, then each root's view and subfolders. Kept for next time */
async function read_fresh_cloud_roots(): Promise<DriveRoot[]> {
	await cloud_workspaces_ready()
	const list = cloud.workspaces.map(ws => ({
		id: ws.id,
		name: ws.name,
		can_write: cloud.role_of(ws.id) !== 'viewer',
	}))
	// Each top-level folder's own view and subfolders, so the tree shows its
	// icon and chevron before it is opened. Without them: a plain folder
	// with a chevron
	// A failed read keeps what the last one said, so the icons and chevrons do not blink away
	const ids = list.map(root => root.id)
	const fresh: Record<string, WorkspaceRootInfo> | null = await workspace_root_info(require_supabase(), ids)
		.catch(() => null)
	const owner = cloud.user?.id
	const info = root_info_with_kept(owner, ids, fresh)
	if (owner && cloud_workspaces_synced()) keep_cloud_roots(owner, list)
	return with_info(list, info)
}

/**
 * The list of top-level folders is read again at most this often: when the
 * cloud is shown and when the window comes back. A folder made, renamed,
 * shared or trashed on another device shows up then, not after a restart
 */
const LIST_AGAIN_MS = 10_000
let list_read_at = 0

export function refresh_cloud_list(): Promise<void> {
	// The first list is the sign-in's own read; this is only for later ones
	if (!cloud.user || !cloud_workspaces_synced()) return Promise.resolve()
	if (Date.now() - list_read_at < LIST_AGAIN_MS) return Promise.resolve()
	list_read_at = Date.now()
	return cloud.fetch_workspaces({ join: true }).catch(() => {})
}

if (typeof window !== 'undefined') {
	const back = () => { void refresh_cloud_list() }
	window.addEventListener('focus', back)
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') back()
	})
}

/** Reads the cloud behind a list already shown; a different answer asks the tree again */
function refresh_behind(shown: DriveRoot[]) {
	if (behind_in_flight || Date.now() - behind_done_at < BEHIND_AGAIN_MS) return
	const owner = cloud.user?.id
	behind_in_flight = refresh_cloud_list()
		.then(() => read_fresh_cloud_roots())
		.then((fresh) => {
			if (cloud.user?.id !== owner) return
			if (JSON.stringify(fresh) !== JSON.stringify(shown)) cloud_roots_revision.value += 1
		})
		.catch(() => {})
		.finally(() => {
			behind_done_at = Date.now()
			behind_in_flight = null
		})
}

/**
 * The cloud's top-level folders. What was listed before shows at once —
 * the list in memory, or the one kept on this device after a restart — and
 * the cloud is read behind it. Only the very first visit waits for the cloud
 */
function read_cloud_roots(): Promise<DriveRoot[]> {
	const owner = cloud.user?.id
	// Read before any await: the tree's effect follows the list as it loads
	void cloud.is_loading
	const loaded = cloud.workspaces.length > 0 || cloud_workspaces_synced()
	if (owner) {
		const list = loaded
			? cloud.workspaces.map(ws => ({
				id: ws.id,
				name: ws.name,
				can_write: cloud.role_of(ws.id) !== 'viewer',
			}))
			: kept_cloud_roots(owner)
		if (list) {
			const shown = with_info(list, root_info_with_kept(owner, list.map(root => root.id), null))
			refresh_behind(shown)
			return Promise.resolve(shown)
		}
	}
	// The tree asks again on every move; callers at the same time share one read
	cloud_roots_in_flight ??= read_fresh_cloud_roots().finally(() => { cloud_roots_in_flight = null })
	return cloud_roots_in_flight
}

export const explorer_drives = create_explorer_drives({
	is_desktop,
	async home_path() {
		const { homeDir } = await import('@tauri-apps/api/path')
		return homeDir()
	},
	local_file_manager: create_explorer_local_file_manager,
	open_cloud: (item, opts) => open_workspace_store(item, opts),
	open_demo: () => open_workspace_store({ type: 'demo', id: DEMO_ROOT, name: 'Demo' }),
	cloud_roots: read_cloud_roots,
	// In hand when the list is loaded; at launch it may not be yet, and the
	// root opens without waiting for it (its name follows)
	async cloud_root_name(root_id) {
		return cloud.workspaces.find(ws => ws.id === root_id)?.name
	},
	async cloud_root_name_later(root_id) {
		await cloud_workspaces_ready()
		return cloud.workspaces.find(ws => ws.id === root_id)?.name
	},
	cloud_root_can_write(root_id) {
		const role = cloud.role_of(root_id)
		if (role) return role !== 'viewer'
		const owner = cloud.user?.id
		return owner ? kept_cloud_roots(owner)?.find(root => root.id === root_id)?.can_write : undefined
	},
	async browser_file_manager() {
		await ensure_browser_root()
		return createBrowserFileManager(require_browser_storage())
	},
	adopt: adopt_workspace,
})
