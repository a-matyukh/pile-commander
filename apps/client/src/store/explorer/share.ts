import { computed } from 'vue'
import { createFileManager } from '@pile-commander/file-manager'
import type { FolderRef } from '@/domain/Drive'
import { t } from '@/i18n'
import { is_desktop } from '@/isDesktop'
import type { SyncedOn } from '@/services/cloud/syncedOn'
import { create_window_manager } from '@/services/window/WindowManager'
import { normalize_workspace_id, path_separator } from '@/services/workspace/paths'
import { export_workspace_to_pile } from '@/services/workspace/pack'
import { error_message } from '@/store/helpers/reportError'
import { pile_archive_name, run_pile_export } from './exportPile'
import store from '@/store'
import { open_bridge, type BridgeDoor } from '@/store/bridge'
import cloud from '@/store/cloud'
import type { SyncNowOptions, SyncStatus } from '@/services/cloud/sync/syncEngine'
import { find_moved_folder, type SyncLink, sync_link_of, sync_now, sync_statuses, sync_workspace_to_folder, synced_folder_of, take_over_link, unlink_folder } from '@/store/localSync'
import { bridge_door_for, open_share_window, type ShareWindow } from '@/store/explorer/sharePublishPanel'
import { explorer_navigation } from './navigation'
import { explorer_drives } from './drives'
import { root_folder_id } from './folder_header'
export { pile_line_state, sync_badge } from './pile_line'

/**
 * "Share" and "Sync" in the folder header, as in the prototype. A cloud
 * folder shares its top-level folder (a cloud workspace) through the old
 * interface's dialogs. A folder on this Mac or in browser storage shares
 * itself through a cloud copy, as the old interface's "Share…" did: the copy
 * opens and the dialog follows. A drive root (~, browser storage) is neither
 * shared nor synced: it is the whole drive
 */
export type ShareItems = {
	export: boolean
	share_with: boolean
	publish: boolean
}

function is_drive_root(ref: FolderRef): boolean {
	return normalize_workspace_id(ref.folder_id) === root_folder_id(ref)
}

export function share_items(ref: FolderRef): ShareItems {
	if (ref.drive_id === 'cloud') {
		// sharing and publishing are the owner's; anyone may take a copy
		const owner = cloud.role_of(ref.root_id) === 'owner'
		return { export: true, share_with: owner, publish: owner }
	}
	const local = !is_drive_root(ref) && cloud.is_configured
	return { export: is_desktop && ref.drive_id === 'local' && !is_drive_root(ref), share_with: local, publish: local }
}

function bridge_source(ref: FolderRef, name: string) {
	return { type: ref.drive_id === 'local' ? 'local' as const : 'browser' as const, id: normalize_workspace_id(ref.folder_id), name }
}

export function copy_to_cloud(ref: FolderRef, name: string, door: BridgeDoor, share_target?: ShareWindow): void {
	open_bridge(bridge_source(ref, name), door, { origin: ref, share_target })
}

/**
 * Saves the folder as a .pile. A cloud folder exports its whole top-level
 * folder: a save dialog on desktop, a browser download on the web.
 */
export async function export_folder(ref: FolderRef, name: string): Promise<void> {
	try {
		if (ref.drive_id === 'cloud') {
			const drive = explorer_drives.drives().find(item => item.id === 'cloud')
			if (drive) await store.export_current_workspace(await drive.store_for(ref.root_id))
			return
		}
		const zip_path = await create_window_manager().save_pile_file(`${name}.pile`)
		if (!zip_path) return
		await run_pile_export(name, async (notify) => {
			notify.packing()
			await export_workspace_to_pile(createFileManager('local'), ref.folder_id, zip_path)
			return { file_name: pile_archive_name(zip_path, `${name}.pile`), path: zip_path }
		})
	} catch (error) {
		report(error)
	}
}

/**
 * Auto-sync keeps a folder on this Mac in step with a cloud copy, both ways,
 * while the app is open. A folder on this Mac links itself; a cloud folder
 * links its top-level folder to a new folder on this Mac. One link per side
 */
export function can_sync(ref: FolderRef, can_write: boolean): boolean {
	if (!is_desktop || !cloud.is_configured) return false
	if (ref.drive_id === 'cloud') return can_write
	return ref.drive_id === 'local' && !is_drive_root(ref)
}

/**
 * The signed-in account's link this folder is the top of: a folder on this
 * Mac by its path, a cloud folder by its top-level folder. Another account's
 * link on this device does not count: it does not sync while that account is
 * signed out, and its cloud folder may be gone
 */
export function sync_link_for(ref: FolderRef): SyncLink | null {
	if (ref.drive_id === 'cloud') return synced_folder_of(ref.root_id)
	const link = sync_link_of(normalize_workspace_id(ref.folder_id))
	return link && link.user_id === cloud.user?.id ? link : null
}

/** This folder, then each parent, nearest first. `/a/b` yields `/a/b`, `/a`. */
export function folder_and_ancestors(folder_id: string): string[] {
	const sep = path_separator(folder_id)
	const paths: string[] = []
	let current = normalize_workspace_id(folder_id)
	while (current) {
		paths.push(current)
		const slash = current.lastIndexOf(sep)
		if (slash <= 0) break
		current = current.slice(0, slash)
	}
	return paths
}

/**
 * The signed-in account's sync link on this folder or a parent of it.
 * Another account's link on this device does not count.
 */
export function sync_link_covering(ref: FolderRef): SyncLink | null {
	const user_id = cloud.user?.id
	if (!user_id) return null
	if (ref.drive_id === 'cloud') return synced_folder_of(ref.root_id, user_id)
	if (ref.drive_id !== 'local') return null
	for (const path of folder_and_ancestors(ref.folder_id)) {
		const link = sync_link_of(path)
		if (link?.user_id === user_id) return link
	}
	return null
}

/**
 * Share and publish open the cloud folder when one already exists: the cloud
 * workspace itself, or the sync link of this account on this folder or a parent.
 * Otherwise the folder still has to be copied.
 */
export function open_shared_cloud(ref: FolderRef, name: string, window: ShareWindow): void {
	if (ref.drive_id === 'cloud') {
		const cloud_name = cloud.workspaces.find(ws => ws.id === ref.root_id)?.name ?? name
		open_share_window(ref.root_id, window, cloud_name)
		return
	}
	const link = sync_link_covering(ref)
	if (link) {
		open_share_window(link.workspace_id, window, link.name)
		return
	}
	copy_to_cloud(ref, name, bridge_door_for(window), window)
}

export function use_sync_link(ref: () => FolderRef) {
	return computed(() => sync_link_covering(ref()))
}

/**
 * The tree's "synced" mark: the linked folder itself. A cloud folder shows it
 * on its top-level folder only; a folder on this Mac, on the linked folder
 */
/**
 * Other computers sync this cloud folder (a copy of the desktop app other
 * than this one, lately), or null. Only a cloud folder's top level syncs
 */
export function synced_elsewhere(ref: FolderRef): SyncedOn | null {
	if (ref.drive_id !== 'cloud' || ref.folder_id !== '/') return null
	return cloud.synced_on[ref.root_id] ?? null
}

export function shows_synced(ref: FolderRef): boolean {
	if (ref.drive_id === 'cloud' && ref.folder_id !== '/') return false
	return sync_link_for(ref) !== null || synced_elsewhere(ref) !== null
}

/** The sync status of the link this folder is the top of, on this computer; null elsewhere */
export function sync_status_of(ref: FolderRef): SyncStatus | null {
	const link = sync_link_for(ref)
	return link ? sync_statuses[link.root] ?? null : null
}

/** "just now", "5 min ago", then the date and time */
export function sync_ago(epoch_ms: number): string {
	const minutes = Math.round((Date.now() - epoch_ms) / 60_000)
	if (minutes < 1) return t('sync.just_now')
	if (minutes < 60) return t('sync.min_ago', { n: minutes })
	return new Date(epoch_ms).toLocaleString()
}

/**
 * The badge's tip: synced on this computer, or with which other computers
 * and when the latest of them last synced. In the browser every computer is
 * "a computer"; in the desktop app it is "another computer"
 */
export function synced_tip(ref: FolderRef): string {
	const elsewhere = sync_link_for(ref) ? null : synced_elsewhere(ref)
	if (!elsewhere) return t('badge.synced')
	const when = sync_ago(elsewhere.last_pass_at)
	const n = elsewhere.devices
	if (is_desktop) {
		return n > 1 ? t('badge.synced_other_computers', { n, when }) : t('badge.synced_other_computer', { when })
	}
	return n > 1 ? t('badge.synced_computers', { n, when }) : t('badge.synced_computer', { when })
}

function report(error: unknown) {
	store.last_error = error_message(error)
}

export async function start_sync(ref: FolderRef, name: string): Promise<void> {
	if (ref.drive_id !== 'cloud') {
		copy_to_cloud(ref, name, 'sync')
		return
	}
	try {
		const root_name = cloud.workspaces.find(ws => ws.id === ref.root_id)?.name ?? name
		const root = await sync_workspace_to_folder({ id: ref.root_id, name: root_name })
		if (root) await explorer_navigation.open_local_path(root)
	} catch (error) {
		report(error)
	}
}

/** "Continue syncing here" for a folder another copy of the app syncs */
export async function continue_sync_here(ref: FolderRef, name: string): Promise<void> {
	try {
		await take_over_link(normalize_workspace_id(ref.folder_id), name)
	} catch (error) {
		report(error)
	}
}

/** Opens the synced folder a folder on this Mac syncs as part of */
export async function open_sync_root(link: SyncLink): Promise<void> {
	try {
		await explorer_navigation.open_local_path(link.root)
	} catch (error) {
		report(error)
	}
}

/** "Find…": the person points at a synced folder that is not where it was */
export async function find_sync_folder(link: SyncLink): Promise<void> {
	try {
		await find_moved_folder(link)
	} catch (error) {
		report(error)
	}
}

export async function stop_sync(link: SyncLink): Promise<void> {
	try {
		await unlink_folder(link.root)
	} catch (error) {
		report(error)
	}
}

export async function sync_link_now(link: SyncLink, options: SyncNowOptions = {}): Promise<void> {
	try {
		await sync_now(link.root, options)
	} catch (error) {
		report(error)
	}
}

/** The other side of the link: the cloud copy from this Mac, the folder on this Mac from the cloud */
export async function open_other_side(ref: FolderRef, link: SyncLink): Promise<void> {
	try {
		if (ref.drive_id === 'cloud') await explorer_navigation.open_local_path(link.root)
		else await explorer_navigation.open_folder({ drive_id: 'cloud', root_id: link.workspace_id, folder_id: '/' })
	} catch (error) {
		report(error)
	}
}

function last_name(path: string): string {
	return path.split(/[\\/]/).filter(Boolean).pop() ?? path
}

/**
 * What trashing this folder does to the other copy of a synced folder, said
 * in the confirmation, or null when the folder is not synced:
 * - a cloud folder's top level: the cloud copy only goes, the computers'
 *   folders stay and their sync pauses;
 * - a folder inside a synced cloud folder: the sync trashes it on the
 *   computers too;
 * - a synced folder on this Mac itself: the cloud copy stays;
 * - a folder inside one: the sync trashes it in the cloud too.
 */
export type TrashSyncNote = {
	text: string
	/** The other copy goes to its trash too (a warning), rather than staying (a reassurance) */
	also_there: boolean
}

/** What is being trashed, for the pronoun in the note: a folder, a file, or several items */
export type TrashForm = 'folder' | 'file' | 'items'

export function trash_sync_note(ref: FolderRef, form: TrashForm = 'folder'): TrashSyncNote | null {
	const stays = (text: string): TrashSyncNote => ({ text, also_there: false })
	const it = t(`tree.trash_it_${form}`)
	const goes = (key: string, params: Record<string, string> = {}): TrashSyncNote =>
		({ text: t(key, { it, ...params }), also_there: true })
	if (ref.drive_id === 'cloud') {
		const here = synced_folder_of(ref.root_id)
		const elsewhere = cloud.synced_on[ref.root_id]
		if (ref.folder_id === '/') {
			if (here) return stays(t('tree.trash_synced_here', { folder: last_name(here.root) }))
			return elsewhere ? stays(t('tree.trash_synced_elsewhere')) : null
		}
		if (here) return goes('tree.trash_inside_cloud_here', { folder: last_name(here.root) })
		return elsewhere ? goes('tree.trash_inside_cloud_elsewhere') : null
	}
	if (ref.drive_id !== 'local') return null
	const link = sync_link_covering(ref)
	if (!link) return null
	const cloud_name = cloud.workspaces.find(ws => ws.id === link.workspace_id)?.name ?? link.name
	return normalize_workspace_id(ref.folder_id) === link.root
		? stays(t('tree.trash_synced_root_local', { cloud: cloud_name }))
		: goes('tree.trash_inside_local', { cloud: cloud_name })
}

/**
 * The same for several items trashed at once: the warning when the sync
 * removes any of them on the other side, else the reassurance (a synced
 * folder itself among them), else nothing
 */
export function trash_sync_note_for_many(refs: readonly FolderRef[]): TrashSyncNote | null {
	let stays: TrashSyncNote | null = null
	for (const ref of refs) {
		const note = trash_sync_note(ref, 'items')
		if (note?.also_there) return note
		stays ??= note
	}
	return stays
}
