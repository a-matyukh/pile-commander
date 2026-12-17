import { afterEach, describe, expect, test } from 'vitest'
import { explorer_language } from '@/store/explorer/language'
import { count_items, resolve_locale, t } from './index'

describe('resolve_locale', () => {
	test('follows an explicit language and otherwise the system language', () => {
		expect(resolve_locale('ru', 'en-US')).toBe('ru')
		expect(resolve_locale('en', 'ru-RU')).toBe('en')
		expect(resolve_locale('system', 'ru-RU')).toBe('ru')
		expect(resolve_locale('system', 'en-US')).toBe('en')
		expect(resolve_locale('es', 'en-US')).toBe('es')
		expect(resolve_locale('system', 'es-MX')).toBe('es')
		expect(resolve_locale('system', 'de-AT')).toBe('de')
		expect(resolve_locale('system', 'fr-CA')).toBe('fr')
		expect(resolve_locale('system', 'it-CH')).toBe('it')
		expect(resolve_locale('system', 'pt-BR')).toBe('pt')
		expect(resolve_locale('system', 'ja-JP')).toBe('ja')
		expect(resolve_locale('system', 'zh-CN')).toBe('zh')
		expect(resolve_locale('system', 'ko-KR')).toBe('en')
	})
})

describe('t', () => {
	afterEach(() => {
		explorer_language.value = 'system'
	})

	test('reads the dictionary for the chosen language and fills placeholders', () => {
		explorer_language.value = 'en'
		expect(t('top.back')).toBe('Back')
		expect(t('bookmarks.added', { name: 'Notes' })).toBe('“Notes” bookmarked')
		expect(t('updates.latest', { version: '2.3.0' })).toBe('Pile Commander 2.3.0 is the latest version')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 is available')
		expect(t('updates.install')).toBe('Install')
		expect(t('rename_dialog.title')).toBe('New name')
		expect(t('board_chrome.combine')).toBe('Combine')
		expect(t('empty_pane.remembered')).toBe('I remembered')
		expect(t('slides.empty')).toBe('No slides')
		expect(t('folder.no_items')).toBe('No items')

		explorer_language.value = 'ru'
		expect(t('top.back')).toBe('Назад')
		expect(t('bookmarks.added', { name: 'Заметки' })).toBe('«Заметки» в закладках')
		expect(t('updates.latest', { version: '2.3.0' })).toBe('Pile Commander 2.3.0 — последняя версия')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Доступен Pile Commander 2.5.0')
		expect(t('updates.install')).toBe('Установить')
		expect(t('rename_dialog.title')).toBe('Новое имя')
		expect(t('board_chrome.combine')).toBe('Объединить в папку')
		expect(t('empty_pane.remembered')).toBe('Я запомнил')
		expect(t('slides.empty')).toBe('Нет слайдов')
		expect(t('folder.no_items')).toBe('Нет элементов')

		explorer_language.value = 'es'
		expect(t('top.back')).toBe('Atrás')
		expect(t('bookmarks.added', { name: 'Notas' })).toBe('«Notas» agregada a marcadores')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 está disponible')
		expect(t('views.board')).toBe('Tablero')

		explorer_language.value = 'de'
		expect(t('top.back')).toBe('Zurück')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 ist verfügbar')
		expect(t('views.stack')).toBe('Stapel')

		explorer_language.value = 'fr'
		expect(t('top.back')).toBe('Retour')
		expect(t('bookmarks.added', { name: 'Notes' })).toBe('«\u00a0Notes\u00a0» ajouté aux favoris')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 est disponible')
		expect(t('views.stack')).toBe('Colonne')

		explorer_language.value = 'it'
		expect(t('top.back')).toBe('Indietro')
		expect(t('bookmarks.added', { name: 'Note' })).toBe('«Note» aggiunta ai segnalibri')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 è disponibile')
		expect(t('views.board')).toBe('Bacheca')

		explorer_language.value = 'pt'
		expect(t('top.back')).toBe('Voltar')
		expect(t('bookmarks.added', { name: 'Notas' })).toBe('“Notas” adicionada aos favoritos')
		expect(t('updates.available', { version: '2.5.0' })).toBe('O Pile Commander 2.5.0 está disponível')
		expect(t('views.board')).toBe('Quadro')

		explorer_language.value = 'ja'
		expect(t('top.back')).toBe('戻る')
		expect(t('bookmarks.added', { name: 'メモ' })).toBe('「メモ」をブックマークに追加しました')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 が利用できます')
		expect(t('views.board')).toBe('ボード')

		explorer_language.value = 'zh'
		expect(t('top.back')).toBe('后退')
		expect(t('bookmarks.added', { name: '笔记' })).toBe('已把“笔记”加入书签')
		expect(t('updates.available', { version: '2.5.0' })).toBe('Pile Commander 2.5.0 可用')
		expect(t('views.board')).toBe('白板')
	})

	test('returns the key when the dictionary has no such string', () => {
		explorer_language.value = 'en'
		expect(t('top.missing')).toBe('top.missing')
	})

	test('counts items in the current language', () => {
		explorer_language.value = 'en'
		expect(count_items(1)).toBe('1 item')
		expect(count_items(5)).toBe('5 items')

		explorer_language.value = 'ru'
		expect(count_items(1)).toBe('1 элемент')
		expect(count_items(3)).toBe('3 элемента')
		expect(count_items(5)).toBe('5 элементов')
		expect(count_items(11)).toBe('11 элементов')

		explorer_language.value = 'es'
		expect(count_items(1)).toBe('1 elemento')
		expect(count_items(3)).toBe('3 elementos')

		explorer_language.value = 'de'
		expect(count_items(1)).toBe('1 Element')
		expect(count_items(4)).toBe('4 Elemente')

		explorer_language.value = 'fr'
		expect(count_items(0)).toBe('0 élément')
		expect(count_items(1)).toBe('1 élément')
		expect(count_items(2)).toBe('2 éléments')

		explorer_language.value = 'it'
		expect(count_items(0)).toBe('0 elementi')
		expect(count_items(1)).toBe('1 elemento')
		expect(count_items(5)).toBe('5 elementi')

		explorer_language.value = 'pt'
		expect(count_items(0)).toBe('0 item')
		expect(count_items(1)).toBe('1 item')
		expect(count_items(2)).toBe('2 itens')

		explorer_language.value = 'ja'
		expect(count_items(1)).toBe('1 項目')
		expect(count_items(5)).toBe('5 項目')

		explorer_language.value = 'zh'
		expect(count_items(1)).toBe('1 项')
		expect(count_items(5)).toBe('5 项')
	})
})
