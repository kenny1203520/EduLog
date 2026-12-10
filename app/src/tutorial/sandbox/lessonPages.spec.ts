import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, RouterView, type RouteLocationRaw, type RouteRecordRaw } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import Toast from 'vue-toastification'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import i18n from '@/i18n'
import { installApiSandbox } from '@/services/api/ApiV1Client'
import { LESSONS } from '../lessons'
import { createSandbox } from './sandboxBackend'
import { SandboxData } from './sandboxData'
import { SANDBOX_ROUTES } from './routes'
import { DEMO_IDS, createDemoData } from './demoSeed'

// Pages reference the app icons from /public; the template compiler turns them into imports.
vi.mock('/pwa-512x512.png', () => ({ default: '' }))
vi.mock('/pwa-192x192.png', () => ({ default: '' }))
// Every permission holds, so pages load all their sections.
vi.mock('@/stores/useCapabilityStore', () => ({ useCapabilityStore: () => ({ ensureLoaded: vi.fn(async () => {}), can: () => true, canPlatform: () => true, ready: true, loaded: true, failed: false }) }))

const views = import.meta.glob('@/views/*.vue')
const routerSource = readFileSync(resolve(__dirname, '../../router/index.ts'), 'utf8')

/** The app's dashboard pages, read from the router source (importing the router pulls in assets jsdom cannot load). */
function childRoutes(): RouteRecordRaw[] {
  const pattern = /path: '([^']*)',\s*name: '([^']+)',\s*component: \(\) => import\('@\/views\/(\w+)\.vue'\)/g
  return [...routerSource.matchAll(pattern)].map(([, path, name, file]) => ({
    path: path!.startsWith('/') ? path! : `/dashboard/${path}`,
    name: name!,
    component: views[`/src/views/${file}.vue`]!,
  }))
}

const unsupported: string[] = []

beforeEach(() => {
  setActivePinia(createPinia())
  unsupported.length = 0
  vi.spyOn(console, 'warn').mockImplementation((message: unknown) => {
    if (typeof message === 'string' && message.startsWith('[tutorial sandbox] unsupported')) unsupported.push(message.replace('[tutorial sandbox] unsupported ', ''))
  })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  // Pass-through reads would reach the network; nothing else may.
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (/\/api\/(auth\/me|pages\/me\/capabilities)/.test(url)) return new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } })
    throw new Error(`network request in tutorial mode: ${url}`)
  }))
  installApiSandbox(createSandbox(new SandboxData(createDemoData(new Date('2026-12-10T08:00:00Z'))), SANDBOX_ROUTES, () => {}))
})

afterEach(() => {
  installApiSandbox(null)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function openPage(location: RouteLocationRaw) {
  const router = createRouter({ history: createMemoryHistory(), routes: childRoutes() })
  await router.push(location)
  await router.isReady()
  const Host = defineComponent({ render: () => h(RouterView) })
  const wrapper = mount(Host, { global: { plugins: [router, i18n, [Toast, {}]] }, attachTo: document.body })
  for (let i = 0; i < 6; i += 1) { await flushPromises(); await new Promise(resolve => setTimeout(resolve, 20)) }
  wrapper.unmount()
}

/** Pages lessons reach by a click rather than by their start route. */
const PAGES_REACHED_IN_LESSONS: readonly RouteLocationRaw[] = [
  { name: 'student-profile', params: { id: DEMO_IDS.student(1) } },
  { name: 'teachers', query: { teacher: DEMO_IDS.teacher } },
]

describe('lesson pages in tutorial mode', () => {
  it.each(LESSONS.map(item => [item.id, item]))('%s opens its first page from demo data alone', async (_id, item) => {
    await openPage(item.start)
    expect(unsupported, 'requests the sandbox does not answer').toEqual([])
  }, 20000)

  it.each(PAGES_REACHED_IN_LESSONS.map(location => [JSON.stringify(location), location]))('%s opens from demo data alone', async (_name, location) => {
    await openPage(location)
    expect(unsupported, 'requests the sandbox does not answer').toEqual([])
  }, 20000)
})
