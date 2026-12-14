import { is_note_name } from '@/services/ai/naming'
import { get_media_kind } from '@/services/board/media'

/** List's order: the folder's own (every other view's), or by type */
export type ListSort = 'folder' | 'type'

export const LIST_SORTS: readonly ListSort[] = ['folder', 'type']

type Named = { name: string; type: string }

const compare_names = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare

const extension = (name: string) => {
	const dot = name.lastIndexOf('.')
	return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

/** Folders, notes, pictures, videos, sounds, 3D models, then everything else */
function group(item: Named): number {
	if (item.type !== 'file') return 0
	if (is_note_name(item.name)) return 1
	const kind = get_media_kind(item.name)
	if (kind === 'image') return 2
	if (kind === 'video') return 3
	if (kind === 'audio') return 4
	if (kind === 'model') return 5
	return 6
}

/**
 * Items by type: folders first, then files in groups (see `group`); in a
 * group by extension, a file without one last, then by name as people read
 * numbers (2 before 10). The folder's own order is the list as it comes
 */
export function sort_list<T extends Named>(items: readonly T[], sort: ListSort): readonly T[] {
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
