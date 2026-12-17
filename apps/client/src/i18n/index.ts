import { computed } from 'vue'
import { explorer_language, type ExplorerLanguage } from '@/store/explorer/language'
import { ru } from './ru'
import { en } from './en'
import { es } from './es'
import { de } from './de'
import { fr } from './fr'
import { it } from './it'
import { pt } from './pt'
import { ja } from './ja'
import { zh } from './zh'

/**
 * All Explorer strings live in one dictionary per language. `t()` reads the
 * current language, so templates update when it changes.
 */
const DICTIONARIES = { ru, en, es, de, fr, it, pt, ja, zh }

export type Locale = keyof typeof DICTIONARIES

export function resolve_locale(language: ExplorerLanguage, navigator_language: string): Locale {
	if (language !== 'system') return language
	const base = navigator_language.toLowerCase().split('-')[0]
	return base === 'ru' || base === 'es' || base === 'de' || base === 'fr' || base === 'it' || base === 'pt' || base === 'ja' || base === 'zh' ? base : 'en'
}

/** How the language writes dates, numbers and money: "ru-RU", "en-US", "es", "de-DE", "fr-FR", "it-IT", "pt-BR", "ja-JP", "zh-CN" */
export function intl_locale(lang: Locale = locale.value): string {
	return lang === 'ru' ? 'ru-RU' : lang === 'es' ? 'es' : lang === 'de' ? 'de-DE' : lang === 'fr' ? 'fr-FR' : lang === 'it' ? 'it-IT' : lang === 'pt' ? 'pt-BR' : lang === 'ja' ? 'ja-JP' : lang === 'zh' ? 'zh-CN' : 'en-US'
}

/** A text written per language (the changelog): English where this language
 *  has none */
export function localized(text: Partial<Record<Locale, string>> & { en: string }): string {
	return text[locale.value] ?? text.en
}

export const locale = computed<Locale>(() => resolve_locale(explorer_language.value, navigator.language))

export function t(key: string, params?: Record<string, string | number>): string {
	const value = key
		.split('.')
		.reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], DICTIONARIES[locale.value])
	if (typeof value !== 'string') {
		if (import.meta.env.DEV) console.warn('[i18n] missing key', key)
		return key
	}
	if (!params) return value
	return value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}

/** Which plural form `n` takes in the current language: Russian has three, English two */
export function plural_form(n: number): 'one' | 'few' | 'many' {
	const mod10 = n % 10
	const mod100 = n % 100
	// English, Spanish, German and Italian have two forms, with 1 the singular;
	// French and Portuguese have two as well, but count 0 as singular too
	// ("0 élément", "0 item"); Russian three; Japanese and Chinese have none,
	// and their dictionaries read the same under every key
	if (locale.value === 'fr' || locale.value === 'pt') return n === 0 || n === 1 ? 'one' : 'many'
	if (locale.value !== 'ru') return n === 1 ? 'one' : 'many'
	return mod10 === 1 && mod100 !== 11 ? 'one' : mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20) ? 'few' : 'many'
}

/** "1 элемент / 3 элемента / 5 элементов", "1 item / 5 items" */
export function count_items(n: number): string {
	return t(`plural.items.${plural_form(n)}`, { n })
}

/** "1 заметка / 3 заметки / 5 заметок", "1 note / 5 notes" */
export function count_notes(n: number): string {
	return t(`plural.notes.${plural_form(n)}`, { n })
}
