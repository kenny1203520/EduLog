import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, parseTheme } from './theme'

const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8').replace(/\r\n/g, '\n')

function freshHead() {
    document.documentElement.removeAttribute('data-theme')
    document.head.innerHTML = [
        '<meta name="color-scheme" content="light dark">',
        '<meta name="theme-color" content="#0F766E" media="(prefers-color-scheme: light)">',
        '<meta name="theme-color" content="#042F2E" media="(prefers-color-scheme: dark)">',
    ].join('')
}
const snapshot = () => ({
    theme: document.documentElement.getAttribute('data-theme') ?? 'auto',
    scheme: document.querySelector('meta[name="color-scheme"]')?.getAttribute('content'),
    chrome: [...document.querySelectorAll('meta[name="theme-color"]')].map(meta => meta.getAttribute('content')),
})

describe('public/theme-init.js', () => {
    const script = read('public/theme-init.js')
    beforeEach(() => localStorage.clear())

    // The page runs this file before the app, so it has to leave <html> exactly as applyTheme() would.
    it.each(['light', 'dark', 'auto', 'bogus', null])('leaves the page as applyTheme does for stored %s', (stored) => {
        freshHead()
        if (stored !== null) localStorage.setItem('theme', stored)
        ;(0, eval)(script)
        const fromScript = snapshot()

        freshHead()
        applyTheme(parseTheme(stored))
        expect(fromScript).toEqual(snapshot())
    })

    it('does not throw when storage is blocked', () => {
        freshHead()
        const original = Storage.prototype.getItem
        Storage.prototype.getItem = () => { throw new Error('blocked') }
        try { expect(() => (0, eval)(script)).not.toThrow() } finally { Storage.prototype.getItem = original }
    })

    it('is loaded by index.html as a plain script from the same origin (the CSP forbids inline scripts)', () => {
        const html = read('index.html')
        expect(html).toContain('<script src="/theme-init.js"></script>')
        expect(html).toContain('<html lang="zh-TW" data-theme="auto">')
    })
})

describe('style.css theme blocks', () => {
    const css = read('src/style.css')
    /** The declarations of `selector` inside the at-rule that starts with `atRule`. */
    const lists = (atRule: string, selector: string) => {
        const start = css.indexOf(atRule)
        expect(start, atRule + ' exists').toBeGreaterThan(-1)
        const at = css.indexOf(selector, start)
        const open = css.indexOf('{', at)
        const body = css.slice(open + 1, css.indexOf('}', open))
        return body.split(';').map(line => line.trim()).filter(Boolean)
    }
    const autoOnDarkSystem = () => lists('@media screen and (prefers-color-scheme: dark)', '[data-theme="auto"]')
    const pinnedDark = () => lists('@media screen {', '[data-theme="dark"]')

    it('gives pinned dark exactly the values "auto" gets on a dark system', () => {
        expect(pinnedDark()).toEqual(autoOnDarkSystem())
        expect(autoOnDarkSystem().length).toBeGreaterThanOrEqual(12)
    })

    it('overrides every semantic colour the light theme defines', () => {
        const start = css.indexOf('/* Semantic, light values. */')
        const light = css.slice(start, css.indexOf('}', start))
        const defined = [...light.matchAll(/(--color-[a-z-]+):/g)].map(match => match[1])
        const pinned = pinnedDark().map(line => line.split(':')[0].trim())
        expect(defined.length).toBeGreaterThanOrEqual(12)
        for (const name of defined) expect(pinned, name).toContain(name)
    })

    it('sets color-scheme for all three themes on <html>', () => {
        expect(css).toContain('[data-theme="auto"] { color-scheme: light dark; }')
        expect(css).toContain('[data-theme="light"] { color-scheme: light; }')
        expect(css).toContain('[data-theme="dark"] { color-scheme: dark; }')
    })

    it('never sets data-theme on inner elements, which would override the visitor', () => {
        for (const file of ['src/views/LandingView.vue', 'src/views/LoginView.vue', 'src/views/NotFoundView.vue', 'src/components/site/LegalPage.vue']) {
            expect(read(file), file).not.toContain('data-theme')
        }
    })
})
