import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { legalVersion } from '@/config/siteConfig'
import en from '@/locales/en'
import zhTW from '@/locales/zh-TW'
import { preferenceStorage, resetPreferenceStorageForTests } from './preferenceStorage'
import { CONSENT_STORAGE_KEY, functionalStorageKeys, storageRegistry } from './storageRegistry'
import { useConsentStore } from './useConsentStore'

const data = new Map<string, string>()
const storage: Storage = {
    get length() { return data.size },
    clear() { data.clear() },
    getItem(key) { return data.get(key) ?? null },
    key(index) { return [...data.keys()][index] ?? null },
    removeItem(key) { data.delete(key) },
    setItem(key, value) { data.set(key, String(value)) },
}

const storedFunctionalKeys = () => [...data.keys()].filter(key => functionalStorageKeys.has(key)).sort()
const record = (functional: boolean, version = legalVersion()) =>
    JSON.stringify({ version, functional, decidedAt: '2026-12-10T00:00:00.000Z' })

/** A fresh page load: new Pinia, adapter re-reads the consent record. */
function reload() {
    setActivePinia(createPinia())
    resetPreferenceStorageForTests()
    return useConsentStore()
}

describe('cookie and storage consent', () => {
    beforeEach(() => {
        Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
        data.clear()
    })

    it('asks first and writes no preference to localStorage before a decision', () => {
        const consent = reload()
        expect(consent.decided).toBe(false)
        preferenceStorage.setItem('locale', 'en')
        expect(preferenceStorage.getItem('locale')).toBe('en')
        expect(storedFunctionalKeys()).toEqual([])
    })

    it('keeps preferences in memory only after "Necessary only"', () => {
        reload().necessaryOnly()
        preferenceStorage.setItem('locale', 'en')
        preferenceStorage.setItem('edulog.panelUi', '{}')
        expect(preferenceStorage.getItem('locale')).toBe('en')
        expect(storedFunctionalKeys()).toEqual([])

        const next = reload()
        expect(next.decided).toBe(true)
        expect(next.functional).toBe(false)
        expect(preferenceStorage.getItem('locale')).toBeNull()
    })

    it('remembers preferences across page loads after "Accept all"', () => {
        reload().acceptAll()
        preferenceStorage.setItem('locale', 'en')
        preferenceStorage.setItem('timeZone', 'Asia/Tokyo')
        expect(storedFunctionalKeys()).toEqual(['locale', 'timeZone'])

        expect(reload().functional).toBe(true)
        expect(preferenceStorage.getItem('timeZone')).toBe('Asia/Tokyo')
    })

    it('saves what was chosen before accepting', () => {
        reload()
        preferenceStorage.setItem('globalFontScale', '120')
        useConsentStore().acceptAll()
        expect(data.get('globalFontScale')).toBe('120')
    })

    it('removes stored preferences on withdrawal but keeps them for this page', () => {
        const consent = reload()
        consent.acceptAll()
        preferenceStorage.setItem('locale', 'en')
        data.set('editorFontScale', '130') // left by an earlier visit

        consent.save({ functional: false })

        expect(storedFunctionalKeys()).toEqual([])
        expect(preferenceStorage.getItem('locale')).toBe('en')
        expect(preferenceStorage.getItem('editorFontScale')).toBe('130')
        expect(data.has(CONSENT_STORAGE_KEY)).toBe(true)
    })

    it('clears functional keys an older build left behind when the visitor refused', () => {
        data.set(CONSENT_STORAGE_KEY, record(false))
        data.set('locale', 'en')
        reload()
        expect(preferenceStorage.getItem('locale')).toBe('en')
        expect(storedFunctionalKeys()).toEqual([])
    })

    it('asks again when the policy version changed', () => {
        data.set(CONSENT_STORAGE_KEY, record(true, '2000-01-01'))
        const consent = reload()
        expect(consent.decided).toBe(false)
        expect(consent.functional).toBe(false)
    })

    it('treats an unreadable record as no decision', () => {
        data.set(CONSENT_STORAGE_KEY, '{not json')
        expect(reload().decided).toBe(false)
    })

    it('closes the settings dialog once a choice is saved', () => {
        const consent = reload()
        consent.openSettings()
        expect(consent.settingsOpen).toBe(true)
        consent.save({ functional: true })
        expect(consent.settingsOpen).toBe(false)
    })

    it('describes every registry entry in both languages', () => {
        const missing: string[] = []
        for (const [locale, messages] of Object.entries({ en, 'zh-TW': zhTW })) {
            const text = messages.consent as { storage?: Record<string, Record<string, unknown>>, kind?: Record<string, unknown> }
            const storageText = text.storage ?? {}
            for (const entry of storageRegistry) {
                if (typeof text.kind?.[entry.kind] !== 'string') missing.push(`${locale}: consent.kind.${entry.kind}`)
                for (const field of ['purpose', 'lifetime']) {
                    if (typeof storageText[entry.id]?.[field] !== 'string') missing.push(`${locale}: consent.storage.${entry.id}.${field}`)
                }
            }
        }
        expect(missing).toEqual([])
    })
})
