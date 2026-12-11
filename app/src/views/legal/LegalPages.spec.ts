import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive, type Component } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import en from '@/locales/en'
import zhTW from '@/locales/zh-TW'
import { storageRegistry } from '@/consent/storageRegistry'
import { useConsentStore } from '@/consent/useConsentStore'
import PrivacyView from './PrivacyView.vue'
import TermsView from './TermsView.vue'
import AccessibilityView from './AccessibilityView.vue'
import NotFoundView from '../NotFoundView.vue'

const auth = reactive({ isAuthenticated: false, user: null })

vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => reactive({ locale: 'en' }) }))

const Empty = { template: '<div />' }

async function mountPage(page: Component, locale: 'en' | 'zh-TW' = 'en') {
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({
        history: createMemoryHistory(),
        routes: ['/', '/login', '/privacy', '/terms', '/accessibility'].map(path => ({ path, component: Empty }))
            .concat({ path: '/dashboard', name: 'dashboard', component: Empty } as never),
    })
    await router.push('/')
    const i18n = createI18n({ legacy: false, locale, messages: { en, 'zh-TW': zhTW } })
    return mount(page, { global: { plugins: [pinia, router, i18n] }, attachTo: document.body })
}

describe.each([
    ['privacy', PrivacyView],
    ['terms', TermsView],
    ['accessibility', AccessibilityView],
] as const)('%s page', (_name, page) => {
    beforeEach(() => { auth.isAuthenticated = false })

    it.each(['en', 'zh-TW'] as const)('has one h1, a table of contents that lands on h2 sections, and no missing text (%s)', async (locale) => {
        const wrapper = await mountPage(page, locale)

        expect(wrapper.findAll('h1')).toHaveLength(1)
        expect(wrapper.findAll('main')).toHaveLength(1)
        const links = wrapper.get('nav[aria-labelledby="legal-toc-label"]').findAll('a')
        expect(links.length).toBeGreaterThan(2)
        for (const link of links) {
            const section = wrapper.find(`section${link.attributes('href')}`)
            expect(section.exists(), link.attributes('href')).toBe(true)
            expect(section.get('h2').text()).toBe(link.text())
        }
        expect(wrapper.text()).not.toMatch(/\b(legal|consent|site)\.[a-z_]+\./)
        expect(wrapper.text()).not.toContain('{')
        wrapper.unmount()
    })
})

describe('privacy page', () => {
    it('lists every name in the storage registry in a captioned table under #cookies', async () => {
        const wrapper = await mountPage(PrivacyView)
        const cookies = wrapper.get('section#cookies')
        const names = cookies.findAll('table code').map(code => code.text())

        expect(names.sort()).toEqual(storageRegistry.flatMap(entry => entry.names).sort())
        for (const table of cookies.findAll('table')) {
            expect(table.find('caption').text()).not.toBe('')
            expect(table.findAll('thead th').every(th => th.attributes('scope') === 'col')).toBe(true)
        }
        wrapper.unmount()
    })

    it('opens the cookie settings from the cookie section', async () => {
        const wrapper = await mountPage(PrivacyView)

        await wrapper.get('section#cookies').get('button').trigger('click')

        expect(useConsentStore().settingsOpen).toBe(true)
        wrapper.unmount()
    })
})

describe('not-found page', () => {
    it('links home, and to the dashboard only when signed in', async () => {
        auth.isAuthenticated = false
        const signedOut = await mountPage(NotFoundView)
        expect(signedOut.findAll('h1')).toHaveLength(1)
        expect(signedOut.get('main').findAll('a').map(a => a.attributes('href'))).toEqual(['/'])
        signedOut.unmount()

        auth.isAuthenticated = true
        const signedIn = await mountPage(NotFoundView)
        expect(signedIn.get('main').findAll('a').map(a => a.attributes('href'))).toEqual(['/', '/dashboard'])
        signedIn.unmount()
    })
})
