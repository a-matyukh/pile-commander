import { is_note_name } from '@/services/ai/naming'
import { get_media_kind } from '@/services/board/media'

/** List's order: the folder's own (every other view's), by name or by type */
export type ListSort = 'folder' | 'name' | 'type'

export const LIST_SORTS: readonly ListSort[] = ['folder', 'name', 'type']

type Named = { name: string; type: string }

const compare_names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare

const extension = (name: string) => {
	const dot = name.lastIndexOf('.')
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

/** Folders, notes, pictures, videos, sounds, 3D models, then everything else */
function group(item: Named): number {
	if (is_folder(item)) return 0
	if (is_note_name(item.name)) return 1
	const kind = get_media_kind(item.name)
	if (kind === 'image') return 2
	if (kind === 'video') return 3
	if (kind === 'audio') return 4
	if (kind === 'model') return 5
	return 6
}

const is_folder = (item: Named) => item.type !== 'file'

/** Folders first, then files, each by name as people read numbers (2 before 10) */
function by_name(a: Named, b: Named): number {
	if (is_folder(a) !== is_folder(b)) return is_folder(a) ? -1 : 1
	return compare_names(a.name, b.name)
}

/**
 * By name: folders first, then files (`by_name`). By type: folders first,
 * then files in groups (see `group`); in a group by extension, a file without
 * one last, then by name. The folder's own order is the list as it comes
 */
export function sort_list<T extends Named>(items: readonly T[], sort: ListSort): readonly T[] {
	if (sort === 'name') return [...items].sort(by_name)
	if (sort !== 'type') return items
	return [...items].sort((a, b) => {
		const by_group = group(a) - group(b)
		if (by_group) return by_group
		const ae = extension(a.name)
		const be = extension(b.name)
		if (ae !== be) {
			if (!ae) return 1
			if (!be) return -1
			return ae < be ? -1 : 1
		}
		return compare_names(a.name, b.name)
	})
}
