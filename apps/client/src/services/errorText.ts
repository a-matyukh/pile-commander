import { MediaUnavailableError, StorageUnreachableError } from '@pile-commander/file-manager'
import { t } from '@/i18n'

/**
 * A technical failure ("save_text_file failed: …") reads as the app's
 * sentence with the original text kept as the detail; anything else is
 * already a sentence or the server's own words
 */
export function plain_failure(message: string): string {
	return /^[a-z_ ]+ failed: /.test(message) ? t('cloud_errors.failed', { detail: message }) : message
}

function last_segment(path: string): string {
	return path.split(/[\\/]/).filter(Boolean).pop() ?? path
}

/**
 * The sentence for a refusal that comes in English from below the UI: the
 * desktop app's commands (src-tauri) and the file-manager package. They
 * cannot call `t()`, so the app recognises their text, as it does for
 * `protected folder`. Null for anything else
 */
export function native_failure(message: string): string | null {
	let m: RegExpMatchArray | null
	if ((m = message.match(/^"(.+)" already exists in this folder$/))) return t('native_errors.name_taken', { name: m[1]! })
	if ((m = message.match(/^“(.+)” already exists$/))) return t('native_errors.path_exists', { path: m[1]! })
	if (message === 'the item is not in the Trash') return t('native_errors.not_in_trash')
	if (message === 'the trash cannot be read here') return t('native_errors.trash_unreadable')
	if ((m = message.match(/^archive holds too many items to import: (\d+) \(the limit is (\d+)\)$/))) {
		return t('native_errors.archive_too_many', { n: m[1]!, limit: m[2]! })
	}
	if ((m = message.match(/^archive holds a file too large to import: (.+) is (\S+ \S+) \(the limit is (\S+ \S+)\)$/))) {
		return t('native_errors.archive_file_big', { name: last_segment(m[1]!), size: m[2]!, limit: m[3]! })
	}
	if ((m = message.match(/^archive is too large to import: (\S+ \S+) unpacked \(the limit is (\S+ \S+)\)$/))) {
		return t('native_errors.archive_big', { size: m[1]!, limit: m[2]! })
	}
	if (/^archive unpacks to .* packed too tightly/.test(message)) return t('native_errors.archive_tight')
	if (/^not a Pile Commander archive/.test(message)) return t('native_errors.archive_not_pile')
	if (/^(archive is empty|archive has multiple top-level entries|archive entry is larger|archive did not produce|refusing unsafe archive path|refusing path escape|unsafe archive )/.test(message)) {
		return t('native_errors.archive_damaged')
	}
	if ((m = message.match(/^destination already exists: (.+)$/))) {
		return t('native_errors.destination_exists', { name: last_segment(m[1]!) })
	}
	if (message === 'blob upload stalled') return t('native_errors.upload_stalled')
	if (/^blob (upload could not connect|download did not keep)/.test(message)) return t('native_errors.storage_unreachable')
	if (message === 'The author does not allow downloads of this workspace') return t('native_errors.download_disallowed')
	if ((m = message.match(/^invalid or reserved slug: (.*)$/))) return t('native_errors.bad_slug', { slug: m[1]! })
	return null
}

const MEDIA_KEYS = {
	public_file_size: 'native_errors.media_public_file_size',
	visitor_share: 'native_errors.media_temporarily',
	egress_budget: 'native_errors.media_temporarily',
	download_budget: 'native_errors.media_download_budget',
} as const

/** The sentence a person reads for a thrown value, in the interface language */
export function describe_failure(error: unknown): string {
	if (error instanceof MediaUnavailableError) return t(MEDIA_KEYS[error.reason])
	if (error instanceof StorageUnreachableError) return t('native_errors.storage_unreachable')
	const message = error instanceof Error ? error.message : String(error)
	return native_failure(message) ?? plain_failure(message)
}
