import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Raw Tailwind palette classes (bg-white, bg-red-50, text-gray-700...) do not
 * change with the theme, so a "bg-white" card stays white on a dark page. The
 * semantic tokens in style.css do; docs/design/web-brand-migration.md maps
 * each raw class to its token. No .vue or .css file under src may use one.
 *
 * Not counted: text-white (white text on a solid fill such as bg-accent or
 * bg-danger-fill), *-black, and brand-* (the same in both themes).
 */
const root = join(process.cwd(), 'src')
const palette = 'gray|slate|zinc|neutral|stone|red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink'
const raw = new RegExp(`(?<![\\w-])(?:(?:bg|text|border|ring|divide|from|to|via|fill|stroke|placeholder|outline|decoration|accent|caret|shadow)-(?:${palette})-\\d{2,3}|(?:bg|border|ring|divide|from|to|via|fill|stroke|placeholder|outline|decoration|accent|caret|shadow)-white)(?![\\w-])`, 'g')

function files(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) return files(path)
        return /\.(vue|css)$/.test(name) ? [path] : []
    })
}

describe('raw palette classes', () => {
    it('are not used', () => {
        const found = files(root).flatMap(path => {
            const matches = readFileSync(path, 'utf8').match(raw)
            return matches ? [`${relative(root, path).split(sep).join('/')}: ${[...new Set(matches)].join(' ')}`] : []
        })
        expect(found, 'use a semantic token from style.css instead of a raw palette class').toEqual([])
    })

    it('still catches a raw class', () => {
        expect('class="bg-white text-gray-700 hover:border-red-200/50"'.match(raw)).toEqual(['bg-white', 'text-gray-700', 'border-red-200'])
        expect('class="bg-accent text-white"'.match(raw)).toBeNull()
    })
})
