import { describe, expect, test } from 'vitest'
import { MediaUnavailableError, StorageUnreachableError } from '@pile-commander/file-manager'
import { explorer_language } from '@/store/explorer/language'
import { describe_failure } from './errorText'
import { applyOpenedPaths } from './workspace/folderRootFromPaths'

describe('describe_failure', () => {
	test('typed errors from the file manager follow the language', () => {
		explorer_language.value = 'ru'
		expect(describe_failure(new MediaUnavailableError('download_budget'))).toBe('Вы исчерпали лимит скачиваний на этот месяц')
		expect(describe_failure(new StorageUnreachableError())).toContain('VPN')
		explorer_language.value = 'en'
		expect(describe_failure(new StorageUnreachableError())).toBe('Can’t reach cloud storage. Check your connection or VPN and try again.')
	})

	test('the server’s own text stays as it is', () => {
		expect(describe_failure(new Error('Invalid login credentials'))).toBe('Invalid login credentials')
	})

	test('drop and open messages follow the language', async () => {
		explorer_language.value = 'de'
		const errors: string[] = []
		await applyOpenedPaths(['/a', '/b'], { onFolderDrop: async () => {}, onPileOpen: async () => {}, onError: m => errors.push(m) })
		explorer_language.value = 'en'
		expect(errors).toEqual(['Öffne genau einen Ordner oder eine .pile-Datei'])
	})
})
