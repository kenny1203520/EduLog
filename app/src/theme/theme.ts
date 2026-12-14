/**
 * The visitor's colour theme. "auto" follows the operating system; "light" and
 * "dark" pin one. The choice lives on <html data-theme> (style.css picks the
 * colour values from it) and in functional storage under THEME_STORAGE_KEY.
 *
 * app/public/theme-init.js repeats the pinned-theme part of applyTheme() so the
 * first paint is already right; theme.contract.spec.ts keeps the two in step.
 */
import { extensionPanelOrigin } from '@/composables/useExtensionPanel'

export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]
export const THEME_STORAGE_KEY = 'theme'
/** Set by the extension's side panel on the URL it frames (extension/sidepanel/panel.js). */
export const PANEL_THEME_PARAM = 'panel_theme'

/** Anything but a known pinned value means "auto", so a stale value never breaks the page. */
export function parseTheme(value: unknown): Theme {
    return value === 'light' || value === 'dark' ? value : 'auto'
}

/**
 * In the extension's side panel the theme is the extension's own setting: the framed page's
 * storage is partitioned under the extension, so the website choice is not readable there.
 * null outside the panel, or when an older extension sent none.
 */
export function panelTheme(win: Window = window): Theme | null {
    if (!extensionPanelOrigin()) return null
    const value = new URLSearchParams(win.location.search).get(PANEL_THEME_PARAM)
    return value === null ? null : parseTheme(value)
}

/** Browser chrome colours: the same teal as index.html's theme-color metas. */
const CHROME_COLOR = { light: '#0F766E', dark: '#042F2E' } as const

export function applyTheme(theme: Theme, doc: Document = document) {
    doc.documentElement.dataset.theme = theme
    const scheme = doc.querySelector('meta[name="color-scheme"]')
    if (scheme) scheme.setAttribute('content', theme === 'auto' ? 'light dark' : theme)
    // With "auto" each meta keeps the colour for its own media query; a pinned theme wins over the OS.
    for (const meta of doc.querySelectorAll('meta[name="theme-color"]')) {
        const own = (meta.getAttribute('media') || '').includes('dark') ? 'dark' : 'light'
        meta.setAttribute('content', CHROME_COLOR[theme === 'auto' ? own : theme])
    }
}
