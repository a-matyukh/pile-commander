import { describe, expect, test, vi } from 'vitest'
import { explorer_language } from '@/store/explorer/language'
import { error_message, report_error } from './reportError'

vi.mock('@/store/quotaWall', () => ({ open_quota_wall_from_error: () => false }))

describe('report_error', () => {
	test('a refused write to a protected folder is told in the app\'s own words', () => {
		explorer_language.value = 'en'
		const store = { last_error: null as string | null }
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})

		report_error(store, 'forbidden path: /Users/ann/Library/LaunchAgents/a.plist')

		expect(store.last_error).toBe('Pile Commander only reads this folder. It doesn’t change system and hidden folders of your home folder.')
		log.mockRestore()
	})

	test('the sentence follows the language', () => {
		explorer_language.value = 'ru'
		expect(error_message('protected folder: Pile Commander does not change “/Users/ann/.zshrc”'))
			.toBe('Эту папку Pile Commander только читает. Системные и скрытые папки домашней папки он не меняет.')
		explorer_language.value = 'en'
	})

	test('any other error keeps its own text', () => {
		expect(error_message('plain text')).toBe('plain text')
		expect(error_message(new Error('Invalid login credentials'))).toBe('Invalid login credentials')
	})

	test('a refusal from the file manager or the desktop app follows the language', () => {
		explorer_language.value = 'en'
		expect(error_message(new Error('"a.txt" already exists in this folder'))).toBe('“a.txt” already exists in this folder')
		explorer_language.value = 'ru'
		expect(error_message(new Error('"a.txt" already exists in this folder'))).toBe('«a.txt» уже есть в этой папке')
		expect(error_message('the item is not in the Trash')).toBe('Этого элемента уже нет в Корзине.')
		expect(error_message('archive holds too many items to import: 90000 (the limit is 50000)'))
			.toBe('В этом архиве слишком много элементов для импорта (90000; предел — 50000).')
		expect(error_message('archive holds a file too large to import: Trip/a.mov is 3.0 GB (the limit is 2.0 GB)'))
			.toContain('«a.mov»')
		explorer_language.value = 'de'
		expect(error_message('destination already exists: /Users/ann/Trip')).toBe('„Trip“ gibt es am Ziel schon. Es wurde nichts importiert.')
		explorer_language.value = 'en'
	})

	test('a technical failure keeps its text as the detail', () => {
		explorer_language.value = 'es'
		expect(error_message(new Error('save_text_file failed: 503'))).toBe('Algo salió mal (save_text_file failed: 503)')
		explorer_language.value = 'en'
	})
})
