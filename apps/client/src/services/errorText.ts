import { t } from '@/i18n'

/**
 * A technical failure ("save_text_file failed: …") reads as the app's
 * sentence with the original text kept as the detail; anything else is
 * already a sentence or the server's own words
 */
export function plain_failure(message: string): string {
	return /^[a-z_]+ failed: /.test(message) ? t('cloud_errors.failed', { detail: message }) : message
}
