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

/** Keys the latest get_my_teaching_capabilities returns; any other key always reads as missing in the app. */
function summaryKeys() {
  const dir = resolve(SRC, '../../supabase/migrations')
  const latest = readdirSync(dir).filter(name => name.endsWith('.sql')).sort()
    .map(name => readFileSync(join(dir, name), 'utf8'))
    .filter(sql => /CREATE (OR REPLACE )?FUNCTION public\.get_my_teaching_capabilities\b/i.test(sql)).at(-1) ?? ''
  const list = latest.match(/v_keys text\[\] := ARRAY\[([\s\S]*?)\]/)?.[1] ?? ''
  return new Set([...list.matchAll(/'([^']+)'/g)].map(match => match[1]))
}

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

  it.each(LESSONS.map(item => [item.id, item]))('%s only requires permissions the capability summary reports', (_id, item) => {
    const keys = summaryKeys()
    expect(keys.size).toBeGreaterThan(0)
    for (const key of [...item.requires, ...(item.requiresPlatform ?? [])]) expect(keys, key).toContain(key)
  })

  it.each(LESSONS.map(item => [item.id, item]))('%s starts and ends on routes that exist', (_id, item) => {
    for (const name of routesOf(item)) expect(routerSource).toContain(`name: '${name}'`)
  })

  it.each(LESSONS.map(item => [item.id, item]))('%s requires the page permission of every route it visits', (_id, item) => {
    for (const name of routesOf(item)) {
      const capability = routeCapability(name)
      if (capability) expect(item.requires, `route ${name}`).toContain(capability)
    }
  })
})

function routesOf(item: (typeof LESSONS)[number]) {
  return [
    (item.start as { name?: string }).name,
    item.pageRoute,
    ...item.steps.flatMap(step => step.kind === 'action' && step.until.on === 'route' ? [step.until.name] : []),
  ].filter((name): name is string => Boolean(name))
}

/** The route's `meta.capability`, read from the router source (route blocks list name, component, then meta). */
function routeCapability(name: string) {
  const block = routerSource.match(new RegExp(`name: '${name}',[\\s\\S]*?meta: \\{([^}]*)\\}`))?.[1] ?? ''
  return block.match(/capability: '([^']+)'/)?.[1] ?? null
}
