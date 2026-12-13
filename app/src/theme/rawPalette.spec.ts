import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Raw Tailwind palette classes (bg-white, bg-red-50, text-gray-700...) do not
 * change with the theme, so a "bg-white" card stays white on a dark page. The
 * semantic tokens in style.css do. This ratchet counts the raw classes per
 * file: a file may not gain any, and when one loses some the baseline has to be
 * rewritten (UPDATE_RAW_PALETTE=1 npx vitest run src/theme/rawPalette.spec.ts),
 * so the list only shrinks until it is empty.
 *
 * Not counted: text-white and *-black (used on brand and accent fills), brand-*
 * (the same in both themes), and anything under src/**\/*.spec.ts.
 */
const root = join(process.cwd(), 'src')
const baselineFile = join(root, 'theme', 'rawPalette.baseline.json')
const palette = 'gray|slate|zinc|neutral|stone|red|rose|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink'
const raw = new RegExp(`(?<![\\w-])(?:bg|text|border|ring|divide|from|to|via|fill|stroke|placeholder|outline|decoration|accent|caret|shadow)-(?:(?:${palette})-\\d{2,3}|white)(?![\\w-])`, 'g')

function files(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) return files(path)
        return /\.(vue|css)$/.test(name) ? [path] : []
    })
}

function count(): Record<string, number> {
    const found: Record<string, number> = {}
    for (const path of files(root)) {
        const matches = readFileSync(path, 'utf8').match(raw)
        if (matches?.length) found[relative(root, path).split(sep).join('/')] = matches.length
    }
    return Object.fromEntries(Object.entries(found).sort())
}

describe('raw palette classes', () => {
    it('only go down', () => {
        const now = count()
        if (process.env.UPDATE_RAW_PALETTE) {
            writeFileSync(baselineFile, JSON.stringify(now, null, 2) + '\n')
            return
        }
        const baseline: Record<string, number> = JSON.parse(readFileSync(baselineFile, 'utf8'))
        const grew = Object.entries(now).filter(([file, n]) => n > (baseline[file] ?? 0)).map(([file, n]) => `${file}: ${n} (baseline ${baseline[file] ?? 0})`)
        const shrank = Object.entries(baseline).filter(([file, n]) => (now[file] ?? 0) < n).map(([file, n]) => `${file}: ${now[file] ?? 0} (baseline ${n})`)
        expect(grew, 'use a semantic token from style.css instead of a raw palette class').toEqual([])
        expect(shrank, 'fewer raw classes: rewrite the baseline with UPDATE_RAW_PALETTE=1').toEqual([])
    })
})
