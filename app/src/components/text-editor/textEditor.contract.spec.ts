import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/components/text-editor/textEditor.css'), 'utf8')
const style = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf8')

describe('text editor theming', () => {
    it('takes its colours from the theme tokens, so it follows light and dark', () => {
        // One fixed colour is allowed: the label on a collaborator's own colour.
        const literals = css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []
        expect(literals).toEqual(['#0f172a'])
    })

    it('uses only tokens that exist', () => {
        const used = new Set([...css.matchAll(/var\((--color-[a-z-]+)\)/g)].map(match => match[1]))
        for (const name of used) expect(style, name).toContain(name + ':')
    })
})

describe('status tokens', () => {
    const names = ['success', 'warning', 'info', 'danger'].map(kind => `--color-${kind}-soft`)
    it('are defined for light, auto-on-dark, pinned dark and forced colours', () => {
        for (const name of [...names, '--color-success-ink', '--color-warning-ink', '--color-info-ink']) {
            expect(style.split(name + ':').length - 1, name).toBe(4)
        }
    })
})
