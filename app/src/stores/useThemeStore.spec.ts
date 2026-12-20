import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { resetPreferenceStorageForTests } from '@/consent/preferenceStorage'
import { CONSENT_STORAGE_KEY } from '@/consent/storageRegistry'
import { legalVersion } from '@/config/siteConfig'
import { useThemeStore } from './useThemeStore'

const panel = vi.hoisted(() => ({ origin: null as string | null }))
vi.mock('@/composables/useExtensionPanel', () => ({ extensionPanelOrigin: () => panel.origin, inExtensionPanel: () => panel.origin !== null }))

function reset(consent?: { functional: boolean }) {
    panel.origin = null
    window.history.replaceState(null, '', '/')
    localStorage.clear()
    if (consent) localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({ version: legalVersion(), functional: consent.functional, decidedAt: '2026-12-13T00:00:00.000Z' }))
    resetPreferenceStorageForTests()
    document.documentElement.removeAttribute('data-theme')
    document.head.innerHTML = '<meta name="color-scheme" content="light dark">'
    setActivePinia(createPinia())
}

describe('useThemeStore', () => {
    beforeEach(() => reset())

    it('starts on auto and marks <html>', () => {
        const store = useThemeStore()
        expect(store.theme).toBe('auto')
        expect(document.documentElement.dataset.theme).toBe('auto')
    })

    it('starts from a stored choice', () => {
        localStorage.setItem('theme', 'dark')
        const store = useThemeStore()
        expect(store.theme).toBe('dark')
        expect(document.documentElement.dataset.theme).toBe('dark')
    })

    it('ignores a stale or invalid stored value', () => {
        localStorage.setItem('theme', 'sepia')
        expect(useThemeStore().theme).toBe('auto')
    })

    it('applies a change at once and keeps it when functional storage is allowed', async () => {
        reset({ functional: true })
        const store = useThemeStore()
        store.setTheme('dark')
        await nextTick()
        expect(document.documentElement.dataset.theme).toBe('dark')
        expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark')
        expect(localStorage.getItem('theme')).toBe('dark')
    })

    it('keeps the choice in memory only when functional storage is refused', async () => {
        reset({ functional: false })
        const store = useThemeStore()
        store.setTheme('light')
        await nextTick()
        expect(document.documentElement.dataset.theme).toBe('light')
        expect(localStorage.getItem('theme')).toBeNull()
    })

    it('turns an invalid value into auto', async () => {
        const store = useThemeStore()
        store.setTheme('dark')
        store.setTheme('neon')
        expect(store.theme).toBe('auto')
    })

    it('follows a change made in another tab', async () => {
        const store = useThemeStore()
        window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'dark' }))
        await nextTick()
        expect(store.theme).toBe('dark')
        window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: null }))
        await nextTick()
        expect(store.theme).toBe('auto')
    })
})

describe('useThemeStore in the extension side panel', () => {
    const EXTENSION = 'chrome-extension://' + 'a'.repeat(32)
    beforeEach(() => {
        reset({ functional: true })
        localStorage.setItem('theme', 'light')
        panel.origin = EXTENSION
    })

    it('applies the theme the panel sent and stores nothing', async () => {
        window.history.replaceState(null, '', '/reports?panel_theme=dark')
        const store = useThemeStore()
        expect(store.managedByExtension).toBe(true)
        expect(store.theme).toBe('dark')
        await nextTick()
        expect(localStorage.getItem('theme')).toBe('light')
    })

    it('follows a change from the panel page only', async () => {
        window.history.replaceState(null, '', '/reports?panel_theme=auto')
        const store = useThemeStore()
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'edulog:theme', theme: 'dark' }, origin: 'https://evil.example', source: window.parent }))
        expect(store.theme).toBe('auto')
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'edulog:theme', theme: 'dark' }, origin: EXTENSION, source: window.parent }))
        expect(store.theme).toBe('dark')
        window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'light' }))
        expect(store.theme).toBe('dark')
    })

    it('falls back to the stored choice when an older extension sends none', () => {
        expect(useThemeStore().managedByExtension).toBe(false)
        expect(useThemeStore().theme).toBe('light')
    })
})
