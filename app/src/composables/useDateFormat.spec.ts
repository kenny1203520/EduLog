import { reactive } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { DATE, useDateFormat } from './useDateFormat'

const preferences = reactive({ locale: 'en', timeZone: 'Asia/Taipei' })
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => preferences }))

describe('useDateFormat', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Taipei.
    const instant = '2026-12-31T23:30:00Z'

    it("shows a timestamp in the user's time zone and language, not the browser's", () => {
        const { formatInstant } = useDateFormat()
        expect(formatInstant(instant, DATE)).toBe('Jan 1, 2027')

        preferences.timeZone = 'America/New_York'
        expect(formatInstant(instant, DATE)).toBe('Dec 31, 2026')

        preferences.locale = 'zh-TW'
        expect(formatInstant(instant, DATE)).toBe('2026年12月31日')
        preferences.locale = 'en'
        preferences.timeZone = 'Asia/Taipei'
    })

    it('returns the placeholder for a missing or invalid value', () => {
        const { formatInstant } = useDateFormat()
        expect(formatInstant(null)).toBe('-')
        expect(formatInstant('not a date')).toBe('-')
        expect(formatInstant(undefined, DATE, '')).toBe('')
    })

    it('falls back to the browser time zone for an unknown stored zone', () => {
        const { formatInstant } = useDateFormat()
        preferences.timeZone = 'Not/AZone'
        expect(formatInstant(instant, DATE)).toMatch(/2026|2027/)
        preferences.timeZone = 'Asia/Taipei'
    })
})
