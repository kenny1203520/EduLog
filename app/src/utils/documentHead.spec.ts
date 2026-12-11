import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

const Empty = { render: () => null }

function testRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Empty, meta: { requiresAuth: false, themeAuto: true, title: 'nav.home' } },
      { path: '/privacy', component: Empty, meta: { themeAuto: true } },
      {
        path: '/dashboard',
        component: Empty,
        meta: { requiresAuth: true },
        children: [{ path: 'students', component: Empty }],
      },
      { path: '/:pathMatch(.*)*', component: Empty, meta: { noindex: true } },
    ],
  })
}

async function headAt(path: string, config?: unknown) {
  vi.resetModules()
  window.__EDULOG_CONFIG__ = config
  const { updateDocumentHead } = await import('./documentHead')
  const router = testRouter()
  await router.push(path)
  updateDocumentHead(router.currentRoute.value)
  return {
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content'),
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
    theme: document.documentElement.dataset.theme,
  }
}

describe('documentHead', () => {
  afterEach(() => {
    document.head.innerHTML = ''
    delete window.__EDULOG_CONFIG__
  })

  it('points canonical and og:url at the configured site URL without query or hash', async () => {
    const head = await headAt('/privacy?utm_source=x#top', { siteUrl: 'https://edulog.example.com/' })

    expect(head.canonical).toBe('https://edulog.example.com/privacy')
    expect(head.ogUrl).toBe('https://edulog.example.com/privacy')
    expect(head.ogImage).toBe('https://edulog.example.com/og-image.png')
  })

  it('falls back to the page origin and replaces the build-time placeholder', async () => {
    document.head.innerHTML = '<link rel="canonical" href="__EDULOG_SITE_URL__/">'

    const head = await headAt('/')

    expect(head.canonical).toBe(`${window.location.origin}/`)
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
  })

  it('marks signed-in routes noindex, including their children', async () => {
    expect((await headAt('/dashboard')).robots).toBe('noindex')
    expect((await headAt('/dashboard/students')).robots).toBe('noindex')
  })

  it('marks routes flagged noindex', async () => {
    expect((await headAt('/no-such-page')).robots).toBe('noindex')
  })

  it('removes noindex again on public routes', async () => {
    await headAt('/dashboard')

    const head = await headAt('/privacy')

    expect(head.robots).toBeNull()
  })

  it('follows the color scheme on <html> only on public site routes', async () => {
    expect((await headAt('/privacy')).theme).toBe('auto')
    expect((await headAt('/dashboard/students')).theme).toBeUndefined()
    expect((await headAt('/')).theme).toBe('auto')
  })
})
