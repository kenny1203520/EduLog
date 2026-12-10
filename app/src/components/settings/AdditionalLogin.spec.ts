import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'

const service = vi.hoisted(() => ({ factors: vi.fn(), verifyMfaWithPasskey: vi.fn() }))
vi.mock('@/services/auth/AdditionalAuthService', () => ({ additionalAuth: service, supportsWebAuthn: () => true }))

import AdditionalLogin from './AdditionalLogin.vue'

const methods = { password: true, emailOtp: false, magicLink: false, sms: false, saml: false, passkeys: true }
function render(passkeys = true) {
    return mount(AdditionalLogin, {
        props: { methods: { ...methods, passkeys }, mfaRequired: true, online: true },
        global: { plugins: [i18n], stubs: { FactorChallenge: true } },
    })
}

beforeEach(() => {
    vi.resetAllMocks()
    i18n.global.locale.value = 'zh-TW'
    service.factors.mockResolvedValue([
        { id: 'totp', factor_type: 'totp', status: 'verified', friendly_name: 'Phone', can_verify: true },
        { id: 'codes', factor_type: 'recovery_code', status: 'verified', friendly_name: 'Recovery codes', can_verify: true },
    ])
})

describe('AdditionalLogin second step', () => {
    it('translates the recovery-code option instead of showing its stored English name', async () => {
        const wrapper = render()
        await flushPromises()
        expect(wrapper.findAll('option').map(option => option.text())).toEqual(['Phone', '復原碼'])
    })

    it('completes the second step with a passkey', async () => {
        service.verifyMfaWithPasskey.mockResolvedValue({ redirect: '/dashboard' })
        const wrapper = render()
        await flushPromises()
        await wrapper.get('button').trigger('click')
        await flushPromises()
        expect(service.verifyMfaWithPasskey).toHaveBeenCalled()
        expect(wrapper.emitted('verified')).toEqual([['/dashboard']])
    })

    it('offers the passkey step only when passkeys are enabled', async () => {
        const wrapper = render(false)
        await flushPromises()
        expect(wrapper.text()).not.toContain(i18n.global.t('auth.verify_with_passkey'))
    })
})
