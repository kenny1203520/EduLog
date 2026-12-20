import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const declarations = body => body.split(';').map(line => line.trim()).filter(line => line.startsWith('--'))
function block(css, selector, from = 0) {
  const at = css.indexOf(selector, from)
  assert.ok(at > -1, `${selector} exists`)
  const open = css.indexOf('{', at)
  return css.slice(open + 1, css.indexOf('}', open))
}
const dark = read('styles/edulog-tokens-dark.css')
const pinned = declarations(block(dark, ':root[data-edulog-theme="dark"]'))
const auto = declarations(block(dark, ':root[data-edulog-theme="auto"]', dark.indexOf('@media (prefers-color-scheme: dark)')))
const value = (list, name) => list.find(line => line.startsWith(`${name}:`))?.split(':')[1].trim()

test('pinned dark and "auto" on a dark system get exactly the same values', () => {
  assert.deepEqual(auto, pinned)
})

test('every colour and shadow token of the light theme has a dark value', () => {
  const light = read('styles/edulog-tokens.css')
  const colours = [...light.matchAll(/(--edulog-[a-z-]+):\s*(#[0-9a-f]{3,8}|0 [^;]*#[0-9a-f]+)\s*;/gi)].map(match => match[1])
  assert.ok(colours.length > 30)
  for (const name of colours) assert.ok(value(pinned, name), `${name} has a dark value`)
})

test('the dark tokens are only for EduLog pages, never for teaching-site content scripts', () => {
  assert.equal(read('manifest.json').includes('edulog-tokens-dark.css'), false)
  for (const page of ['popup/popup.html', 'sidepanel/panel.html', 'workspace/workspace.html']) {
    const html = read(page)
    assert.ok(html.includes('../styles/edulog-tokens-dark.css'), `${page} loads the dark tokens`)
    assert.ok(html.indexOf('../shared/theme.js') < html.indexOf('<body'), `${page} applies the theme in <head>`)
  }
})

// WCAG 2.x contrast of the dark pairs that carry text.
const luminance = hex => {
  const [r, g, b] = hex.replace('#', '').match(/../g).map(part => parseInt(part, 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
test('dark text pairs reach 4.5:1', () => {
  const v = name => value(pinned, `--edulog-${name}`)
  const pairs = [
    ['text-strong', 'surface'], ['text', 'surface'], ['text-secondary', 'surface'], ['text-muted', 'surface'], ['text-subtle', 'surface'],
    ['text-muted', 'surface-muted'], ['text-muted', 'canvas'], ['primary', 'surface'], ['primary', 'primary-soft'],
    ['text-on-primary', 'primary'], ['text-on-primary', 'primary-bright'],
    ['status-ok-text', 'status-ok-soft'], ['status-warn-text', 'status-warn-soft'], ['status-notice-text', 'status-notice-soft'],
    ['status-danger-text', 'status-danger-soft'], ['status-info-text', 'status-info-soft'], ['status-neutral-text', 'status-neutral-soft'],
    ['surface', 'status-ok'], ['surface', 'status-danger'], ['surface', 'status-warn'],
  ]
  for (const [fg, bg] of pairs) assert.ok(contrast(v(fg), v(bg)) >= 4.5, `${fg} on ${bg}: ${contrast(v(fg), v(bg)).toFixed(2)}`)
})

function page({ mirrored = null, stored } = {}) {
  const local = new Map(mirrored ? [['edulogTheme', mirrored]] : [])
  const storage = stored === undefined ? {} : { edulogTheme: stored }
  const listeners = []
  const root = { dataset: {} }
  const chrome = { storage: {
    local: { get: async () => ({ ...storage }), set: async items => { Object.assign(storage, items); for (const fn of listeners) fn(Object.fromEntries(Object.entries(items).map(([k, v]) => [k, { newValue: v }])), 'local') } },
    onChanged: { addListener: fn => listeners.push(fn) },
  } }
  const context = vm.createContext({ chrome, document: { documentElement: root }, localStorage: { getItem: key => local.get(key) ?? null, setItem: (key, v) => local.set(key, String(v)) } })
  vm.runInContext(read('shared/theme.js'), context)
  return { theme: context.edulogTheme, root, local, storage }
}
const settle = () => new Promise(resolve => setImmediate(resolve))

test('the first paint uses the mirrored choice, then follows chrome.storage', async () => {
  const p = page({ mirrored: 'dark', stored: 'light' })
  assert.equal(p.root.dataset.edulogTheme, 'dark')
  await settle()
  assert.equal(p.root.dataset.edulogTheme, 'light')
  assert.equal(p.local.get('edulogTheme'), 'light')
})

test('an unknown value means auto, and saving is bounded and shared', async () => {
  const p = page({ mirrored: 'sepia' })
  assert.equal(p.root.dataset.edulogTheme, 'auto')
  const seen = []
  p.theme.subscribe(value => seen.push(value))
  await p.theme.save('dark')
  assert.equal(p.storage.edulogTheme, 'dark')
  await p.theme.save('neon')
  assert.equal(p.storage.edulogTheme, 'auto')
  assert.deepEqual(seen, ['dark', 'auto'])
})
