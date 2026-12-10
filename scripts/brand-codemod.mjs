#!/usr/bin/env node
/**
 * Moves Tailwind emerald/teal utility classes onto the brand-* tokens
 * defined in app/src/style.css.
 *
 *   node scripts/brand-codemod.mjs <file> [file...]
 *
 * Mapping (shade numbers are kept; brand-* is the teal scale):
 *
 *   emerald-50 .. emerald-950  ->  brand-50 .. brand-950
 *   teal-50    .. teal-950     ->  brand-50 .. brand-950
 *
 * Every utility prefix and variant is covered (bg-, text-, border-, ring-,
 * from-/via-/to-, shadow-, outline-, fill-, stroke-, hover:, focus:, /opacity).
 * Against white, each teal shade is within 3% of the emerald shade it
 * replaces (600: 3.77 -> 3.74, 700: 5.48 -> 5.47, 900: 9.72 -> 9.48), so the
 * swap keeps today's contrast.
 *
 * The codemod only renames. Rerunning it changes nothing. It also prints, on
 * every run, the classes a person should check by hand, because the brand
 * scale does not meet text contrast on light surfaces at these shades:
 *
 *   text-brand-50..600       small text on a light surface: teal-600 on white
 *                            is 3.74:1, below 4.5:1. Use text-brand-ink.
 *   bg-brand-300..600        white text on it fails (white on brand-600 is
 *                            3.74:1). Use bg-brand-700 or bg-accent.
 *
 * Files written only when their content changes.
 */
import { readFileSync, writeFileSync } from 'node:fs'

const SHADES = '50|100|200|300|400|500|600|700|800|900|950'
const RENAME = new RegExp(`(?<=[a-z]-)(?:emerald|teal)-(${SHADES})\\b`, 'g')
const CHECKS = [
    {
        pattern: new RegExp(`(?<![\\w-])(?:[\\w-]+:)*text-brand-(50|100|200|300|400|500|600)\\b`, 'g'),
        note: 'small text may fall below 4.5:1 on a light surface; prefer text-brand-ink',
    },
    {
        pattern: new RegExp(`(?<![\\w-])(?:[\\w-]+:)*bg-brand-(300|400|500|600)\\b(?!\\/)`, 'g'),
        note: 'white text on this background is below 4.5:1; prefer bg-brand-700 or bg-accent',
    },
]

const files = process.argv.slice(2)
if (files.length === 0) {
    console.error('usage: node scripts/brand-codemod.mjs <file> [file...]')
    process.exit(2)
}

let changed = 0
const warnings = []
for (const file of files) {
    const before = readFileSync(file, 'utf8')
    const after = before.replace(RENAME, 'brand-$1')
    if (after !== before) {
        writeFileSync(file, after)
        changed += 1
        console.log(`updated ${file}`)
    }
    after.split('\n').forEach((line, index) => {
        for (const { pattern, note } of CHECKS) {
            for (const match of line.matchAll(pattern)) warnings.push(`${file}:${index + 1}  ${match[0]}  ${note}`)
        }
    })
}

console.log(`${changed} of ${files.length} file(s) changed`)
if (warnings.length) {
    console.log(`\nCheck by hand (${warnings.length}):`)
    for (const warning of warnings) console.log(`  ${warning}`)
}
