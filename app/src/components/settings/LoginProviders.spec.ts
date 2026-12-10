import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }))
vi.mock('@/services/api/ApiV1Client', () => ({ apiV1Client: api }))

import LoginProviders from './LoginProviders.vue'

const t = (key: string, values?: Record<string, unknown>) => i18n.global.t(key, values ?? {})
const key = 'custom:authentik'
const issuer = 'https://auth.example.com/application/o/edulog/'
const provider = { identifier: key, name: 'Authentik', provider_type: 'oidc' as const, enabled: false }
const status = (custom = [provider]) => ({
    enabled: true, missing: [], builtin: [], custom, callback_url: 'https://edulog.example.com/api/auth/bridge/callback',
})
const path = '/auth/provider-admin/' + encodeURIComponent(key)

function respond(overrides: Record<string, unknown> = {}) {
    api.get.mockImplementation(async (url: string) => {
        if (url in overrides) return { data: overrides[url] }
        if (url === path) return { data: { ...provider, issuer, discovery_url: issuer + '.well-known/openid-configuration' } }
        if (url === path + '/usage') return { data: { linked: 3, sole_method: 1 } }
        return { data: status() }
    })
}
function render() {
    return mount(LoginProviders, { attachTo: document.body, global: { plugins: [i18n] } })
}
function button(wrapper: ReturnType<typeof render>, text: string) {
    return wrapper.findAll('button').filter(item => item.text() === text).at(-1)!
}

beforeEach(() => {
    vi.resetAllMocks()
    i18n.global.locale.value = 'en'
})

describe('LoginProviders', () => {
    it('names every missing deployment variable', async () => {
        api.get.mockResolvedValue({ data: { ...status(), enabled: false, custom: null, missing: ['EDULOG_AUTH_PROVIDER_ALLOWED_ORIGINS'] } })
        const wrapper = render()
        await flushPromises()
        expect(wrapper.text()).toContain('EDULOG_AUTH_PROVIDER_ALLOWED_ORIGINS=https://auth.example.com')
        expect(wrapper.text()).not.toContain('EDULOG_AUTH_PROVIDER_ADMIN_ENABLED=true')
        wrapper.unmount()
    })

    it('sends only the edited fields and keeps the client ID when left blank', async () => {
        respond()
        api.patch.mockResolvedValue({ data: provider })
        const wrapper = render()
        await flushPromises()
        await button(wrapper, t('settings.login_providers.edit')).trigger('click')
        await flushPromises()
        const inputs = wrapper.findAll('li form fieldset input')
        expect((inputs[0].element as HTMLInputElement).value).toBe('Authentik')
        await inputs[0].setValue('School SSO')
        await wrapper.get('li form').trigger('submit')
        await flushPromises()
        expect(api.patch).toHaveBeenCalledWith(path, { action: 'edit', name: 'School SSO' })
        wrapper.unmount()
    })

    it('locks connection settings while the provider is enabled', async () => {
        respond({ [path]: { ...provider, enabled: true, issuer } })
        api.get.mockImplementation(async (url: string) => ({
            data: url === path ? { ...provider, enabled: true, issuer } : status([{ ...provider, enabled: true }]),
        }))
        const wrapper = render()
        await flushPromises()
        expect(wrapper.findAll('button').some(item => item.text() === t('settings.login_providers.delete'))).toBe(false)
        await button(wrapper, t('settings.login_providers.edit')).trigger('click')
        await flushPromises()
        const inputs = wrapper.findAll('li form fieldset input')
        expect(inputs[0].attributes('disabled')).toBeUndefined()
        expect(inputs.map(input => input.attributes('disabled') !== undefined)).toEqual([false, true, true, true])
        expect(wrapper.text()).toContain(t('settings.login_providers.edit_locked'))
        wrapper.unmount()
    })

    it('shows linked accounts and deletes only after the identifier is typed', async () => {
        respond()
        api.delete.mockResolvedValue({ data: null })
        const wrapper = render()
        await flushPromises()
        await button(wrapper, t('settings.login_providers.delete')).trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('3 accounts are linked to this provider.')
        expect(wrapper.text()).toContain('1 of them has no other sign-in method')
        const submit = () => button(wrapper, t('settings.login_providers.delete'))
        expect(submit().attributes('disabled')).toBeDefined()
        await wrapper.get('#provider-delete-confirm').setValue(key)
        expect(submit().attributes('disabled')).toBeUndefined()
        await wrapper.get('li form').trigger('submit')
        await flushPromises()
        expect(api.delete).toHaveBeenCalledWith(path, { confirm_identifier: key })
        expect(wrapper.text()).toContain(t('settings.login_providers.deleted'))
        wrapper.unmount()
    })
})
