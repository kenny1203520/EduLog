#!/usr/bin/env node
/**
 * Moves raw Tailwind colour classes onto the semantic tokens in
 * app/src/style.css, so a view follows the light and dark theme.
 *
 *   node scripts/token-codemod.mjs <file> [file...]
 *
 * It first runs the brand rename (emerald-* and teal-* become brand-*, same
 * shade; see scripts/brand-codemod.mjs), then maps by role. gray-* and
 * slate-* are treated alike. Every variant prefix (hover:, md:, group-hover:)
 * and opacity suffix (/50) is kept.
 *
 *   text  900, 800, 950            -> text-ink
 *         700, 600, 500, 400       -> text-ink-muted
 *         brand-500 .. brand-950   -> text-brand-ink
 *   bg    white                    -> bg-surface-raised (white/5 .. white/30 stays:
 *                                     it highlights a coloured element)
 *         50                       -> bg-surface
 *         100                      -> bg-surface-muted
 *         200                      -> bg-line
 *         brand-50                 -> bg-brand-soft
 *         brand-100                -> bg-brand-muted
 *   border, divide, ring
 *         50, 100, 200             -> line
 *         300, 400                 -> line-strong
 *         on <input>, <select> and <textarea>, 50..200 also -> line-strong,
 *         so a field boundary reaches 3:1
 *   placeholder 300..600           -> ink-muted
 *   from-/via-/to-  white, 50      -> surface-raised, surface; brand-50 -> brand-soft
 *
 * Left alone on purpose, and listed under "Check by hand": light text
 * (gray-50..300, brand-50..400) and dark fills (bg-gray-300 and darker).
 * They usually sit on a dark element such as a tooltip, which looks the
 * same in both themes, but a person should confirm it.
 *
 * Idempotent. Files are written only when their content changes.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const V = '((?:[\\w-]+:|\\[[^\\]\\s]+\\]:)*)' // variant prefixes
const OP = '(\\/\\d+)?' // opacity suffix
const END = '(?![\\w-])'
const NEUTRAL = '(?:gray|slate)'

const brandRename = (text) =>
    text.replace(/(?<=[a-z]-)(?:emerald|teal)-(50|100|200|300|400|500|600|700|800|900|950)\b/g, 'brand-$1')

function rule(prefix, colour, replace) {
    const pattern = new RegExp(`(?<![\\w-])${V}${prefix}-${colour}${OP}${END}`, 'g')
    return (text) => text.replace(pattern, (_m, variants, ...rest) => {
        const groups = rest.slice(0, -2)
        const opacity = groups[groups.length - 1] ?? ''
        return `${variants}${replace(...groups)}${opacity}`
    })
}

const TEXT_INK = new Set(['800', '900', '950'])
const TEXT_MUTED = new Set(['400', '500', '600', '700'])
const LINE = new Set(['50', '100', '200'])
const LINE_STRONG = new Set(['300', '400'])
const BORDER = '(border(?:-[trblxyse])?|divide|ring|outline)'

// White at 30% or less is a highlight on a coloured or dark element (a toast
// button, a hero gradient), not a surface: it stays white in both themes.
const isOverlay = (opacity) => opacity !== undefined && Number(opacity.slice(1)) <= 30

const fieldBorders = rule(BORDER, `${NEUTRAL}-(50|100|200|300|400)`, (prefix) => `${prefix}-line-strong`)

const RULES = [
    rule('text', `${NEUTRAL}-(\\d+)`, (shade) =>
        TEXT_INK.has(shade) ? 'text-ink' : TEXT_MUTED.has(shade) ? 'text-ink-muted' : `text-gray-${shade}`),
    rule('text', 'brand-(500|600|700|800|900|950)', () => 'text-brand-ink'),
    rule('placeholder(?::text)?', `${NEUTRAL}-(300|400|500|600)`, () => 'placeholder:text-ink-muted'),
    rule('bg', 'white', (opacity) => (isOverlay(opacity) ? `bg-white` : 'bg-surface-raised')),
    rule('bg', `${NEUTRAL}-(50|100|200)`, (shade) =>
        ({ 50: 'bg-surface', 100: 'bg-surface-muted', 200: 'bg-line' })[shade]),
    rule('bg', 'brand-(50|100)', (shade) => (shade === '50' ? 'bg-brand-soft' : 'bg-brand-muted')),
    rule('(from|via|to)', 'white', (prefix, opacity) => (isOverlay(opacity) ? `${prefix}-white` : `${prefix}-surface-raised`)),
    rule('(from|via|to)', `${NEUTRAL}-50`, (prefix) => `${prefix}-surface`),
    rule('(from|via|to)', 'brand-50', (prefix) => `${prefix}-brand-soft`),
    rule(BORDER, `${NEUTRAL}-(\\d+)`, (prefix, shade) =>
        LINE.has(shade) ? `${prefix}-line` : LINE_STRONG.has(shade) ? `${prefix}-line-strong` : `${prefix}-gray-${shade}`),
]

// Opening tags of text fields; attribute values may contain ">".
const FIELD_TAG = /<(?:input|select|textarea)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g

const CHECKS = [
    [new RegExp(`(?<![\\w-])${V}text-${NEUTRAL}-(50|100|200|300)${END}`, 'g'), 'light text: fine on a dark element, too faint on a surface'],
    [new RegExp(`(?<![\\w-])${V}text-brand-(50|100|200|300|400)${END}`, 'g'), 'light brand text: fine on a dark element, too faint on a surface'],
    [new RegExp(`(?<![\\w-])${V}bg-${NEUTRAL}-(300|400|500|600|700|800|900|950)${END}`, 'g'), 'dark fill: stays the same in dark mode'],
]

export function migrate(source) {
    let text = brandRename(source)
    text = text.replace(FIELD_TAG, (tag) => fieldBorders(tag))
    for (const apply of RULES) text = apply(text)
    return text
}

const files = process.argv.slice(2)
if (files.length === 0) {
    console.error('usage: node scripts/token-codemod.mjs <file> [file...]')
    process.exit(2)
}

let changed = 0
const warnings = []
for (const file of files) {
    const before = readFileSync(file, 'utf8')
    const after = migrate(before)
    if (after !== before) {
        writeFileSync(file, after)
        changed += 1
    }
    after.split('\n').forEach((line, index) => {
        for (const [pattern, note] of CHECKS) {
            for (const match of line.matchAll(pattern)) warnings.push(`${file}:${index + 1}  ${match[0]}  ${note}`)
        }
    })
}

console.log(`${changed} of ${files.length} file(s) changed`)
if (warnings.length) {
    console.log(`\nCheck by hand (${warnings.length}):`)
    for (const warning of warnings) console.log(`  ${warning}`)
}
