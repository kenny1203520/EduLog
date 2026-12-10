import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import en from '@/locales/en'
import LandingView from './LandingView.vue'

const auth = reactive({ isAuthenticated: false, user: null as null | { nickname: string } })

vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => reactive({ locale: 'en' }) }))

const Empty = { template: '<div />' }

async function mountLanding() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const router = createRouter({
        history: createMemoryHistory(),
        routes: ['/', '/login', '/privacy', '/terms', '/accessibility'].map(path => ({ path, component: Empty }))
            .concat({ path: '/dashboard', name: 'dashboard', component: Empty } as never),
    })
    await router.push('/')
    const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
    return mount(LandingView, { global: { plugins: [pinia, router, i18n] }, attachTo: document.body })
}

describe('LandingView', () => {
    beforeEach(() => {
        auth.isAuthenticated = false
        auth.user = null
    })

    it('has one h1 that the skip link targets', async () => {
        const wrapper = await mountLanding()
        const headings = wrapper.findAll('h1')
        expect(headings).toHaveLength(1)
        const skip = wrapper.get('a[href^="#"]')
        expect(skip.text()).toBe('Skip to main content')
        expect(skip.attributes('href')).toBe(`#${headings[0]!.attributes('id')}`)
        expect(headings[0]!.attributes('tabindex')).toBe('-1')
        wrapper.unmount()
    })

    it('has main and nav landmarks, and every nav anchor lands on a section', async () => {
        const wrapper = await mountLanding()
        expect(wrapper.findAll('main')).toHaveLength(1)
        const nav = wrapper.get('nav[aria-label="On this page"]')
        const anchors = nav.findAll('a')
        expect(anchors.length).toBeGreaterThan(0)
        for (const anchor of anchors) {
            const id = anchor.attributes('href')!.replace(/^#/, '')
            expect(wrapper.find(`main section[id="${id}"]`).exists(), id).toBe(true)
        }
        wrapper.unmount()
    })

    it('sends signed-out visitors to sign in', async () => {
        const wrapper = await mountLanding()
        const ctas = wrapper.findAll('a').filter(link => link.text() === 'Get started')
        expect(ctas.length).toBeGreaterThan(0)
        for (const cta of ctas) expect(cta.attributes('href')).toBe('/login')
        wrapper.unmount()
    })

    it('sends signed-in visitors to the dashboard', async () => {
        auth.isAuthenticated = true
        auth.user = { nickname: 'Mei' }
        const wrapper = await mountLanding()
        const ctas = wrapper.findAll('main a').filter(link => link.text() === 'Open EduLog')
        expect(ctas.length).toBeGreaterThan(0)
        for (const cta of ctas) expect(cta.attributes('href')).toBe('/dashboard')
        expect(wrapper.findAll('a').some(link => link.text() === 'Get started')).toBe(false)
        wrapper.unmount()
    })
})
