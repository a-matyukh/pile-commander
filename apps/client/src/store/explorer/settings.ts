import { computed, ref } from 'vue'
import { toReactive, useMediaQuery, useStorage } from '@vueuse/core'
import type { ListSort } from '@/ui/explorer/views/list_sort'

/**
 * The Explorer's interface settings, as in the prototype (store/settings.ts).
 * Per device. The language and "Show hidden files" keep their own storage
 * (explorer_language, show_hidden_files): they existed before this page
 */
export type ExplorerSettings = {
	/** Panels (top bar, sidebar, folder header) on gray */
	gray_panels: boolean
	/** Folder content area on gray */
	gray_content: boolean
	home_icon: 'tilde' | 'house'
	/** Account and settings buttons at the bottom of the sidebar */
	footer_buttons: 'icon' | 'text' | 'both'
	trash_button: 'icon' | 'text'
	/** `auto`: large on a phone, normal elsewhere (interface_large) */
	size: 'auto' | 'normal' | 'large'
	/** `thin`: grayscale antialiasing instead of the system one (macOS) */
	text_smoothing: 'system' | 'thin'
	path_visible: boolean
	path_place: 'header' | 'top'
	path_full: boolean
	/** Path above the folder: title on its own line, or one compact line */
	header_style: 'two_lines' | 'compact'
	actions_on_top: boolean
	bookmarks_visible: boolean
	bookmarks_style: 'pills' | 'list'
	/** Icon size of Gallery and the cloud page's tiles, px (a slider, as in Finder) */
	gallery_icon: number
	/** Row height of List, px: its type and icons grow with it (a slider, as Gallery's) */
	list_row: number
	/** List's order: the folder's own, or by type (the View menu) */
	list_sort: ListSort
	/** Menus fade and grow in, as the current app's */
	menu_animation: boolean
	/** Menus cast a light shadow, as the current app's */
	menu_shadow: boolean
	/** The 3D view's camera flights, lifting cards and turning models: as the system's reduced motion says, or always on or off */
	motion_3d: 'system' | 'on' | 'off'
	/** The 3D view's short help on gestures, opened and closed by its "?" */
	tips_3d: boolean
}

export const EXPLORER_SETTINGS_KEY = 'pile_commander_explorer_settings'

export const EXPLORER_SETTINGS_DEFAULTS: ExplorerSettings = {
	gray_panels: true,
	gray_content: false,
	home_icon: 'tilde',
	footer_buttons: 'icon',
	trash_button: 'icon',
	size: 'auto',
	text_smoothing: 'system',
	path_visible: true,
	path_place: 'header',
	path_full: true,
	header_style: 'two_lines',
	actions_on_top: false,
	bookmarks_visible: true,
	bookmarks_style: 'pills',
	gallery_icon: 40,
	list_row: 32,
	list_sort: 'folder',
	menu_animation: true,
	menu_shadow: true,
	motion_3d: 'system',
	tips_3d: true,
}

export const explorer_settings = toReactive<ExplorerSettings>(
	useStorage<ExplorerSettings>(EXPLORER_SETTINGS_KEY, { ...EXPLORER_SETTINGS_DEFAULTS }, undefined, { mergeDefaults: true }),
)

/**
 * Before "Automatic" there were only Normal and Large, and the defaults were
 * written to storage, so a stored Normal cannot say whether it was chosen.
 * It becomes Automatic once: a phone then opens large, as nearly everyone
 * on one would pick; anyone may set Normal again and it stays
 */
const SIZE_AUTO_KEY = 'pile_commander_explorer_size_auto'
try {
	if (!localStorage.getItem(SIZE_AUTO_KEY)) {
		if (explorer_settings.size === 'normal') explorer_settings.size = 'auto'
		localStorage.setItem(SIZE_AUTO_KEY, '1')
	}
} catch {
	// No storage: nothing was kept to lift
}

/**
 * A phone: a touch screen whose shorter side is under 640px, so it stays a
 * phone held sideways, and a narrow window on a computer is not one
 */
export function is_phone_screen(coarse_pointer: boolean, screen_size: { width: number; height: number } | null): boolean {
	if (!coarse_pointer || !screen_size) return false
	return Math.min(screen_size.width, screen_size.height) < 640
}

/** What "Automatic" and the other choices come to */
export function large_interface(size: ExplorerSettings['size'] | undefined, phone: boolean): boolean {
	if (size === 'large') return true
	if (size === 'normal') return false
	return phone
}

const coarse_pointer = useMediaQuery('(pointer: coarse)')

/** The interface is large on this device: the `lg` window class, the canvas dock */
export const interface_large = computed(() => large_interface(
	explorer_settings.size,
	is_phone_screen(coarse_pointer.value, typeof screen === 'undefined' ? null : screen),
))

/** Whether the 3D view animates; anything but "on" or "off" follows the system */
export function motion_3d_enabled(setting: ExplorerSettings['motion_3d'] | undefined, reduced_motion: boolean): boolean {
	if (setting === 'on') return true
	if (setting === 'off') return false
	return !reduced_motion
}

/** "Updates": what's new everywhere; the check-for-updates button on the desktop only */
export const SETTINGS_TABS = ['interface', 'ai', 'other', 'updates'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

/** The open tab of the settings page */
export const settings_tab = ref<SettingsTab>('interface')

/**
 * Where the "AI" tab opens: a link elsewhere (the account page's credits)
 * asks for Pile Commander AI, and the settings page takes it once. Only a
 * view: opening it does not make it the source of AI actions
 */
export const settings_ai_view = ref<'pile' | null>(null)

/** The path sits above the folder content */
export const path_in_header = computed(() => explorer_settings.path_visible && explorer_settings.path_place === 'header')

/** The path sits in the top bar, next to the bookmarks */
export const path_on_top = computed(() => explorer_settings.path_visible && explorer_settings.path_place === 'top')

/** Folder actions in the top bar: only when the path is not above the folder */
export const actions_on_top = computed(() => !path_in_header.value && explorer_settings.actions_on_top)
