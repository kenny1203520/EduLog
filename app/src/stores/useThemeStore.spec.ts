import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { resetPreferenceStorageForTests } from '@/consent/preferenceStorage'
import { CONSENT_STORAGE_KEY } from '@/consent/storageRegistry'
import { legalVersion } from '@/config/siteConfig'
import { useThemeStore } from './useThemeStore'

function reset(consent?: { functional: boolean }) {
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
