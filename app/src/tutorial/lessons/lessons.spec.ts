import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import zhTour from '@/locales/zh-TW/tour.json'
import enTour from '@/locales/en/tour.json'
import { LESSONS } from './index'

const SRC = resolve(__dirname, '../..')

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return path.endsWith('.vue') ? [path] : []
  })
}

const sources = vueFiles(SRC).map(path => readFileSync(path, 'utf8'))
const routerSource = readFileSync(join(SRC, 'router/index.ts'), 'utf8')

function lookup(tree: unknown, key: string) {
  return key.replace(/^tour\./, '').split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], tree)
}

describe('tutorial lessons', () => {
  it('have unique ids', () => {
    expect(new Set(LESSONS.map(item => item.id)).size).toBe(LESSONS.length)
  })

  it.each(LESSONS.flatMap(item => item.steps.flatMap(step => 'anchor' in step && step.anchor ? [[item.id, step.anchor]] : [])))(
    '%s points at data-tour="%s", which exists exactly once in the app',
    (_id, anchor) => {
      const count = sources.reduce((total, source) => total + source.split(`data-tour="${anchor}"`).length - 1, 0)
      expect(count).toBe(1)
    },
  )

  it.each(LESSONS.map(item => [item.id, item]))('%s has text in every language', (_id, item) => {
    const keys = [item.titleKey, item.summaryKey, ...item.steps.flatMap(step => [step.titleKey, step.bodyKey])]
    for (const key of keys) {
      expect(typeof lookup(zhTour, key), `zh-TW ${key}`).toBe('string')
      expect(typeof lookup(enTour, key), `en ${key}`).toBe('string')
    }
  })

  it.each(LESSONS.map(item => [item.id, item]))('%s starts and ends on routes that exist', (_id, item) => {
    const names = [
      (item.start as { name?: string }).name,
      item.pageRoute,
      ...item.steps.flatMap(step => step.kind === 'action' && step.until.on === 'route' ? [step.until.name] : []),
    ].filter(Boolean)
    for (const name of names) expect(routerSource).toContain(`name: '${name}'`)
  })
})
