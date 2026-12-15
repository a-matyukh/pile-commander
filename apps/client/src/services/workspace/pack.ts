import { invoke } from '@tauri-apps/api/core'
import { t } from '@/i18n'
import { basename, join } from '@tauri-apps/api/path'
import { makeZip } from 'client-zip'
import {
	PILE_ATTRS_FILE,
	PILE_DIR_NAME,
	is_pile_image_file,
	applyPileAttrs,
	collectPileAttrs,
	createFileManager,
	parsePileAttrsManifest,
	serializePileAttrsManifest,
	type FileManager,
	type FolderChild,
} from '@pile-commander/file-manager'
import type { ImportProgress } from '@/domain/Store'
import { run_pool } from '@/services/cloud/bridge/pool'
import { read_entry_blob, upload_mime } from './entryBytes'

export async function export_workspace_to_pile(
	fm: FileManager,
	workspace_root: string,
	zip_path: string,
): Promise<void> {
	const manifest = await collectPileAttrs(fm, workspace_root)
	const attrs_json = serializePileAttrsManifest(manifest)
	await invoke('export_workspace_zip', {
		rootPath: workspace_root,
		zipPath: zip_path,
		attrsJson: attrs_json,
	})
}

export async function import_workspace_from_pile(
	zip_path: string,
	dest_parent: string,
): Promise<{ root: string; name: string }> {
	const extracted_root = await invoke<string>('import_workspace_zip', {
		zipPath: zip_path,
		destParent: dest_parent,
	})

	const fm = createFileManager('local')
	try {
		const attrs_path = await join(extracted_root, PILE_DIR_NAME, PILE_ATTRS_FILE)
		const attrs_raw = await fm.read_text_file(attrs_path)
		let manifest
		try {
			manifest = parsePileAttrsManifest(JSON.parse(attrs_raw))
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error)
			throw new Error(t('app_errors.layout_unreadable', { file: `${PILE_DIR_NAME}/${PILE_ATTRS_FILE}`, why }))
		}

		// Drop only the manifest. Cover and background files live in the same
		// `.pile` and must stay; the strokes import writes `.pile/strokes.json` itself.
		await fm.remove(attrs_path)
		await applyPileAttrs(fm, extracted_root, manifest)
	} catch (error) {
		// The folder is this import's own: the unpacking refuses a name that is
		// taken. Left half-imported, it would only make the next attempt fail
		// with "destination already exists"
		await fm.remove(extracted_root).catch(() => {})
		throw error
	}

	const name = await basename(extracted_root)
	return { root: extracted_root, name }
}

/** Downloads in flight while a cloud workspace is written out. */
const DOWNLOAD_CONCURRENCY = 4

/** A folder name the local file system accepts for the archive root. */
export function pile_root_name(name: string): string {
	// eslint-disable-next-line no-control-regex
	const cleaned = name.replace(/[/\\:*?"<>|\x00-\x1f\x7f]/g, '_').trim().replace(/^\.+/, '')
	return cleaned || 'workspace'
}

export type PileTreeFile = {
	id: string
	name: string
	/** path below the workspace root, one name per segment */
	segments: string[]
}

/** A cloud workspace laid out for an archive. */
export type PileTree = {
	/** parents before their children */
	folders: string[][]
	files: PileTreeFile[]
}

function pile_folder_id(folder_id: string): string {
	if (folder_id === '/') return `/${PILE_DIR_NAME}`
	const sep = folder_id.includes('\\') ? '\\' : '/'
	const base = folder_id.endsWith(sep) ? folder_id.slice(0, -sep.length) : folder_id
	return `${base}${sep}${PILE_DIR_NAME}`
}

/** Cover and background files inside `.pile`. Strokes and other sidecars stay out. */
async function pile_image_files(fm: FileManager, pile_id: string): Promise<FolderChild[]> {
	try {
		const children = await fm.FolderChildren(pile_id)
		return children.filter(child => child.type === 'file' && is_pile_image_file(child.name))
	} catch {
		return []
	}
}

function push_pile_images(tree: PileTree, segments: string[], images: readonly FolderChild[]): void {
	if (images.length === 0) return
	tree.folders.push(segments)
	for (const image of images) {
		tree.files.push({ id: image.id, name: image.name, segments: [...segments, image.name] })
	}
}

/**
 * Walks a cloud workspace from its root. `.pile` keeps only cover and
 * background files, so a desktop or web export can unpack them next to the
 * archive's own `attrs.json`. Listings hide `.pile`, so it is also looked up
 * by path. Strokes and other sidecars stay out.
 */
export async function list_pile_tree(fm: FileManager): Promise<PileTree> {
	const tree: PileTree = { folders: [], files: [] }
	const queue: { id: string; segments: string[] }[] = [{ id: '/', segments: [] }]
	for (let index = 0; index < queue.length; index++) {
		const folder = queue[index]!
		let saw_pile = false
		for (const child of await fm.FolderChildren(folder.id)) {
			if (child.name === PILE_DIR_NAME) {
				if (child.type !== 'folder') continue
				saw_pile = true
				push_pile_images(tree, [...folder.segments, child.name], await pile_image_files(fm, child.id))
				continue
			}
			const segments = [...folder.segments, child.name]
			if (child.type === 'folder') {
				tree.folders.push(segments)
				queue.push({ id: child.id, segments })
			} else {
				tree.files.push({ id: child.id, name: child.name, segments })
			}
		}
		if (!saw_pile && fm.pile_images) {
			const pile_id = pile_folder_id(folder.id)
			push_pile_images(tree, [...folder.segments, PILE_DIR_NAME], await pile_image_files(fm, pile_id))
		}
	}
	return tree
}

// Originals, never a visitor's preview: the backend grants them where the
// author allows forks and downloads, and any refusal stops the whole archive
function read_pile_file(fm: FileManager, file: PileTreeFile): Promise<Blob> {
	return read_entry_blob(fm, file.id, file.name, upload_mime(file.name), { original: true })
}

// progress by files: the overlay reads loaded/total as a fraction
function file_progress(file: PileTreeFile, done: number, total: number): ImportProgress {
	return {
		file_name: file.name,
		file_index: done,
		total_files: total,
		loaded_bytes: done,
		total_bytes: total,
	}
}

/**
 * Cloud → .pile (desktop). Rust writes the archive entry by entry as the
 * files arrive (`pile_zip_*` in src-tauri/src/workspace_pack.rs) — text as
 * text, blobs downloaded as originals — and puts it in place only when it is
 * complete: a failed export leaves an older archive of that name untouched.
 * Nothing is unpacked on disk first, so the window needs no folder of its
 * own to write to.
 */
export async function export_cloud_workspace_to_pile(
	fm: FileManager,
	name: string,
	zip_path: string,
	on_progress?: (progress: ImportProgress) => void,
	on_packing?: () => void,
): Promise<void> {
	const tree = await list_pile_tree(fm)
	const id = await invoke<number>('pile_zip_begin', { zipPath: zip_path, rootName: pile_root_name(name) })
	try {
		for (const segments of tree.folders) {
			await invoke('pile_zip_folder', { id, segments })
		}

		let done = 0
		await run_pool(tree.files, DOWNLOAD_CONCURRENCY, async (file) => {
			const blob = await read_pile_file(fm, file)
			await invoke('pile_zip_file', new Uint8Array(await blob.arrayBuffer()), {
				headers: {
					'x-pile-zip-id': String(id),
					// a header holds ASCII only; names are any Unicode
					'x-pile-zip-path': encodeURIComponent(JSON.stringify(file.segments)),
				},
			})
			done += 1
			on_progress?.(file_progress(file, done, tree.files.length))
		})

		on_packing?.()
		const manifest = await collectPileAttrs(fm, '/')
		await invoke('pile_zip_finish', { id, attrsJson: serializePileAttrsManifest(manifest) })
	} catch (error) {
		await invoke('pile_zip_abort', { id }).catch((abort_error: unknown) => console.error(abort_error))
		throw error
	}
}

/** A folder (the name ends with "/") or a file with its bytes. */
export type PileZipEntry = { name: string } | { name: string; input: Blob | string }

/**
 * The archive the desktop import expects: one root folder, explicit folder
 * entries (empty folders survive), the files, and `.pile/attrs.json` last.
 */
export function pile_zip_entries(
	root: string,
	tree: PileTree,
	blobs: ReadonlyMap<string, Blob>,
	attrs_json: string,
): PileZipEntry[] {
	const entries: PileZipEntry[] = tree.folders.map(segments => ({ name: `${root}/${segments.join('/')}/` }))
	for (const file of tree.files) {
		const blob = blobs.get(file.id)
		if (!blob) throw new Error(t('app_errors.not_downloaded', { name: file.name }))
		entries.push({ name: `${root}/${file.segments.join('/')}`, input: blob })
	}
	entries.push({ name: `${root}/${PILE_DIR_NAME}/${PILE_ATTRS_FILE}`, input: attrs_json })
	return entries
}

/**
 * Cloud → .pile (web). The same archive as the desktop export, built in
 * memory with client-zip — stored, not deflated: media is compressed already —
 * and handed back for the browser to download. Every file is held until the
 * zip is written: fine at today's quotas, a huge workspace is the desktop
 * app's job.
 */
export async function build_cloud_workspace_pile(
	fm: FileManager,
	name: string,
	on_progress?: (progress: ImportProgress) => void,
	on_packing?: () => void,
): Promise<Blob> {
	const tree = await list_pile_tree(fm)
	const blobs = new Map<string, Blob>()
	let done = 0
	await run_pool(tree.files, DOWNLOAD_CONCURRENCY, async (file) => {
		blobs.set(file.id, await read_pile_file(fm, file))
		done += 1
		on_progress?.(file_progress(file, done, tree.files.length))
	})
	on_packing?.()
	const attrs_json = serializePileAttrsManifest(await collectPileAttrs(fm, '/'))
	return new Response(makeZip(pile_zip_entries(pile_root_name(name), tree, blobs, attrs_json))).blob()
}
