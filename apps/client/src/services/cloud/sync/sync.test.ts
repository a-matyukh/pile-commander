import { describe, expect, test, vi } from 'vitest'
import {
	createFakeFileManager,
	PILE_DIR_NAME,
	is_text_mime,
	type ConnectionRow,
	type FakeFileManager,
	type StrokeRow,
	type FileManager,
} from '@pile-commander/file-manager'
import { derived_uuid, hash_value } from './hash'
import { merge_xattrs, SYNC_KEPT_HIDDEN, sync_kept_hidden_value } from './layoutSync'
import { choose_sync_folder, type SyncFolderDeps } from './syncToFolder'
import { read_local_layout, scan_local } from './localScan'
import { download_scratch_dir, is_local_name } from './paths'
import { reconcile, type ReconcileOptions } from './reconcile'
import { create_sync_engine, type SyncStatus } from './syncEngine'
import { is_sync_state_path, new_sync_state, parse_sync_state } from './stateFile'
import {
	MASS_DELETE_MIN,
	conflicted_name,
	run_sync_pass,
	type LocalWriter,
	type SyncPassDeps,
	type SyncPassOptions,
	type SyncProgress,
	type SyncReport,
} from './syncPass'
import { SYNC_STATE_VERSION, type BaseEntry, type CloudEntry, type LocalEntry, type SyncState } from './types'

const OPTIONS: ReconcileOptions = { exclude: new Set(), max_file_bytes: 1_000_000 }

function local_file(relative: string, size = 10, mtime_ms = 1): LocalEntry {
	return { relative, id: `/ws/${relative}`, name: relative.split('/').pop()!, kind: 'file', size, mtime_ms, bad_name: false }
}

function local_folder(relative: string): LocalEntry {
	return { relative, id: `/ws/${relative}`, name: relative.split('/').pop()!, kind: 'folder', size: 0, mtime_ms: 0, bad_name: false }
}

function cloud_entry(path: string, id: string, patch: Partial<CloudEntry> = {}): CloudEntry {
	return {
		id,
		parent_id: null,
		path,
		name: path.split('/').pop()!,
		kind: 'file',
		size: 10,
		modified_at: 't1',
		is_blob: false,
		xattrs: {},
		...patch,
	}
}

function base_file(cloud_id: string, patch: Partial<BaseEntry> = {}): BaseEntry {
	return { kind: 'file', size: 10, mtime_ms: 1, cloud_id, cloud_modified_at: 't1', ...patch }
}

function base_folder(cloud_id: string): BaseEntry {
	return { kind: 'folder', size: 0, mtime_ms: 0, cloud_id, cloud_modified_at: null }
}

const ROOT = cloud_entry('/', 'root', { kind: 'folder', name: '', modified_at: null })

describe('reconcile', () => {
	test('creates what is new here, folders before files', () => {
		const plan = reconcile({}, [local_folder('a'), local_file('a/n.md')], [ROOT], OPTIONS)
		expect(plan.actions).toEqual([
			{ kind: 'create_folder', relative: 'a' },
			{ kind: 'upload', relative: 'a/n.md' },
		])
	})

	test('a local edit goes up, a cloud edit comes down, an edit on both sides keeps the cloud name', () => {
		const base = { 'x.md': base_file('cx'), 'y.md': base_file('cy'), 'z.md': base_file('cz') }
		const local = [local_file('x.md', 11), local_file('y.md'), local_file('z.md', 12)]
		const cloud = [
			ROOT,
			cloud_entry('/x.md', 'cx'),
			cloud_entry('/y.md', 'cy', { modified_at: 't2' }),
			cloud_entry('/z.md', 'cz', { modified_at: 't2' }),
		]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'update', relative: 'x.md', cloud_id: 'cx' },
			{ kind: 'download', relative: 'y.md', cloud_id: 'cy' },
			{ kind: 'local_conflict', relative: 'z.md', cloud_id: 'cz' },
		])
	})

	test('trashes what was deleted here, and brings back what changed in the cloud meanwhile', () => {
		const base = { 'x.md': base_file('cx'), 'y.md': base_file('cy') }
		const cloud = [ROOT, cloud_entry('/x.md', 'cx'), cloud_entry('/y.md', 'cy', { modified_at: 't2' })]
		const plan = reconcile(base, [], cloud, OPTIONS)
		expect(plan.actions).toEqual([
			{ kind: 'download', relative: 'y.md', cloud_id: 'cy' },
			{ kind: 'delete', relative: 'x.md', cloud_id: 'cx' },
		])
		expect(plan.deletes).toBe(1)
	})

	test('a folder deleted here comes back when the cloud added to it', () => {
		const base = { a: base_folder('ca'), 'a/x.md': base_file('cx') }
		const cloud = [
			ROOT,
			cloud_entry('/a', 'ca', { kind: 'folder' }),
			cloud_entry('/a/x.md', 'cx'),
			cloud_entry('/a/theirs.md', 'ct'),
		]
		expect(reconcile(base, [], cloud, OPTIONS).actions).toEqual([
			{ kind: 'download_folder', relative: 'a', cloud_id: 'ca' },
			{ kind: 'download', relative: 'a/theirs.md', cloud_id: 'ct' },
			{ kind: 'delete', relative: 'a/x.md', cloud_id: 'cx' },
		])
	})

	test('a file with the same size and mtime under a new name is a move', () => {
		const base = { 'old.md': base_file('c1', { size: 5, mtime_ms: 7 }) }
		const plan = reconcile(base, [local_file('new.md', 5, 7)], [ROOT, cloud_entry('/old.md', 'c1')], OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'move', from: 'old.md', relative: 'new.md', cloud_id: 'c1' }])
	})

	test('a renamed folder moves with its files', () => {
		const base = { a: base_folder('ca'), 'a/x.md': base_file('cx'), 'a/y.png': base_file('cy', { size: 20 }) }
		const local = [local_folder('b'), local_file('b/x.md'), local_file('b/y.png', 20), local_file('b/new.md', 3)]
		const cloud = [ROOT, cloud_entry('/a', 'ca', { kind: 'folder' }), cloud_entry('/a/x.md', 'cx'), cloud_entry('/a/y.png', 'cy', { size: 20 })]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'move', from: 'a', relative: 'b', cloud_id: 'ca' },
			{ kind: 'upload', relative: 'b/new.md' },
		])
	})

	test('an empty folder renamed in place is a move, not a delete and a new folder', () => {
		const base = { 'New folder 1': base_folder('cf'), Ideas: base_folder('ci') }
		const local = [local_folder('Wau1'), local_folder('Ideas')]
		const cloud = [ROOT, cloud_entry('/New folder 1', 'cf', { kind: 'folder' }), cloud_entry('/Ideas', 'ci', { kind: 'folder' })]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'move', from: 'New folder 1', relative: 'Wau1', cloud_id: 'cf' },
		])
	})

	test('an empty folder is not matched when two new folders could be it', () => {
		const base = { old: base_folder('co') }
		const local = [local_folder('a'), local_folder('b')]
		const cloud = [ROOT, cloud_entry('/old', 'co', { kind: 'folder' })]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'create_folder', relative: 'a' },
			{ kind: 'create_folder', relative: 'b' },
			{ kind: 'delete', relative: 'old', cloud_id: 'co' },
		])
	})

	test('adopts what the cloud already holds; a different file there keeps the cloud name', () => {
		const local = [local_file('same.md', 10), local_file('other.md', 99)]
		const cloud = [ROOT, cloud_entry('/same.md', 'c1'), cloud_entry('/other.md', 'c2')]
		expect(reconcile({}, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'adopt', relative: 'same.md', cloud_id: 'c1' },
			{ kind: 'local_conflict', relative: 'other.md', cloud_id: 'c2' },
		])
	})

	test('an earlier copy untouched since the link is overwritten, not copied', () => {
		const cloud = [ROOT, cloud_entry('/n.md', 'c1', { modified_at: '2026-01-01T00:00:00Z' })]
		const plan = reconcile({}, [local_file('n.md', 99)], cloud, {
			...OPTIONS,
			adopt_before: Date.parse('2026-02-01T00:00:00Z'),
		})
		expect(plan.actions).toEqual([{ kind: 'update', relative: 'n.md', cloud_id: 'c1' }])
	})

	test('leaves out refused names, heavy and excluded files, and their subtrees', () => {
		const bad = { ...local_folder('bad\u0001'), bad_name: true }
		const local = [bad, { ...local_file('bad\u0001/x.md'), bad_name: true }, local_file('big.mov', 2_000_000), local_file('skip.md')]
		const plan = reconcile({ 'skip.md': base_file('cs') }, local, [ROOT, cloud_entry('/skip.md', 'cs')], {
			...OPTIONS,
			exclude: new Set(['skip.md']),
		})
		expect(plan.actions).toEqual([
			{ kind: 'skip', relative: 'bad\u0001', reason: 'bad_name' },
			{ kind: 'skip', relative: 'bad\u0001/x.md', reason: 'bad_name' },
			{ kind: 'skip', relative: 'big.mov', reason: 'too_large' },
			{ kind: 'skip', relative: 'skip.md', reason: 'excluded' },
		])
	})

	test('counts the files a folder delete takes along', () => {
		const base: Record<string, BaseEntry> = { a: base_folder('ca') }
		const cloud = [ROOT, cloud_entry('/a', 'ca', { kind: 'folder' })]
		for (let index = 0; index < 5; index++) {
			base[`a/${index}.md`] = base_file(`c${index}`, { size: index })
			cloud.push(cloud_entry(`/a/${index}.md`, `c${index}`, { size: index }))
		}
		const plan = reconcile(base, [], cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'delete', relative: 'a', cloud_id: 'ca' }])
		expect(plan.deletes).toBe(5)
		expect(plan.local_deletes).toBe(0)
		expect(plan.base_files).toBe(5)
	})
})

describe('reconcile, cloud → here', () => {
	test('a folder renamed in the cloud is renamed here, its files follow without moves of their own', () => {
		const base = { a: base_folder('ca'), 'a/x.md': base_file('cx') }
		const local = [local_folder('a'), local_file('a/x.md')]
		const cloud = [ROOT, cloud_entry('/b', 'ca', { kind: 'folder' }), cloud_entry('/b/x.md', 'cx')]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'local_move', from: 'a', relative: 'b', cloud_id: 'ca' },
		])
	})

	test('a folder deleted in the cloud goes to the trash here whole', () => {
		const base = { f: base_folder('cf'), 'f/x.md': base_file('cx') }
		const plan = reconcile(base, [local_folder('f'), local_file('f/x.md')], [ROOT], OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'local_trash', relative: 'f' }])
		expect(plan.local_deletes).toBe(1)
	})

	test('a folder deleted in the cloud that holds something new here comes back to the cloud', () => {
		const base = { f: base_folder('cf'), 'f/x.md': base_file('cx') }
		const local = [local_folder('f'), local_file('f/x.md'), local_file('f/new.md', 3)]
		expect(reconcile(base, local, [ROOT], OPTIONS).actions).toEqual([
			{ kind: 'create_folder', relative: 'f' },
			{ kind: 'upload', relative: 'f/new.md' },
			{ kind: 'local_trash', relative: 'f/x.md' },
		])
	})

	test('a cloud move onto a path taken here waits', () => {
		const base = { 'a.md': base_file('ca') }
		const local = [local_file('a.md'), local_file('b.md', 3)]
		const cloud = [ROOT, cloud_entry('/b.md', 'ca')]
		// neither moves nor goes up while the cloud path is held by the other file
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'a.md', reason: 'occupied' },
			{ kind: 'skip', relative: 'b.md', reason: 'occupied' },
		])
	})

	test('a folder that holds a hidden name is not trashed whole and comes back empty', () => {
		const base = { project: base_folder('cp'), 'project/a.txt': base_file('ca') }
		const local = [local_folder('project'), local_file('project/a.txt')]
		const plan = reconcile(base, local, [ROOT], {
			...OPTIONS,
			folders_with_hidden: new Set(['project']),
		})
		expect(plan.actions).toEqual([
			{ kind: 'create_folder', relative: 'project' },
			{ kind: 'local_trash', relative: 'project/a.txt' },
		])
		expect(plan.kept_for_hidden).toEqual(['project'])
	})

	test('a hidden cloud child does not block deleting the folder here', () => {
		const base = { docs: base_folder('cd'), 'docs/a.txt': base_file('ca') }
		const cloud = [
			ROOT,
			cloud_entry('/docs', 'cd', { kind: 'folder', name: 'docs' }),
			cloud_entry('/docs/a.txt', 'ca'),
			cloud_entry('/docs/.DS_Store', 'junk', { name: '.DS_Store' }),
		]
		const plan = reconcile(base, [], cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'delete', relative: 'docs', cloud_id: 'cd' }])
	})

	test('renaming a cloud file to a hidden name trashes an unchanged file and uploads an edit', () => {
		const base = { 'notes.txt': base_file('cn') }
		const cloud = [ROOT, cloud_entry('/.notes.txt', 'cn', { name: '.notes.txt' })]
		expect(reconcile(base, [local_file('notes.txt')], cloud, OPTIONS).actions).toEqual([
			{ kind: 'local_trash', relative: 'notes.txt' },
		])
		expect(reconcile(base, [local_file('notes.txt', 11)], cloud, OPTIONS).actions).toEqual([
			{ kind: 'upload', relative: 'notes.txt' },
		])
	})

	test('renaming a file here to a hidden name deletes the cloud copy', () => {
		const base = { 'notes.txt': base_file('cn') }
		const cloud = [ROOT, cloud_entry('/notes.txt', 'cn')]
		const plan = reconcile(base, [], cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'delete', relative: 'notes.txt', cloud_id: 'cn' }])
	})

	test('renaming a cloud folder to a hidden name trashes it here, unless it holds a hidden name', () => {
		const base = { References: base_folder('cr'), 'References/a.txt': base_file('ca') }
		const local = [local_folder('References'), local_file('References/a.txt')]
		const cloud = [
			ROOT,
			cloud_entry('/.References', 'cr', { kind: 'folder', name: '.References' }),
			cloud_entry('/.References/a.txt', 'ca', { name: 'a.txt' }),
		]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'local_trash', relative: 'References' },
		])
		const kept = reconcile(base, local, cloud, {
			...OPTIONS,
			folders_with_hidden: new Set(['References']),
		})
		expect(kept.actions).toEqual([
			{ kind: 'create_folder', relative: 'References' },
			{ kind: 'local_trash', relative: 'References/a.txt' },
		])
		expect(kept.kept_for_hidden).toEqual(['References'])
	})

	test('a hidden name is not a local name', () => {
		expect(is_local_name('.env')).toBe(false)
		expect(is_local_name('.git')).toBe(false)
		expect(is_local_name('note.txt')).toBe(true)
	})

	test('a cloud name this device cannot write stays in the cloud', () => {
		const cloud = [ROOT, cloud_entry('/back\\slash.md', 'c1'), cloud_entry('/fine.md', 'c2')]
		expect(reconcile({}, [], cloud, OPTIONS).actions).toEqual([
			{ kind: 'download', relative: 'fine.md', cloud_id: 'c2' },
		])
	})
})

describe('one name per computer', () => {
	// й as one character (NFC) and as и + a combining breve (NFD)
	const NFC = '\u0439.md'
	const NFD = '\u0438\u0306.md'

	test('a cloud file that differs only in letter case does not land on the file here', () => {
		// a colleague adds budget.xlsx next to Budget.xlsx on the web
		const base = { 'Budget.xlsx': base_file('c1') }
		const cloud = [ROOT, cloud_entry('/Budget.xlsx', 'c1'), cloud_entry('/budget.xlsx', 'c2')]
		const plan = reconcile(base, [local_file('Budget.xlsx')], cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'skip', relative: 'budget.xlsx', reason: 'same_name' }])
		expect(plan.deletes).toBe(0)
	})

	test('whichever of the two the listing puts first, the synced one keeps the name', () => {
		const base = { 'budget.xlsx': base_file('c2') }
		const cloud = [ROOT, cloud_entry('/Budget.xlsx', 'c1'), cloud_entry('/budget.xlsx', 'c2')]
		const plan = reconcile(base, [local_file('budget.xlsx')], cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'skip', relative: 'Budget.xlsx', reason: 'same_name' }])
	})

	test('an edit of the synced file still goes both ways beside its twin', () => {
		const base = { 'Budget.xlsx': base_file('c1') }
		const cloud = [ROOT, cloud_entry('/Budget.xlsx', 'c1', { modified_at: 't2' }), cloud_entry('/budget.xlsx', 'c2')]
		expect(reconcile(base, [local_file('Budget.xlsx')], cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'budget.xlsx', reason: 'same_name' },
			{ kind: 'download', relative: 'Budget.xlsx', cloud_id: 'c1' },
		])
		expect(reconcile(base, [local_file('Budget.xlsx', 11)], [ROOT, cloud_entry('/Budget.xlsx', 'c1'), cloud_entry('/budget.xlsx', 'c2')], OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'budget.xlsx', reason: 'same_name' },
			{ kind: 'update', relative: 'Budget.xlsx', cloud_id: 'c1' },
		])
	})

	test('two new cloud files with one name here: one comes down, the other stays in the cloud', () => {
		const cloud = [ROOT, cloud_entry('/report.md', 'c2'), cloud_entry('/Report.md', 'c1')]
		expect(reconcile({}, [], cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'report.md', reason: 'same_name' },
			{ kind: 'download', relative: 'Report.md', cloud_id: 'c1' },
		])
	})

	test('the two Unicode forms of a name are one name', () => {
		const base = { [NFC]: base_file('c1') }
		const cloud = [ROOT, cloud_entry(`/${NFC}`, 'c1'), cloud_entry(`/${NFD}`, 'c2')]
		expect(reconcile(base, [local_file(NFC)], cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: NFD, reason: 'same_name' },
		])
	})

	test('a new file here and a new cloud file that differ only in case: neither side is changed', () => {
		const cloud = [ROOT, cloud_entry('/Report.md', 'c1')]
		expect(reconcile({}, [local_file('report.md')], cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'Report.md', reason: 'same_name' },
			{ kind: 'skip', relative: 'report.md', reason: 'same_name' },
		])
	})

	test('everything under a cloud folder that clashes stays in the cloud with it', () => {
		const base = { Photos: base_folder('cf'), 'Photos/a.jpg': base_file('ca') }
		const local = [local_folder('Photos'), local_file('Photos/a.jpg')]
		const cloud = [
			ROOT,
			cloud_entry('/Photos', 'cf', { kind: 'folder' }),
			cloud_entry('/Photos/a.jpg', 'ca'),
			cloud_entry('/photos', 'cg', { kind: 'folder' }),
			cloud_entry('/photos/b.jpg', 'cb'),
		]
		expect(reconcile(base, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'photos', reason: 'same_name' },
		])
	})

	test('a new folder here beside a cloud folder of the same name in another case is left out whole', () => {
		const local = [local_folder('Photos'), local_file('Photos/a.jpg')]
		const cloud = [ROOT, cloud_entry('/photos', 'cg', { kind: 'folder' }), cloud_entry('/photos/b.jpg', 'cb')]
		expect(reconcile({}, local, cloud, OPTIONS).actions).toEqual([
			{ kind: 'skip', relative: 'photos', reason: 'same_name' },
			{ kind: 'skip', relative: 'Photos', reason: 'same_name' },
			{ kind: 'skip', relative: 'Photos/a.jpg', reason: 'parent_skipped' },
		])
	})

	test('a file renamed here only in letter case is a rename in the cloud', () => {
		const base = { 'report.md': base_file('c1', { size: 5, mtime_ms: 7 }) }
		const plan = reconcile(base, [local_file('Report.md', 5, 7)], [ROOT, cloud_entry('/report.md', 'c1')], OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'move', from: 'report.md', relative: 'Report.md', cloud_id: 'c1' }])
	})

	test('renamed in case and edited here: the new name goes up and the old row goes to the cloud trash', () => {
		const base = { 'report.md': base_file('c1') }
		const plan = reconcile(base, [local_file('Report.md', 22, 9)], [ROOT, cloud_entry('/report.md', 'c1')], OPTIONS)
		expect(plan.actions).toEqual([
			{ kind: 'upload', relative: 'Report.md' },
			{ kind: 'delete', relative: 'report.md', cloud_id: 'c1' },
		])
	})

	test('renamed in case here while the cloud edited the old name: the cloud version does not overwrite the file here', () => {
		const base = { 'report.md': base_file('c1') }
		const cloud = [ROOT, cloud_entry('/report.md', 'c1', { modified_at: 't2' })]
		const plan = reconcile(base, [local_file('Report.md', 22, 9)], cloud, OPTIONS)
		expect(plan.actions).toEqual([
			{ kind: 'skip', relative: 'report.md', reason: 'same_name' },
			{ kind: 'skip', relative: 'Report.md', reason: 'same_name' },
		])
		expect(plan.deletes).toBe(0)
	})

	test('a file renamed in the cloud only in letter case is renamed here', () => {
		const base = { 'report.md': base_file('c1') }
		const plan = reconcile(base, [local_file('report.md')], [ROOT, cloud_entry('/Report.md', 'c1')], OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'local_move', from: 'report.md', relative: 'Report.md', cloud_id: 'c1' }])
	})

	test('a cloud move onto a name another file here answers to waits', () => {
		const base = { 'draft.md': base_file('c1'), 'Final.md': base_file('c2') }
		const local = [local_file('draft.md'), local_file('Final.md')]
		// c1 was renamed to final.md in the cloud while Final.md still exists
		const cloud = [ROOT, cloud_entry('/final.md', 'c1'), cloud_entry('/Final.md', 'c2')]
		const plan = reconcile(base, local, cloud, OPTIONS)
		expect(plan.actions).toEqual([{ kind: 'skip', relative: 'final.md', reason: 'same_name' }])
	})

	test('a file under a folder that clashes is not written into the folder here', () => {
		// the cloud folder `docs` was synced; here it is now `Docs` with other
		// content (not a recognizable move), and the cloud added a file to it
		const base = { docs: base_folder('cf'), 'docs/a.md': base_file('ca') }
		const local = [local_folder('Docs'), local_file('Docs/mine.md', 3, 5)]
		const cloud = [ROOT, cloud_entry('/docs', 'cf', { kind: 'folder' }), cloud_entry('/docs/a.md', 'ca'), cloud_entry('/docs/theirs.md', 'ct')]
		const plan = reconcile(base, local, cloud, OPTIONS)
		const written = plan.actions.filter(action => action.kind === 'download' || action.kind === 'download_folder' || action.kind === 'upload' || action.kind === 'create_folder' || action.kind === 'delete')
		expect(written).toEqual([])
		expect(plan.actions).toContainEqual({ kind: 'skip', relative: 'docs', reason: 'same_name' })
		expect(plan.actions).toContainEqual({ kind: 'skip', relative: 'Docs', reason: 'same_name' })
	})

	test('names that differ by more than case sync as before', () => {
		const cloud = [ROOT, cloud_entry('/report.md', 'c1'), cloud_entry('/report 2.md', 'c2')]
		expect(reconcile({}, [local_file('Report (draft).md')], cloud, OPTIONS).actions).toEqual([
			{ kind: 'upload', relative: 'Report (draft).md' },
			{ kind: 'download', relative: 'report 2.md', cloud_id: 'c2' },
			{ kind: 'download', relative: 'report.md', cloud_id: 'c1' },
		])
	})
})

describe('scan_local', () => {
	test('skips hidden names and marks the folders that hold them', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/project')
		local.seed_file('/ws/project/a.txt', 'a')
		local.seed_folder('/ws/project/.git')
		local.seed_file('/ws/project/.git/HEAD', 'ref')
		local.seed_file('/ws/.env', 'SECRET=1')

		const scanned = await scan_local(local.fm, '/ws', stat)

		expect(scanned.entries.map(entry => entry.relative).sort()).toEqual(['project', 'project/a.txt'])
		expect([...scanned.folders_with_hidden].sort()).toEqual(['', 'project'])

		local.set_xattr('/ws/.env', 'position', '{"x":1}')
		local.seed_connections('/ws', [{
			id: 'to-env',
			from: '/ws/project/a.txt',
			to: '/ws/.env',
			is_animated: false,
		}])
		const layout = await read_local_layout(local.fm, '/ws', [''])
		expect(layout.xattrs.has('.env')).toBe(false)
		expect(layout.folders.get('')?.connections).toEqual([])
	})

	test('a symbolic link stays on this computer, and protects its folder like a hidden name', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/project')
		local.seed_file('/ws/project/a.txt', 'a')
		// a link to a file elsewhere on the disk, and one to a folder: both are listed as files
		local.seed_file('/ws/project/key', 'what the link points at')
		local.seed_file('/ws/shortcut', 'elsewhere')
		const links = new Set(['/ws/project/key', '/ws/shortcut'])
		const fm: FileManager = {
			...local.fm,
			async FolderChildren(id) {
				return (await local.fm.FolderChildren(id)).map(child => links.has(child.id) ? { ...child, is_link: true as const } : child)
			},
		}

		const scanned = await scan_local(fm, '/ws', stat)

		expect(scanned.entries.map(entry => entry.relative).sort()).toEqual(['project', 'project/a.txt'])
		expect([...scanned.folders_with_hidden].sort()).toEqual(['', 'project'])
	})

	test('OS junk does not protect a folder deleted in the cloud', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/docs')
		local.seed_file('/ws/docs/a.txt', 'a')
		local.seed_file('/ws/docs/.DS_Store', 'junk')
		local.seed_file('/ws/docs/.localized', '')
		local.seed_file('/ws/docs/._a.txt', 'appledouble')

		const scanned = await scan_local(local.fm, '/ws', stat)

		expect(scanned.entries.map(entry => entry.relative).sort()).toEqual(['docs', 'docs/a.txt'])
		expect(scanned.folders_with_hidden.has('docs')).toBe(false)

		const plan = reconcile(
			{ docs: base_folder('cd'), 'docs/a.txt': base_file('ca') },
			[local_folder('docs'), local_file('docs/a.txt')],
			[ROOT],
			{ ...OPTIONS, folders_with_hidden: scanned.folders_with_hidden },
		)
		expect(plan.actions).toEqual([{ kind: 'local_trash', relative: 'docs' }])
		expect(plan.kept_for_hidden).toEqual([])
	})
})

describe('conflicted_name', () => {
	test('stamps the name and stays unique', () => {
		const date = new Date(2026, 9, 8, 14, 30)
		expect(conflicted_name('note.md', date, new Set())).toBe('note (conflicted copy 2026-10-08 1430).md')
		expect(conflicted_name('note.md', date, new Set(['note (conflicted copy 2026-10-08 1430).md'])))
			.toBe('note (conflicted copy 2026-10-08 1430 2).md')
		expect(conflicted_name('Makefile', date, new Set())).toBe('Makefile (conflicted copy 2026-10-08 1430)')
	})
})

// ---- a pass against fakes --------------------------------------------------

function bytes(size: number): Blob {
	return new Blob([new Uint8Array(size).fill(7)])
}

/** A cloud workspace over the fake: stable ids that follow moves, content mtimes. */
function make_cloud() {
	const fake = createFakeFileManager()
	fake.seed_folder('/')
	const ids = new Map<string, string>([['/', 'root']])
	const mtimes = new Map<string, string>()
	let counter = 0
	const touch = (path: string) => mtimes.set(path, `t${++counter}`)
	const rekey = (from: string, to: string) => {
		for (const map of [ids, mtimes] as Map<string, string>[]) {
			for (const [path, value] of [...map]) {
				if (path !== from && !path.startsWith(`${from}/`)) continue
				map.delete(path)
				map.set(to + path.slice(from.length), value)
			}
		}
	}
	const fm: FileManager = {
		...fake.fm,
		async create_folder(folder, name, options) {
			const child = await fake.fm.create_folder(folder, name, options)
			ids.set(child.id, `c${++counter}`)
			return child
		},
		// text goes to the text column, as in the real cloud
		async upload_file(folder, name, data, mime, progress) {
			const child = mime && is_text_mime(mime)
				? await fake.fm.create_text_file(folder, name, { content: await data.text() })
				: await fake.fm.upload_file(folder, name, data, mime, progress)
			ids.set(child.id, `c${++counter}`)
			touch(child.id)
			return child
		},
		async save_text_file(id, content) {
			await fake.fm.save_text_file(id, content)
			touch(id)
		},
		async rename(id, name) {
			const patch = await fake.fm.rename(id, name)
			rekey(id, patch.id)
			return patch
		},
		async move(id, target, name) {
			const patch = await fake.fm.move(id, target, name)
			rekey(id, patch.id)
			return patch
		},
	}
	const list_cloud = vi.fn(async (): Promise<CloudEntry[]> => Promise.all(
		fake.list_entries().map(async snapshot => ({
			id: ids.get(snapshot.path) ?? `seed:${snapshot.path}`,
			parent_id: null,
			path: snapshot.path,
			name: snapshot.path === '/' ? '' : snapshot.path.slice(snapshot.path.lastIndexOf('/') + 1),
			kind: snapshot.type,
			size: await fake.fm.entry_size(snapshot.path),
			modified_at: snapshot.type === 'file' ? mtimes.get(snapshot.path) ?? 't0' : null,
			is_blob: snapshot.has_blob,
			xattrs: snapshot.xattrs,
		})),
	))
	const id_of = (path: string) => ids.get(path) ?? `seed:${path}`
	const list_cloud_layout = async () => {
		const strokes: StrokeRow[] = []
		const connections: ConnectionRow[] = []
		for (const folder of fake.list_entries().filter(entry => entry.type === 'folder')) {
			const entry_id = id_of(folder.path)
			for (const stroke of await fake.fm.strokes.list_strokes(folder.path)) {
				strokes.push({ ...stroke, entry_id, workspace_id: 'ws-1', updated_by_client: null })
			}
			for (const edge of await fake.fm.connections.list_connections(folder.path)) {
				const { id, from, to, ...props } = edge
				connections.push({
					record_id: id,
					id,
					entry_id,
					workspace_id: 'ws-1',
					from_entry: id_of(from),
					to_entry: id_of(to),
					props,
					updated_by_client: null,
				})
			}
		}
		return { strokes, connections }
	}
	/** An edit made in the cloud by someone else. */
	const edit = async (path: string, content: string) => {
		await fake.fm.save_text_file(path, content)
		touch(path)
	}
	return { fake, fm, list_cloud, list_cloud_layout, ids, edit }
}

function make_local() {
	const local = createFakeFileManager()
	local.seed_folder('/ws')
	const mtimes = new Map<string, number>()
	const stat = async (id: string) => ({ size: await local.fm.entry_size(id), mtime_ms: mtimes.get(id) ?? 1 })
	return { local, mtimes, stat }
}

function new_state(): SyncState {
	return {
		version: SYNC_STATE_VERSION,
		workspace_id: 'ws-1',
		user_id: 'user-1',
		device_id: 'device-1',
		root_path: '/ws',
		exclude: [],
		entries: {},
		layout: {},
	}
}

/** Downloads land through the fake's upload (a new entry, xattrs dropped — like a rename over the file). */
function make_writer(local: FakeFileManager) {
	const trashed: string[] = []
	const writer: LocalWriter = {
		async write_file(folder, name, data) {
			// The real writer parks the temporary file in `.pile`. When the
			// target is already inside `.pile`, that must not grow `.pile/.pile`.
			const scratch = download_scratch_dir(folder)
			if (scratch !== folder && folder.split(/[/\\]/).pop() === PILE_DIR_NAME) {
				await local.fm.create_folder(folder, PILE_DIR_NAME)
			}
			await local.fm.upload_file(folder, name, data)
		},
		async trash(path) {
			trashed.push(path)
			await local.fm.remove(path)
		},
	}
	return { writer, trashed }
}

function make_deps(local: FakeFileManager, stat: SyncPassDeps['stat'], cloud: ReturnType<typeof make_cloud>) {
	const purge = vi.fn(async () => {})
	const { writer, trashed } = make_writer(local)
	const saved_progress: SyncState[] = []
	const deps: SyncPassDeps = {
		local_fm: local.fm,
		root: '/ws',
		stat,
		writer,
		save_progress: async (state) => {
			saved_progress.push(state)
		},
		cloud_fm: cloud.fm,
		list_cloud: cloud.list_cloud,
		list_cloud_layout: cloud.list_cloud_layout,
		purge,
		now: () => new Date(2026, 9, 8, 14, 30),
	}
	return { deps, purge, trashed, saved_progress }
}

async function pass(deps: SyncPassDeps, state: SyncState, options: Omit<SyncPassOptions, 'max_file_bytes'> = {}) {
	const result = await run_sync_pass(deps, state, { max_file_bytes: 1_000_000, ...options })
	if (result.kind !== 'done') throw new Error(`pass ended with ${result.kind}`)
	return result
}

/** A pass that reads the cloud, as on a cloud event or the interval. */
function cloud_pass(deps: SyncPassDeps, state: SyncState, options: Omit<SyncPassOptions, 'max_file_bytes'> = {}) {
	return pass(deps, state, { check_cloud: true, ...options })
}

/** Text of a file here, whether the fake holds it as text or as bytes. */
async function local_text(local: FakeFileManager, path: string): Promise<string> {
	return (await local.get_blob(path)?.text()) ?? local.fm.read_text_file(path)
}

/** The pass found nothing to do on either side. */
function expect_quiet(report: SyncReport) {
	expect(report).toMatchObject({ uploaded: 0, updated: 0, downloaded: 0, moved: 0, deleted: 0, trashed: 0, conflicts: [], kept_for_hidden: [], errors: [] })
}

describe('a folder deleted in the cloud that still holds hidden files', () => {
	const marked_at = sync_kept_hidden_value(new Date(2026, 9, 8, 14, 30))

	test('a folder with .git comes back empty, marked, and is named in the report', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/project')
		local.seed_file('/ws/project/a.txt', 'a')
		local.seed_folder('/ws/project/.git')
		local.seed_file('/ws/project/.git/HEAD', 'ref')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)

		const first = await pass(deps, new_state())
		expect(first.report.kept_for_hidden).toEqual([])
		expect(cloud.fake.get_xattr('/project', SYNC_KEPT_HIDDEN)).toBeNull()

		await cloud.fm.remove('/project')
		const second = await cloud_pass(deps, first.state)

		expect(second.report.kept_for_hidden).toEqual(['project'])
		expect(cloud.fake.get_xattr('/project', SYNC_KEPT_HIDDEN)).toBe(marked_at)
		expect(cloud.fake.has('/project/a.txt')).toBe(false)
		expect(local.has('/ws/project/.git/HEAD')).toBe(true)
		expect(local.has('/ws/project/a.txt')).toBe(false)
		expect(local.get_xattr('/ws/project', SYNC_KEPT_HIDDEN)).toBeNull()
	})

	test('a folder with only .DS_Store is trashed and not marked', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/docs')
		local.seed_file('/ws/docs/a.txt', 'a')
		local.seed_file('/ws/docs/.DS_Store', 'junk')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)

		const first = await pass(deps, new_state())
		await cloud.fm.remove('/docs')
		const second = await cloud_pass(deps, first.state)

		expect(second.report.kept_for_hidden).toEqual([])
		expect(cloud.fake.has('/docs')).toBe(false)
		expect(local.has('/ws/docs')).toBe(false)
	})

	test('the mark on a cloud folder does not land in the local layout, and a local copy is not uploaded', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/board')
		local.seed_file('/ws/board/a.md', 'a')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		cloud.fake.set_xattr('/board', SYNC_KEPT_HIDDEN, '{"at":"from-cloud"}')
		const downloaded = await cloud_pass(deps, first.state)
		expect(local.get_xattr('/ws/board', SYNC_KEPT_HIDDEN)).toBeNull()
		expect(cloud.fake.get_xattr('/board', SYNC_KEPT_HIDDEN)).toBe('{"at":"from-cloud"}')
		expect(downloaded.state.entries.board?.xattrs?.[SYNC_KEPT_HIDDEN]).toBeUndefined()

		local.set_xattr('/ws/board', SYNC_KEPT_HIDDEN, '{"at":"from-mac"}')
		const uploaded = await pass(deps, downloaded.state)
		expect(cloud.fake.get_xattr('/board', SYNC_KEPT_HIDDEN)).toBe('{"at":"from-cloud"}')
		expect(local.get_xattr('/ws/board', SYNC_KEPT_HIDDEN)).toBeNull()
		expect(uploaded.state.entries.board?.xattrs?.[SYNC_KEPT_HIDDEN]).toBeUndefined()
	})
})

describe('run_sync_pass', () => {
	test('pushes a folder, then stays quiet until something changes here', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/board')
		local.seed_file('/ws/board/note.md', '# hello')
		await local.fm.upload_file('/ws/board', 'photo.png', bytes(64), 'image/png')
		local.set_xattr('/ws/board/note.md', 'position', '{"x":1,"y":2}')
		local.set_xattr('/ws', 'view', 'board')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)

		const first = await pass(deps, new_state())

		expect(first.report.uploaded).toBe(2)
		expect(cloud.fake.has('/board/note.md')).toBe(true)
		expect(cloud.fake.get_blob('/board/photo.png')?.size).toBe(64)
		expect(cloud.fake.get_xattr('/board/note.md', 'position')).toBe('{"x":1,"y":2}')
		expect(cloud.fake.get_xattr('/', 'view')).toBe('board')
		expect(Object.keys(first.state.entries).sort()).toEqual(['board', 'board/note.md', 'board/photo.png'])

		cloud.list_cloud.mockClear()
		const second = await run_sync_pass(deps, first.state, { max_file_bytes: 1_000_000 })
		expect(second.kind).toBe('unchanged')
		expect(cloud.list_cloud).not.toHaveBeenCalled()
	})

	test('updates the same cloud file instead of making another copy', async () => {
		const { local, stat, mtimes } = make_local()
		local.seed_file('/ws/note.md', 'one')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const id = cloud.ids.get('/note.md')

		await local.fm.save_text_file('/ws/note.md', 'one, two')
		mtimes.set('/ws/note.md', 2)
		const second = await pass(deps, first.state)

		expect(second.report.updated).toBe(1)
		expect(await cloud.fm.read_text_file('/note.md')).toBe('one, two')
		expect(cloud.ids.get('/note.md')).toBe(id)
		expect(cloud.fake.list_entries().map(entry => entry.path).sort()).toEqual(['/', '/note.md'])
	})

	test('replaces a changed binary file and purges the old row', async () => {
		const { local, stat, mtimes } = make_local()
		await local.fm.upload_file('/ws', 'photo.png', bytes(10), 'image/png')
		local.set_xattr('/ws/photo.png', 'position', '{"x":5,"y":5}')
		const cloud = make_cloud()
		const { deps, purge } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const old_id = first.state.entries['photo.png']!.cloud_id

		await local.fm.upload_file('/ws', 'photo.png', bytes(30), 'image/png')
		// a write on disk keeps the xattrs; the fake starts the entry over
		local.set_xattr('/ws/photo.png', 'position', '{"x":5,"y":5}')
		mtimes.set('/ws/photo.png', 2)
		const second = await pass(deps, first.state)

		expect(purge).toHaveBeenCalledWith(old_id)
		expect(cloud.fake.get_blob('/photo.png')?.size).toBe(30)
		expect(cloud.fake.get_xattr('/photo.png', 'position')).toBe('{"x":5,"y":5}')
		expect(second.state.entries['photo.png']!.cloud_id).not.toBe(old_id)
	})

	test('replaces a binary file in place when the backend can', async () => {
		const { local, stat, mtimes } = make_local()
		await local.fm.upload_file('/ws', 'photo.png', bytes(10), 'image/png')
		local.set_xattr('/ws/photo.png', 'position', '{"x":5,"y":5}')
		local.seed_connections('/ws', [{
			id: '/ws/photo.png:default-/ws/photo.png:default',
			from: '/ws/photo.png',
			to: '/ws/photo.png',
			is_animated: false,
		}])
		const cloud = make_cloud()
		const { deps, purge } = make_deps(local, stat, cloud)
		deps.replace_blob = async (cloud_path, blob, mime) => {
			const saved = cloud.fake.list_entries().find(entry => entry.path === cloud_path)?.xattrs ?? {}
			const slash = cloud_path.lastIndexOf('/')
			await cloud.fake.fm.upload_file(cloud_path.slice(0, slash) || '/', cloud_path.slice(slash + 1), blob, mime)
			for (const [name, value] of Object.entries(saved)) cloud.fake.set_xattr(cloud_path, name, value)
			return 'replaced'
		}
		const set_xattrs = vi.spyOn(cloud.fm, 'set_xattrs')
		const upsert = vi.spyOn(cloud.fm.connections, 'upsert_connections')
		const first = await pass(deps, new_state())
		const cloud_id = first.state.entries['photo.png']!.cloud_id
		expect(upsert).toHaveBeenCalled()

		await local.fm.upload_file('/ws', 'photo.png', bytes(30), 'image/png')
		local.set_xattr('/ws/photo.png', 'position', '{"x":5,"y":5}')
		mtimes.set('/ws/photo.png', 2)
		set_xattrs.mockClear()
		upsert.mockClear()
		purge.mockClear()
		const upload = vi.spyOn(cloud.fm, 'upload_file')
		const second = await pass(deps, first.state)

		expect(second.report.updated).toBe(1)
		expect(second.state.entries['photo.png']!.cloud_id).toBe(cloud_id)
		expect(cloud.fake.get_blob('/photo.png')?.size).toBe(30)
		expect(purge).not.toHaveBeenCalled()
		expect(upload).not.toHaveBeenCalled()
		expect(set_xattrs).not.toHaveBeenCalled()
		expect(upsert).not.toHaveBeenCalled()
	})

	test('an unsupported replace uploads the file once through the old path', async () => {
		const { local, stat, mtimes } = make_local()
		await local.fm.upload_file('/ws', 'photo.png', bytes(10), 'image/png')
		const cloud = make_cloud()
		const { deps, purge } = make_deps(local, stat, cloud)
		deps.replace_blob = async () => 'unsupported'
		const first = await pass(deps, new_state())
		const old_id = first.state.entries['photo.png']!.cloud_id

		await local.fm.upload_file('/ws', 'photo.png', bytes(30), 'image/png')
		mtimes.set('/ws/photo.png', 2)
		const upload = vi.spyOn(cloud.fm, 'upload_file')
		const second = await pass(deps, first.state)

		expect(upload).toHaveBeenCalledTimes(1)
		expect(purge).toHaveBeenCalledWith(old_id)
		expect(second.state.entries['photo.png']!.cloud_id).not.toBe(old_id)
		expect(cloud.fake.get_blob('/photo.png')?.size).toBe(30)
	})

	test('follows a rename here with a rename in the cloud', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/a')
		local.seed_file('/ws/a/x.md', 'x')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const folder_id = cloud.ids.get('/a')

		await local.fm.rename('/ws/a', 'b')
		const second = await pass(deps, first.state)

		expect(second.report.moved).toBe(1)
		expect(cloud.ids.get('/b')).toBe(folder_id)
		expect(cloud.fake.has('/b/x.md')).toBe(true)
		expect(cloud.fake.has('/a')).toBe(false)
		expect(Object.keys(second.state.entries).sort()).toEqual(['b', 'b/x.md'])
	})

	test('renaming an empty folder renames it in the cloud too', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/New folder 1')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const id = cloud.ids.get('/New folder 1')
		const remove = vi.spyOn(cloud.fm, 'remove')

		await local.fm.rename('/ws/New folder 1', 'Wau1')
		const second = await pass(deps, first.state)

		expect(second.report.moved).toBe(1)
		expect(remove).not.toHaveBeenCalled()
		expect(cloud.ids.get('/Wau1')).toBe(id)
		expect(cloud.fake.has('/New folder 1')).toBe(false)
	})

	test('a file edited on both sides keeps the cloud version under its name on both sides', async () => {
		const { local, stat, mtimes } = make_local()
		local.seed_file('/ws/note.md', 'base')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const id = cloud.ids.get('/note.md')

		await cloud.edit('/note.md', 'theirs')
		await local.fm.save_text_file('/ws/note.md', 'mine')
		mtimes.set('/ws/note.md', 2)
		const second = await pass(deps, first.state)

		const copy = 'note (conflicted copy 2026-10-08 1430).md'
		expect(second.report.conflicts).toEqual(['note.md'])
		expect(await cloud.fm.read_text_file('/note.md')).toBe('theirs')
		expect(cloud.ids.get('/note.md')).toBe(id)
		expect(await cloud.fm.read_text_file(`/${copy}`)).toBe('mine')
		expect(await local_text(local, '/ws/note.md')).toBe('theirs')
		expect(await local_text(local, `/ws/${copy}`)).toBe('mine')
		expect(second.state.entries['note.md']!.cloud_id).toBe(id)

		// both sides now hold the same two files: nothing more to do
		expect_quiet((await cloud_pass(deps, second.state)).report)

		// the name follows the cloud version from now on
		await local.fm.save_text_file('/ws/note.md', 'theirs, edited here')
		mtimes.set('/ws/note.md', 3)
		const third = await pass(deps, second.state)
		expect(third.report.conflicts).toEqual([])
		expect(await cloud.fm.read_text_file('/note.md')).toBe('theirs, edited here')
	})

	test('trashes deleted files, and asks before trashing most of the copy', async () => {
		const { local, stat } = make_local()
		for (let index = 0; index <= MASS_DELETE_MIN; index++) local.seed_file(`/ws/${index}.md`, 'x'.repeat(index + 1))
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		await local.fm.remove('/ws/0.md')
		const second = await pass(deps, first.state)
		expect(second.report.deleted).toBe(1)
		expect(cloud.fake.has('/0.md')).toBe(false)

		for (let index = 1; index <= MASS_DELETE_MIN; index++) await local.fm.remove(`/ws/${index}.md`)
		const paused = await run_sync_pass(deps, second.state, { max_file_bytes: 1_000_000 })
		expect(paused).toEqual({ kind: 'mass_delete', side: 'cloud', deletes: MASS_DELETE_MIN, base_files: MASS_DELETE_MIN, local_folders: [] })
		expect(cloud.fake.has('/1.md')).toBe(true)

		const confirmed = await pass(deps, second.state, { allow_cloud_deletes: true })
		expect(confirmed.report.deleted).toBe(MASS_DELETE_MIN)
		expect(cloud.fake.list_entries().map(entry => entry.path)).toEqual(['/'])
	})

	test('pushes ink under derived ids and edges onto cloud paths', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/board')
		local.seed_file('/ws/board/a.md', 'a')
		local.seed_file('/ws/board/b.md', 'b')
		local.seed_strokes('/ws/board', [{
			id: 'ink-1',
			z: 1,
			position: { x: 0, y: 0 },
			points: [{ x: 0, y: 0 }],
			color: '#000',
			stroke_width: 2,
			width: 4,
			height: 4,
		}])
		local.seed_connections('/ws/board', [{
			id: '/ws/board/a.md:default-/ws/board/b.md:default',
			from: '/ws/board/a.md',
			to: '/ws/board/b.md',
			is_animated: false,
		}])
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)

		const first = await pass(deps, new_state())

		const strokes = await cloud.fm.strokes.list_strokes('/board')
		expect(strokes.map(stroke => stroke.id)).toEqual([await derived_uuid('ws-1', 'ink-1')])
		const edges = await cloud.fm.connections.list_connections('/board')
		expect(edges.map(edge => [edge.id, edge.from, edge.to])).toEqual([
			['/board/a.md:default-/board/b.md:default', '/board/a.md', '/board/b.md'],
		])

		// the ink is erased here: it goes in the cloud too
		local.seed_strokes('/ws/board', [])
		await pass(deps, first.state)
		expect(await cloud.fm.strokes.list_strokes('/board')).toEqual([])
	})

	test('a resumed first pass adopts what already went up', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/note.md', 'same')
		const cloud = make_cloud()
		await cloud.fm.upload_file('/', 'note.md', new Blob(['same']), 'text/markdown')
		const upload = vi.spyOn(cloud.fm, 'upload_file')
		const { deps } = make_deps(local, stat, cloud)

		const result = await pass(deps, new_state())

		expect(upload).not.toHaveBeenCalled()
		expect(result.state.entries['note.md']?.cloud_id).toBe(cloud.ids.get('/note.md'))
	})
})

describe('adopting a file of the same size', () => {
	test('a text with other words is not taken for the same: both versions are kept', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/todo.md', '- [x] ship')
		const cloud = make_cloud()
		await cloud.fm.upload_file('/', 'todo.md', new Blob(['- [ ] ship']), 'text/markdown')
		const { deps } = make_deps(local, stat, cloud)

		const result = await pass(deps, new_state())

		expect(result.report.conflicts).toEqual(['todo.md'])
		// the cloud keeps the name; this side's version goes up beside it
		expect(await local.fm.read_text_file('/ws/todo.md')).toBe('- [ ] ship')
		const texts = await Promise.all(
			cloud.fake.list_entries().filter(entry => entry.type === 'file').map(entry => cloud.fm.read_text_file(entry.path)),
		)
		expect(texts.sort()).toEqual(['- [ ] ship', '- [x] ship'])
	})

	test('this side wins when the cloud copy has not changed since the link was made', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/todo.md', '- [x] ship')
		const cloud = make_cloud()
		await cloud.fm.upload_file('/', 'todo.md', new Blob(['- [ ] ship']), 'text/markdown')
		const { deps } = make_deps(local, stat, cloud)
		const dated: SyncPassDeps = {
			...deps,
			list_cloud: async () => (await cloud.list_cloud()).map(row => ({ ...row, modified_at: row.modified_at && '2026-01-01T00:00:00Z' })),
		}

		const result = await pass(dated, { ...new_state(), adopt_before: Date.parse('2026-02-01T00:00:00Z') })

		expect(result.report.conflicts).toEqual([])
		expect(result.report.updated).toBe(1)
		expect(await cloud.fm.read_text_file('/todo.md')).toBe('- [x] ship')
		expect(await local.fm.read_text_file('/ws/todo.md')).toBe('- [x] ship')
		expect(cloud.fake.list_entries().filter(entry => entry.type === 'file')).toHaveLength(1)
	})

	test('the same text is adopted with one read, and a picture with none', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/note.md', 'same')
		await local.fm.upload_file('/ws', 'photo.png', bytes(64), 'image/png')
		const cloud = make_cloud()
		await cloud.fm.upload_file('/', 'note.md', new Blob(['same']), 'text/markdown')
		await cloud.fm.upload_file('/', 'photo.png', bytes(64), 'image/png')
		const read = vi.spyOn(cloud.fm, 'read_text_file')
		const upload = vi.spyOn(cloud.fm, 'upload_file')
		const { deps } = make_deps(local, stat, cloud)

		const result = await pass(deps, new_state())

		expect(upload).not.toHaveBeenCalled()
		expect(read.mock.calls.map(call => call[0])).toEqual(['/note.md'])
		expect(result.report.conflicts).toEqual([])
		expect(Object.keys(result.state.entries).sort()).toEqual(['note.md', 'photo.png'])
	})
})

describe('sync state file', () => {
	const owner = { root_path: '/ws', device_id: 'device-1', user_id: 'user-1', workspace_id: 'ws-1' }

	test('reads back what it wrote', () => {
		const state = new_sync_state(owner, { exclude: ['big.mov'], adopt_before: 5 })
		expect(parse_sync_state(JSON.stringify(state), owner)).toEqual(state)
	})

	test('a v1 file is still linked: its first pass lifts it to v2', () => {
		const v1 = { ...new_sync_state(owner), version: 1, root_xattrs_hash: 'h' }
		expect(parse_sync_state(JSON.stringify(v1), owner)?.version).toBe(1)
		expect(parse_sync_state(JSON.stringify({ ...v1, version: 3 }), owner)).toBeNull()
	})

	test('a folder copied elsewhere or to another device is not linked', () => {
		const text = JSON.stringify(new_sync_state(owner))
		expect(parse_sync_state(text, { ...owner, root_path: '/copy' })).toBeNull()
		expect(parse_sync_state(text, { ...owner, device_id: 'device-2' })).toBeNull()
		expect(parse_sync_state(text, { ...owner, user_id: 'user-2' })).toBeNull()
		expect(parse_sync_state('{broken', owner)).toBeNull()
	})

	test('its own writes do not wake the watcher', () => {
		expect(is_sync_state_path('/ws/.pile/sync.json')).toBe(true)
		expect(is_sync_state_path('C:\\ws\\.pile\\sync.json.tmp')).toBe(true)
		expect(is_sync_state_path('/ws/board/.pile/sync-3f2a.tmp')).toBe(true)
		expect(is_sync_state_path('/ws/.pile/strokes.json')).toBe(false)
		expect(is_sync_state_path('/ws/sync.json')).toBe(false)
	})
})

describe('sync engine', () => {
	test('syncs at start and after changes settle, and pauses before a mass delete', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			for (let index = 0; index < MASS_DELETE_MIN; index++) local.seed_file(`/ws/${index}.md`, 'x'.repeat(index + 1))
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let saved: SyncState = new_state()
			let on_change = () => {}
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => saved,
				save_state: async (state) => {
					saved = state
				},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				watch: async (callback) => {
					on_change = callback
					return () => {}
				},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })

			await engine.start()
			expect(statuses.at(-1)?.phase).toBe('idle')
			expect(Object.keys(saved.entries)).toHaveLength(MASS_DELETE_MIN)

			local.seed_file('/ws/new.md', 'new')
			on_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect(cloud.fake.has('/new.md')).toBe(true))
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))

			for (let index = 0; index < MASS_DELETE_MIN; index++) await local.fm.remove(`/ws/${index}.md`)
			on_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect(statuses.at(-1)).toMatchObject({
				phase: 'paused',
				reason: 'mass_delete_cloud',
				pending_deletes: MASS_DELETE_MIN,
			}))
			expect(cloud.fake.has('/0.md')).toBe(true)

			await engine.sync_now({ allow_cloud_deletes: true })
			expect(statuses.at(-1)?.phase).toBe('idle')
			expect(cloud.fake.has('/0.md')).toBe(false)
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a hold waits for the running pass, keeps Sync now off, and runs it after', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'mine')
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let saved: SyncState = new_state()
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => saved,
				save_state: async (state) => {
					saved = state
				},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				watch: async () => () => {},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
			const starting = engine.start()
			const order: string[] = []
			const held = engine.hold(async () => {
				// the first pass is done before the hold runs
				order.push(`hold sees ${cloud.fake.has('/note.md') ? 'the upload' : 'nothing'}`)
				local.seed_file('/ws/later.md', 'later')
				await engine.sync_now()
				order.push(`sync now ${cloud.fake.has('/later.md') ? 'ran' : 'waited'}`)
			})
			await starting
			await held
			await vi.waitFor(() => expect(cloud.fake.has('/later.md')).toBe(true))
			expect(order).toEqual(['hold sees the upload', 'sync now waited'])
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a change in the cloud wakes it, and the pass brings the change down', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'mine')
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let saved: SyncState = new_state()
			let on_cloud_change = () => {}
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => saved,
				save_state: async (state) => {
					saved = state
				},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				watch: async () => () => {},
				watch_cloud: async (callback) => {
					on_cloud_change = callback
					return () => {}
				},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
			await engine.start()

			await cloud.edit('/note.md', 'edited in the web')
			on_cloud_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(async () => expect(await local_text(local, '/ws/note.md')).toBe('edited in the web'))
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))
			// progress is shown while a pass moves files, and cleared after
			expect(statuses.some(status => status.progress?.total === 1)).toBe(true)
			expect(statuses.at(-1)?.progress).toBeUndefined()
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a failed pass is retried', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'x')
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			cloud.list_cloud.mockRejectedValueOnce(new Error('offline'))
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => new_state(),
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				watch: async () => () => {},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })

			await engine.start()
			expect(statuses.at(-1)).toMatchObject({ phase: 'error', message: 'offline' })
			await vi.advanceTimersByTimeAsync(1_100)
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))
			expect(cloud.fake.has('/note.md')).toBe(true)
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a kept folder leaves the status once the local scan no longer sees it', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			for (const name of ['project', 'notes']) {
				local.seed_folder(`/ws/${name}`)
				local.seed_file(`/ws/${name}/a.txt`, 'a')
				local.seed_folder(`/ws/${name}/.git`)
				local.seed_file(`/ws/${name}/.git/HEAD`, 'ref')
			}
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let saved: SyncState = new_state()
			let on_change = () => {}
			let on_cloud_change = () => {}
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => saved,
				save_state: async (state) => {
					saved = state
				},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				watch: async (callback) => {
					on_change = callback
					return () => {}
				},
				watch_cloud: async (callback) => {
					on_cloud_change = callback
					return () => {}
				},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })

			await engine.start()
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))

			await cloud.fm.remove('/project')
			await cloud.fm.remove('/notes')
			on_cloud_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect([...(statuses.at(-1)?.kept_for_hidden ?? [])].sort()).toEqual(['notes', 'project']))

			on_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))
			expect([...(statuses.at(-1)?.kept_for_hidden ?? [])].sort()).toEqual(['notes', 'project'])

			await local.fm.remove('/ws/project')
			on_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect(statuses.at(-1)?.kept_for_hidden).toEqual(['notes']))

			await local.fm.remove('/ws/notes')
			on_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(() => expect(statuses.at(-1)?.kept_for_hidden).toEqual([]))
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a cloud list without its root is not reconciled, even for three files', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/a.md', 'a')
		local.seed_file('/ws/b.md', 'b')
		local.seed_file('/ws/c.md', 'c')
		const cloud = make_cloud()
		const { deps, trashed } = make_deps(local, stat, cloud)
		deps.list_cloud = async () => [
			cloud_entry('/a.md', 'a'),
			cloud_entry('/b.md', 'b'),
			cloud_entry('/c.md', 'c'),
		]
		const result = await run_sync_pass(deps, new_state(), { max_file_bytes: 1_000_000, check_cloud: true })
		expect(result.kind).toBe('cloud_root_missing')
		expect(trashed).toEqual([])
		expect(local.has('/ws/a.md')).toBe(true)
	})

	test('a trashed cloud folder pauses, and the next pass runs after restore', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'mine')
			const cloud = make_cloud()
			const { deps, trashed } = make_deps(local, stat, cloud)
			const listed = deps.list_cloud
			deps.list_cloud = async () => []
			let which: 'live' | 'trashed' | 'gone' = 'trashed'
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => new_state(),
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				workspace_state: async () => which,
				watch: async () => () => {},
				watch_cloud: async () => () => {},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
			await engine.start()
			expect(statuses.at(-1)).toMatchObject({
				phase: 'paused',
				reason: 'workspace_trashed',
				message: 'This cloud folder is in the trash — restore it or choose “Stop syncing”.',
			})
			expect(trashed).toEqual([])
			which = 'live'
			deps.list_cloud = listed
			await vi.advanceTimersByTimeAsync(60_000)
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))
			expect(cloud.fake.has('/note.md')).toBe(true)
			engine.stop()
		} finally {
			vi.useRealTimers()
		}
	})

	test('a deleted cloud folder pauses as workspace_missing and keeps the local files', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/note.md', 'mine')
		const cloud = make_cloud()
		const { deps, trashed } = make_deps(local, stat, cloud)
		deps.list_cloud = async () => []
		const statuses: SyncStatus[] = []
		const engine = create_sync_engine({
			load_state: async () => new_state(),
			save_state: async () => {},
			pass_deps: () => deps,
			max_file_bytes: () => 1_000_000,
			workspace_state: async () => 'gone',
			watch: async () => () => {},
			watch_cloud: async () => () => {},
			on_status: status => statuses.push(status),
		}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
		await engine.start()
		expect(statuses.at(-1)).toMatchObject({
			phase: 'paused',
			reason: 'workspace_missing',
		})
		expect(trashed).toEqual([])
		expect(local.has('/ws/note.md')).toBe(true)
		engine.stop()
	})

	test('no link file and no cloud folder: the link is stale (nothing to sync)', async () => {
		const statuses: SyncStatus[] = []
		const { local, stat } = make_local()
		const { deps } = make_deps(local, stat, make_cloud())
		const engine = create_sync_engine({
			load_state: async () => null,
			save_state: async () => {},
			pass_deps: () => deps,
			max_file_bytes: () => 1_000_000,
			workspace_state: async () => 'gone',
			watch: async () => () => {},
			watch_cloud: async () => () => {},
			on_status: status => statuses.push(status),
		}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
		await engine.start()
		expect(statuses.at(-1)).toMatchObject({ phase: 'paused', reason: 'link_stale' })
		engine.stop()
	})

	test('no link file but the cloud folder lives (or the check fails): only unlinked, the link stays', async () => {
		for (const workspace_state of [async () => 'live' as const, async () => { throw new Error('offline') }]) {
			const statuses: SyncStatus[] = []
			const { local, stat } = make_local()
			const { deps } = make_deps(local, stat, make_cloud())
			const engine = create_sync_engine({
				load_state: async () => null,
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				workspace_state,
				watch: async () => () => {},
				watch_cloud: async () => () => {},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
			await engine.start()
			expect(statuses.at(-1)).toMatchObject({ phase: 'paused', reason: 'unlinked' })
			engine.stop()
		}
	})

	test('a missing root pauses without a pass, then syncs once the folder is back', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'mine')
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let present = false
			const watch = vi.fn(async () => () => {})
			const watch_cloud = vi.fn(async () => () => {})
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => new_state(),
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				root_present: async () => present,
				watch,
				watch_cloud,
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })

			await engine.start()
			expect(statuses.at(-1)).toMatchObject({
				phase: 'paused',
				reason: 'folder_missing',
				message: 'This folder is not on this computer.',
			})
			expect(watch).not.toHaveBeenCalled()
			expect(watch_cloud).not.toHaveBeenCalled()
			expect(cloud.list_cloud).not.toHaveBeenCalled()
			expect(spy).not.toHaveBeenCalled()

			await vi.advanceTimersByTimeAsync(60_000)
			expect(cloud.list_cloud).not.toHaveBeenCalled()

			present = true
			await vi.advanceTimersByTimeAsync(60_000)
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))
			expect(watch).toHaveBeenCalledOnce()
			expect(watch_cloud).toHaveBeenCalledOnce()
			expect(cloud.fake.has('/note.md')).toBe(true)
			expect(spy).not.toHaveBeenCalled()
			engine.stop()
		} finally {
			spy.mockRestore()
			vi.useRealTimers()
		}
	})

	test('a missing root whose cloud folder was deleted is a stale link; a live or unknown cloud folder keeps it', async () => {
		for (const [answer, reason] of [
			['gone', 'link_stale'],
			['live', 'folder_missing'],
			['trashed', 'folder_missing'],
			[null, 'folder_missing'],
		] as const) {
			const { local, stat } = make_local()
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => new_state(),
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				root_present: async () => false,
				workspace_state: async () => {
					if (answer === null) throw new Error('offline')
					return answer
				},
				watch: async () => () => {},
				watch_cloud: async () => () => {},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })
			await engine.start()
			expect(statuses.at(-1)).toMatchObject({ phase: 'paused', reason })
			expect(cloud.list_cloud).not.toHaveBeenCalled()
			engine.stop()
		}
	})

	test('a cloud subscribe CHANNEL_ERROR is retried without a log, then live updates arrive', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
		try {
			const { local, stat } = make_local()
			local.seed_file('/ws/note.md', 'mine')
			const cloud = make_cloud()
			const { deps } = make_deps(local, stat, cloud)
			let on_cloud_change = () => {}
			let fail = true
			const statuses: SyncStatus[] = []
			const engine = create_sync_engine({
				load_state: async () => new_state(),
				save_state: async () => {},
				pass_deps: () => deps,
				max_file_bytes: () => 1_000_000,
				root_present: async () => true,
				watch: async () => () => {},
				watch_cloud: async (callback) => {
					if (fail) throw new Error('entries watch subscribe failed: CHANNEL_ERROR')
					on_cloud_change = callback
					return () => {}
				},
				on_status: status => statuses.push(status),
			}, { debounce_ms: 100, interval_ms: 60_000, retry_ms: [1_000] })

			await engine.start()
			expect(statuses.at(-1)?.phase).toBe('idle')
			expect(cloud.list_cloud).toHaveBeenCalled()
			expect(spy).not.toHaveBeenCalled()

			fail = false
			await vi.advanceTimersByTimeAsync(1_100)
			await vi.waitFor(() => expect(statuses.at(-1)?.phase).toBe('idle'))

			await cloud.edit('/note.md', 'edited in the web')
			on_cloud_change()
			await vi.advanceTimersByTimeAsync(150)
			await vi.waitFor(async () => expect(await local_text(local, '/ws/note.md')).toBe('edited in the web'))
			expect(spy).not.toHaveBeenCalled()
			engine.stop()
		} finally {
			spy.mockRestore()
			vi.useRealTimers()
		}
	})
})

describe('two-way pass', () => {
	test('a note edited in the cloud comes down, and the next pass finds nothing to do', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/note.md', 'mine')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		await cloud.edit('/note.md', 'edited in the web')
		// nothing changed here and the cloud was not asked: no pass
		expect((await run_sync_pass(deps, first.state, { max_file_bytes: 1_000_000 })).kind).toBe('unchanged')

		const second = await cloud_pass(deps, first.state)
		expect(second.report.downloaded).toBe(1)
		expect(await local_text(local, '/ws/note.md')).toBe('edited in the web')
		expect_quiet((await cloud_pass(deps, second.state)).report)
		expect((await run_sync_pass(deps, second.state, { max_file_bytes: 1_000_000 })).kind).toBe('unchanged')
	})

	test('new cloud folders and files come down with their layout', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		await cloud.fm.create_folder('/', 'board', { xattrs: { view: 'board' } })
		await cloud.fm.upload_file('/board', 'photo.png', bytes(64), 'image/png')
		cloud.fake.set_xattr('/board/photo.png', 'position', '{"x":3,"y":4}')
		const { deps } = make_deps(local, stat, cloud)

		const first = await cloud_pass(deps, new_state())

		expect(first.report.downloaded).toBe(1)
		expect(local.get_xattr('/ws/board', 'view')).toBe('board')
		expect(local.get_blob('/ws/board/photo.png')?.size).toBe(64)
		expect(local.get_xattr('/ws/board/photo.png', 'position')).toBe('{"x":3,"y":4}')
		// the layout that came down is not pushed back
		expect_quiet((await cloud_pass(deps, first.state)).report)
		expect(cloud.fake.get_xattr('/board/photo.png', 'position')).toBe('{"x":3,"y":4}')
	})

	test('a rename in the cloud renames the folder here', async () => {
		const { local, stat } = make_local()
		local.seed_folder('/ws/a')
		local.seed_file('/ws/a/x.md', 'x')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())
		const id = cloud.ids.get('/a')

		await cloud.fm.rename('/a', 'b')
		const second = await cloud_pass(deps, first.state)

		expect(second.report.moved).toBe(1)
		expect(local.has('/ws/b/x.md')).toBe(true)
		expect(local.has('/ws/a')).toBe(false)
		expect(second.state.entries.b?.cloud_id).toBe(id)
		expect(Object.keys(second.state.entries).sort()).toEqual(['b', 'b/x.md'])
		expect_quiet((await cloud_pass(deps, second.state)).report)
	})

	test('deleted in the cloud: the file here goes to the trash, unless it was edited here', async () => {
		const { local, stat, mtimes } = make_local()
		local.seed_file('/ws/old.md', 'old')
		local.seed_file('/ws/kept.md', 'kept')
		const cloud = make_cloud()
		const { deps, trashed } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		await cloud.fm.remove('/old.md')
		await cloud.fm.remove('/kept.md')
		await local.fm.save_text_file('/ws/kept.md', 'kept and edited')
		mtimes.set('/ws/kept.md', 2)
		const second = await cloud_pass(deps, first.state)

		expect(trashed).toEqual(['/ws/old.md'])
		expect(second.report.trashed).toBe(1)
		expect(await cloud.fm.read_text_file('/kept.md')).toBe('kept and edited')
		expect(Object.keys(second.state.entries)).toEqual(['kept.md'])
	})

	test('a conflict interrupted after the rename does not trash the cloud version', async () => {
		const { local, stat, mtimes } = make_local()
		local.seed_file('/ws/note.md', 'base')
		const cloud = make_cloud()
		const { deps, saved_progress } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		await cloud.edit('/note.md', 'theirs')
		await local.fm.save_text_file('/ws/note.md', 'mine')
		mtimes.set('/ws/note.md', 2)
		// the process dies while the conflicted copy goes up
		vi.spyOn(cloud.fm, 'upload_file').mockRejectedValueOnce(new Error('killed'))
		await pass(deps, first.state)
		const interrupted = saved_progress.at(-1)!
		expect(interrupted.entries['note.md']).toBeUndefined()

		const resumed = await cloud_pass(deps, interrupted)

		const copy = 'note (conflicted copy 2026-10-08 1430).md'
		expect(resumed.report.deleted).toBe(0)
		expect(await cloud.fm.read_text_file('/note.md')).toBe('theirs')
		expect(await local_text(local, '/ws/note.md')).toBe('theirs')
		expect(await cloud.fm.read_text_file(`/${copy}`)).toBe('mine')
	})

	test('deleted here but edited in the cloud: the cloud version comes back', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/note.md', 'base')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		await local.fm.remove('/ws/note.md')
		await cloud.edit('/note.md', 'edited in the web')
		const second = await cloud_pass(deps, first.state)

		expect(second.report.deleted).toBe(0)
		expect(await local_text(local, '/ws/note.md')).toBe('edited in the web')
	})

	test('asks before trashing most of the folder when the cloud workspace was emptied', async () => {
		const { local, stat } = make_local()
		for (let index = 0; index < MASS_DELETE_MIN; index++) local.seed_file(`/ws/${index}.md`, 'x'.repeat(index + 1))
		const cloud = make_cloud()
		const { deps, trashed } = make_deps(local, stat, cloud)
		const first = await pass(deps, new_state())

		for (let index = 0; index < MASS_DELETE_MIN; index++) await cloud.fm.remove(`/${index}.md`)
		const paused = await run_sync_pass(deps, first.state, { max_file_bytes: 1_000_000, check_cloud: true })
		expect(paused).toEqual({ kind: 'mass_delete', side: 'local', deletes: MASS_DELETE_MIN, base_files: MASS_DELETE_MIN, local_folders: [] })
		expect(trashed).toEqual([])

		// confirming the cloud side does not confirm this one
		const still = await run_sync_pass(deps, first.state, { max_file_bytes: 1_000_000, check_cloud: true, allow_cloud_deletes: true })
		expect(still.kind).toBe('mass_delete')

		const confirmed = await cloud_pass(deps, first.state, { allow_local_deletes: true })
		expect(confirmed.report.trashed).toBe(MASS_DELETE_MIN)
		expect(trashed).toHaveLength(MASS_DELETE_MIN)
	})

	test('an empty folder on a second computer downloads the whole workspace', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		await cloud.fm.create_folder('/', 'a')
		await cloud.fm.create_text_file('/a', 'note.md', { content: 'hello' })
		await cloud.fm.upload_file('/', 'photo.png', bytes(10), 'image/png')
		const { deps } = make_deps(local, stat, cloud)
		const upload = vi.spyOn(cloud.fm, 'upload_file')

		const first = await cloud_pass(deps, new_state())

		expect(first.report.downloaded).toBe(2)
		expect(upload).not.toHaveBeenCalled()
		expect(await local_text(local, '/ws/a/note.md')).toBe('hello')
		expect(Object.keys(first.state.entries).sort()).toEqual(['a', 'a/note.md', 'photo.png'])
		expect_quiet((await cloud_pass(deps, first.state)).report)
	})

	test('reports how far it is', async () => {
		const { local, stat } = make_local()
		local.seed_file('/ws/a.md', 'a')
		local.seed_file('/ws/b.md', 'b')
		const cloud = make_cloud()
		const { deps } = make_deps(local, stat, cloud)
		const progress: SyncProgress[] = []
		deps.on_progress = step => progress.push(step)

		await pass(deps, new_state())

		expect(progress[0]).toEqual({ done: 0, total: 2, current: null })
		expect(progress).toContainEqual({ done: 0, total: 2, current: 'a.md' })
		expect(progress.at(-1)).toEqual({ done: 2, total: 2, current: null })
	})

	test('saves its progress as it goes', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		await cloud.fm.create_folder('/', 'a')
		await cloud.fm.upload_file('/a', 'photo.png', bytes(10), 'image/png')
		const { deps, saved_progress } = make_deps(local, stat, cloud)

		await cloud_pass(deps, new_state())

		// the folder at once; the download follows within the 2 s throttle or at the end
		expect(saved_progress.length).toBeGreaterThan(0)
		expect(Object.keys(saved_progress[0]!.entries)).toEqual(['a'])
	})
})

describe('merge_xattrs', () => {
	test('a change on one side goes to the other; on both sides the cloud wins', () => {
		const merge = merge_xattrs(
			{ position: 'a', size: 's', view: 'board' },
			{ position: 'moved here', size: 's', view: 'grid', color: 'red' },
			{ position: 'a', size: 'resized there', view: 'canvas' },
		)
		expect(merge.merged).toEqual({ position: 'moved here', size: 'resized there', view: 'canvas', color: 'red' })
		expect(merge.local_sets).toEqual({ size: 'resized there', view: 'canvas' })
		expect(merge.cloud_sets).toEqual({ position: 'moved here', color: 'red' })
	})

	test("a 3D height goes across like any layout key, and the board's move does not touch it", () => {
		const merge = merge_xattrs(
			{ position: 'a', z: '40' },
			{ position: 'a', z: '120' },
			{ position: 'moved there', z: '40' },
		)
		expect(merge.merged).toEqual({ position: 'moved there', z: '120' })
		expect(merge.cloud_sets).toEqual({ z: '120' })
		expect(merge.local_sets).toEqual({ position: 'moved there' })
	})

	test('sync_kept_hidden is neither downloaded nor uploaded', () => {
		const merge = merge_xattrs(
			{ view: 'list' },
			{ view: 'board', [SYNC_KEPT_HIDDEN]: '{"at":"from-mac"}' },
			{ view: 'list', [SYNC_KEPT_HIDDEN]: '{"at":"from-cloud"}' },
		)
		expect(merge.merged).toEqual({ view: 'board' })
		expect(merge.local_sets).toEqual({})
		expect(merge.cloud_sets).toEqual({ view: 'board' })
		expect(merge.local_removes).toEqual([])
		expect(merge.cloud_removes).toEqual([])
	})

	test('a key removed on one side is removed on the other', () => {
		const merge = merge_xattrs({ is_preview: 'true', color: 'red' }, { color: 'red' }, { is_preview: 'true' })
		expect(merge.merged).toEqual({})
		expect(merge.cloud_removes).toEqual(['is_preview'])
		expect(merge.local_removes).toEqual(['color'])
	})

	test('with no base, what differs here goes up', () => {
		const merge = merge_xattrs(undefined, { position: 'here' }, { position: 'there', view: 'board' })
		expect(merge.merged).toEqual({ position: 'here', view: 'board' })
		expect(merge.cloud_sets).toEqual({ position: 'here' })
		expect(merge.local_sets).toEqual({ view: 'board' })
	})
})

describe('two-way layout', () => {
	const INK = {
		z: 1,
		position: { x: 0, y: 0 },
		points: [{ x: 0, y: 0 }],
		color: '#000',
		stroke_width: 2,
		width: 4,
		height: 4,
	}

	/** A linked folder with a board, synced once; `clock` drives the pass's now. */
	async function linked_board() {
		const { local, stat, mtimes } = make_local()
		local.seed_folder('/ws/board')
		local.seed_file('/ws/board/a.md', 'a')
		local.seed_file('/ws/board/b.md', 'b')
		const cloud = make_cloud()
		const made = make_deps(local, stat, cloud)
		const clock = { now: new Date(2026, 9, 8, 14, 30).getTime() }
		made.deps.now = () => new Date(clock.now)
		const first = await pass(made.deps, new_state())
		return { local, cloud, ...made, clock, mtimes, state: first.state }
	}

	test('a card moved in the cloud moves here, and nothing goes back', async () => {
		const { local, cloud, deps, state } = await linked_board()
		cloud.fake.set_xattr('/board/a.md', 'position', '{"x":50,"y":60}')

		const second = await cloud_pass(deps, state)

		expect(local.get_xattr('/ws/board/a.md', 'position')).toBe('{"x":50,"y":60}')
		expect(second.state.entries['board/a.md']?.xattrs).toEqual({ position: '{"x":50,"y":60}' })
		expect(second.state.version).toBe(2)
		expect((await run_sync_pass(deps, second.state, { max_file_bytes: 1_000_000 })).kind).toBe('unchanged')
	})

	test('an app that saves by writing a new file drops the layout: it is restored, not removed in the cloud', async () => {
		const { local, cloud, deps, state, mtimes } = await linked_board()
		local.set_xattr('/ws/board/a.md', 'position', '{"x":5,"y":6}')
		local.set_xattr('/ws/board/a.md', 'size', '{"width":400,"height":300}')
		const second = await pass(deps, state)
		expect(cloud.fake.get_xattr('/board/a.md', 'size')).toBe('{"width":400,"height":300}')

		// saved in another app: new bytes, a new file, no xattrs
		await local.fm.upload_file('/ws/board', 'a.md', new Blob(['a, edited elsewhere']), 'text/markdown')
		mtimes.set('/ws/board/a.md', 2)
		const third = await pass(deps, second.state)

		expect(await cloud.fm.read_text_file('/board/a.md')).toBe('a, edited elsewhere')
		expect(cloud.fake.get_xattr('/board/a.md', 'size')).toBe('{"width":400,"height":300}')
		expect(local.get_xattr('/ws/board/a.md', 'size')).toBe('{"width":400,"height":300}')
		expect(local.get_xattr('/ws/board/a.md', 'position')).toBe('{"x":5,"y":6}')
		expect((await run_sync_pass(deps, third.state, { max_file_bytes: 1_000_000 })).kind).toBe('unchanged')
	})

	test('ink drawn in the cloud comes down under its cloud id, once, over three cycles', async () => {
		const { local, cloud, deps, state } = await linked_board()
		await cloud.fm.strokes.upsert_strokes('/board', [{ id: 'cloud-ink', ...INK }])

		let current = state
		for (let cycle = 0; cycle < 3; cycle++) current = (await cloud_pass(deps, current)).state

		expect((await local.fm.strokes.list_strokes('/ws/board')).map(stroke => stroke.id)).toEqual(['cloud-ink'])
		expect((await cloud.fm.strokes.list_strokes('/board')).map(stroke => stroke.id)).toEqual(['cloud-ink'])
		expect((await run_sync_pass(deps, current, { max_file_bytes: 1_000_000 })).kind).toBe('unchanged')
	})

	test('ink erased on either side is erased on the other', async () => {
		const { local, cloud, deps, state, clock } = await linked_board()
		local.seed_strokes('/ws/board', [{ id: 'mine', ...INK }])
		await cloud.fm.strokes.upsert_strokes('/board', [{ id: 'theirs', ...INK, z: 2 }])
		const second = await cloud_pass(deps, state)
		const mine_in_cloud = await derived_uuid('ws-1', 'mine')
		expect((await cloud.fm.strokes.list_strokes('/board')).map(stroke => stroke.id).sort())
			.toEqual([mine_in_cloud, 'theirs'].sort())

		// erased in the web
		await cloud.fm.strokes.delete_strokes('/board', [mine_in_cloud])
		const third = await cloud_pass(deps, second.state)
		expect((await local.fm.strokes.list_strokes('/ws/board')).map(stroke => stroke.id)).toEqual(['theirs'])

		// erased here, after the race window
		clock.now += 60_000
		local.seed_strokes('/ws/board', [])
		await cloud_pass(deps, third.state)
		expect(await cloud.fm.strokes.list_strokes('/board')).toEqual([])
	})

	test('ink a board overwrote right after it came down comes down again, not erased in the cloud', async () => {
		const { local, cloud, deps, state, clock } = await linked_board()
		await cloud.fm.strokes.upsert_strokes('/board', [{ id: 'theirs', ...INK }])
		const second = await cloud_pass(deps, state)
		const downloaded_at = second.state.layout.board?.strokes?.theirs?.downloaded_at

		// the open board wrote its old sidecar over ours
		local.seed_strokes('/ws/board', [])
		clock.now += 3_000
		const third = await cloud_pass(deps, second.state)

		expect((await cloud.fm.strokes.list_strokes('/board')).map(stroke => stroke.id)).toEqual(['theirs'])
		expect((await local.fm.strokes.list_strokes('/ws/board')).map(stroke => stroke.id)).toEqual(['theirs'])
		// the window runs from the first download: it does not restart
		expect(third.state.layout.board?.strokes?.theirs?.downloaded_at).toBe(downloaded_at)
	})

	test('an edge drawn in the cloud comes down with the ids a board writes, and is not rewritten', async () => {
		const { local, cloud, deps, state, clock } = await linked_board()
		await cloud.fm.connections.upsert_connections('/board', [{
			id: '/board/a.md:default-/board/b.md:default',
			from: '/board/a.md',
			to: '/board/b.md',
			is_animated: false,
		}])

		const second = await cloud_pass(deps, state)

		expect(await local.fm.connections.list_connections('/ws/board')).toEqual([{
			id: '/ws/board/a.md:default-/ws/board/b.md:default',
			from: '/ws/board/a.md',
			to: '/ws/board/b.md',
			is_animated: false,
		}])
		expect_quiet((await cloud_pass(deps, second.state)).report)

		// removed here, past the race window: removed in the cloud
		clock.now += 60_000
		await local.fm.connections.delete_connections('/ws/board', ['/ws/board/a.md:default-/ws/board/b.md:default'])
		await pass(deps, second.state)
		expect(await cloud.fm.connections.list_connections('/board')).toEqual([])
	})

	test('a v1 state lifts to v2 without doubling the ink it already pushed', async () => {
		const { local, cloud, deps } = await linked_board()
		local.seed_strokes('/ws/board', [{ id: 'old-ink', ...INK }])
		local.set_xattr('/ws/board/a.md', 'position', '{"x":1,"y":1}')
		const v2 = (await pass(deps, new_state())).state
		// the same link as a v1 build left it: hashes of what was pushed
		const v1: SyncState = {
			...v2,
			version: 1,
			entries: Object.fromEntries(Object.entries(v2.entries).map(([relative, { xattrs, ...entry }]) => [
				relative,
				xattrs && Object.keys(xattrs).length > 0 ? { ...entry, xattrs_hash: hash_value(xattrs) } : entry,
			])),
			layout: {
				'': { strokes_hash: hash_value([]), connections_hash: hash_value([]) },
				board: {
					strokes_hash: hash_value(await local.fm.strokes.list_strokes('/ws/board')),
					connections_hash: hash_value([]),
				},
			},
		}
		delete v1.root_xattrs

		let current = v1
		for (let cycle = 0; cycle < 3; cycle++) current = (await cloud_pass(deps, current)).state

		expect((await local.fm.strokes.list_strokes('/ws/board')).map(stroke => stroke.id)).toEqual(['old-ink'])
		expect(await cloud.fm.strokes.list_strokes('/board')).toHaveLength(1)
		expect(current.version).toBe(2)
		expect(current.layout.board?.strokes_hash).toBeUndefined()
		expect(current.entries['board/a.md']?.xattrs).toEqual({ position: '{"x":1,"y":1}' })
	})

	test('ink of a folder in the cloud trash is ignored', async () => {
		const { local, deps, state } = await linked_board()
		const list_cloud_layout = deps.list_cloud_layout
		deps.list_cloud_layout = async () => {
			const layout = await list_cloud_layout()
			layout.strokes.push({ id: 'ghost', entry_id: 'trashed-folder', workspace_id: 'ws-1', updated_by_client: null, ...INK })
			return layout
		}

		await cloud_pass(deps, state)

		expect(await local.fm.strokes.list_strokes('/ws/board')).toEqual([])
	})
})

describe('choose_sync_folder', () => {
	function folder_deps(parent: string | null, taken: string[] = []) {
		const made: string[] = []
		const deps: SyncFolderDeps = {
			home: '/Users/me',
			suggested_parent: '/Users/me/Pile Commander',
			pick_parent: async () => parent,
			join: async (...parts) => parts.join('/'),
			is_free: async path => !taken.includes(path),
			mkdir: async (path) => {
				made.push(path)
			},
		}
		return { deps, made }
	}

	test('a new folder named after the workspace in the chosen parent', async () => {
		const { deps, made } = folder_deps('/Users/me/Pile Commander')
		expect(await choose_sync_folder(deps, 'Harbor moodboard')).toBe('/Users/me/Pile Commander/Harbor moodboard')
		expect(made).toEqual(['/Users/me/Pile Commander', '/Users/me/Pile Commander/Harbor moodboard'])
	})

	test('a name that holds something gets a number', async () => {
		const { deps } = folder_deps('/Users/me/Documents', ['/Users/me/Documents/Harbor', '/Users/me/Documents/Harbor (2)'])
		expect(await choose_sync_folder(deps, 'Harbor')).toBe('/Users/me/Documents/Harbor (3)')
	})

	test('cancelled, or outside the home folder', async () => {
		expect(await choose_sync_folder(folder_deps(null).deps, 'Harbor')).toBeNull()
		await expect(choose_sync_folder(folder_deps('/Volumes/USB').deps, 'Harbor')).rejects.toThrow('inside your home folder')
	})

	test('never inside a synced folder: nothing is made there', async () => {
		const { deps, made } = folder_deps('/Users/me/pc backlog')
		deps.refuse_parent = parent => (parent.startsWith('/Users/me/pc backlog') ? 'inside pc backlog' : null)
		await expect(choose_sync_folder(deps, 'Harbor')).rejects.toThrow('inside pc backlog')
		expect(made).toEqual(['/Users/me/Pile Commander'])
	})
})

describe('a new folder goes up', () => {
	test('with its view and icon at once, its cover after its file', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		cloud.fake.seed_folder('/')
		const { deps } = make_deps(local, stat, cloud)
		const create = vi.spyOn(cloud.fm, 'create_folder')

		local.seed_folder('/ws/poem')
		local.seed_folder('/ws/poem/.pile')
		local.seed_file('/ws/poem/.pile/cover-abcdef01.webp', 'webp')
		local.set_xattr('/ws/poem', 'view', 'board')
		local.set_xattr('/ws/poem', 'icon', 'feather')
		local.set_xattr('/ws/poem', 'cover', 'pile:cover-abcdef01.webp')

		const first = await cloud_pass(deps, new_state())
		const call = create.mock.calls.find(([, name]) => name === 'poem')
		expect(call?.[2]).toEqual({ xattrs: { view: 'board', icon: 'feather' } })
		// the layout step adds the cover; nothing else differs
		expect(cloud.fake.get_xattr('/poem', 'view')).toBe('board')
		expect(cloud.fake.get_xattr('/poem', 'cover')).toBe('pile:cover-abcdef01.webp')
		expect(first.state.entries['poem']?.xattrs).toEqual({ view: 'board', icon: 'feather', cover: 'pile:cover-abcdef01.webp' })
	})

	test('a new file takes its place on the board right after its upload, not at the layout step', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		cloud.fake.seed_folder('/')
		const { deps } = make_deps(local, stat, cloud)
		const calls: string[] = []
		const upload = cloud.fm.upload_file.bind(cloud.fm)
		vi.spyOn(cloud.fm, 'upload_file').mockImplementation(async (...args) => {
			calls.push(`upload ${args[1]}`)
			return upload(...args)
		})
		const set_xattrs = cloud.fm.set_xattrs.bind(cloud.fm)
		vi.spyOn(cloud.fm, 'set_xattrs').mockImplementation(async (items) => {
			for (const item of items) calls.push(`xattrs ${item.id} ${Object.keys(item.xattrs).join(',')}`)
			return set_xattrs(items)
		})

		local.seed_file('/ws/a.md', 'hello')
		local.seed_file('/ws/b.png', 'png')
		local.set_xattr('/ws/a.md', 'position', '{"x":1,"y":2}')
		local.set_xattr('/ws/b.png', 'position', '{"x":3,"y":4}')

		const first = await cloud_pass(deps, new_state())
		expect(calls.slice(0, 4)).toEqual([
			'upload a.md', 'xattrs /a.md position',
			'upload b.png', 'xattrs /b.png position',
		])
		// the layout step finds both sides equal: nothing more goes up
		expect(calls).toHaveLength(4)
		expect(cloud.fake.get_xattr('/b.png', 'position')).toBe('{"x":3,"y":4}')
		expect(first.state.entries['b.png']?.xattrs).toEqual({ position: '{"x":3,"y":4}' })
	})
})

describe('pile image files', () => {
	test('a cover file is uploaded and downloaded, and replacing it is not a delete', async () => {
		const { local, stat } = make_local()
		const cloud = make_cloud()
		cloud.fake.seed_folder('/')
		const { deps, trashed } = make_deps(local, stat, cloud)
		const remove = vi.spyOn(cloud.fm, 'remove')

		local.seed_folder('/ws/board')
		local.seed_folder('/ws/board/.pile')
		local.seed_file('/ws/board/.pile/cover-abcdef01.webp', 'webp-a')
		local.seed_file('/ws/board/.pile/strokes.json', '{}')
		local.set_xattr('/ws/board', 'cover', 'pile:cover-abcdef01.webp')

		const first = await cloud_pass(deps, new_state())
		expect(first.report.deleted).toBe(0)
		expect(first.report.trashed).toBe(0)
		expect(cloud.fake.has('/board/.pile/cover-abcdef01.webp')).toBe(true)
		expect(cloud.fake.has('/board/.pile/strokes.json')).toBe(false)
		expect(cloud.fake.get_xattr('/board', 'cover')).toBe('pile:cover-abcdef01.webp')
		expect(remove).not.toHaveBeenCalled()

		cloud.fake.seed_file('/board/.pile/cover-abcdef02.webp', 'webp-b')
		const second = await cloud_pass(deps, first.state)
		expect(local.has('/ws/board/.pile/cover-abcdef02.webp')).toBe(true)
		expect(local.has('/ws/board/.pile/.pile')).toBe(false)
		expect(second.report.deleted).toBe(0)
		expect(trashed).toEqual([])

		await local.fm.remove('/ws/board/.pile/cover-abcdef01.webp')
		local.seed_file('/ws/board/.pile/cover-abcdef03.webp', 'webp-c-longer')
		local.set_xattr('/ws/board', 'cover', 'pile:cover-abcdef03.webp')
		const third = await cloud_pass(deps, second.state)
		expect(third.report.deleted).toBe(0)
		expect(third.report.trashed).toBe(0)
		expect(trashed).toEqual([])
		expect(remove).not.toHaveBeenCalled()
		// Sync forgets the old name. It does not trash the cloud file; the
		// cover attribute's own cleanup does that, and the fake has none.
		expect(cloud.fake.has('/board/.pile/cover-abcdef01.webp')).toBe(true)
		expect(cloud.fake.has('/board/.pile/cover-abcdef03.webp')).toBe(true)
		expect(third.state.entries['board/.pile/cover-abcdef01.webp']).toBeUndefined()
		expect(third.state.entries['board/.pile/cover-abcdef03.webp']?.kind).toBe('file')
	})

	test('twenty vanished covers are forgotten, not a mass delete', () => {
		const local = [local_folder('board'), local_folder('board/.pile')]
		const cloud = [ROOT, cloud_entry('/board', 'cb', { kind: 'folder', name: 'board' }), cloud_entry('/board/.pile', 'cp', { kind: 'folder', name: '.pile' })]
		const base: Record<string, BaseEntry> = {
			board: base_folder('cb'),
			'board/.pile': base_folder('cp'),
		}
		for (let index = 0; index < 20; index++) {
			const name = `cover-abcde${index.toString(16).padStart(3, '0')}.webp`
			const relative = `board/.pile/${name}`
			base[relative] = base_file(`c${index}`)
			cloud.push(cloud_entry(`/${relative}`, `c${index}`))
		}
		const plan = reconcile(base, local, cloud, OPTIONS)
		expect(plan.deletes).toBe(0)
		expect(plan.local_deletes).toBe(0)
		expect(plan.actions.filter(action => action.kind === 'delete' || action.kind === 'local_trash')).toEqual([])
		expect(plan.actions.filter(action => action.kind === 'forget')).toHaveLength(20)
	})
})
