import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, parseTheme } from './theme'

function head() {
    document.documentElement.removeAttribute('data-theme')
    document.head.innerHTML = [
        '<meta name="color-scheme" content="light dark">',
        '<meta name="theme-color" content="#0F766E" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#042F2E" media="(prefers-color-scheme: dark)">',
    ].join('')
}
const themeColors = () => [...document.querySelectorAll('meta[name="theme-color"]')].map(meta => meta.getAttribute('content'))

describe('parseTheme', () => {
    it('keeps the two pinned values and treats anything else as auto', () => {
        expect(parseTheme('light')).toBe('light')
        expect(parseTheme('dark')).toBe('dark')
        for (const value of ['auto', 'system', '', null, undefined, 3, 'Dark']) expect(parseTheme(value)).toBe('auto')
    })
})

describe('applyTheme', () => {
    beforeEach(head)

    it('pins dark: data-theme, color-scheme and both browser chrome colours', () => {
        applyTheme('dark')
        expect(document.documentElement.dataset.theme).toBe('dark')
        expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark')
        expect(themeColors()).toEqual(['#042F2E', '#042F2E'])
    })

    it('pins light', () => {
        applyTheme('light')
        expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light')
        expect(themeColors()).toEqual(['#0F766E', '#0F766E'])
    })

    it('returns to the system: light dark, and each chrome colour back to its own media query', () => {
        applyTheme('dark')
        applyTheme('auto')
        expect(document.documentElement.dataset.theme).toBe('auto')
        expect(document.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('light dark')
        expect(themeColors()).toEqual(['#0F766E', '#042F2E'])
    })
})
