import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import i18n from '@/i18n'
import { preferenceStorage, resetPreferenceStorageForTests } from '@/consent/preferenceStorage'

const service = vi.hoisted(() => ({ factors: vi.fn(), verifyMfaWithPasskey: vi.fn() }))
vi.mock('@/services/auth/AdditionalAuthService', () => ({ additionalAuth: service, supportsWebAuthn: () => true }))

import AdditionalLogin from './AdditionalLogin.vue'

const Challenge = defineComponent({
    props: ['factor'], emits: ['verified'],
    template: '<button data-testid="complete" @click="$emit(\'verified\', \'/dashboard\')">{{ factor.id }}</button>',
})
const methods = { password: true, emailOtp: false, magicLink: false, sms: false, saml: false, passkeys: true }
function render(passkeys = true) {
    return mount(AdditionalLogin, {
        props: { methods: { ...methods, passkeys }, mfaRequired: true, online: true },
        global: { plugins: [i18n], stubs: { FactorChallenge: Challenge } },
    })
}

beforeEach(() => {
    vi.resetAllMocks()
    localStorage.clear()
    resetPreferenceStorageForTests()
    i18n.global.locale.value = 'zh-TW'
    service.factors.mockResolvedValue([
        { id: 'codes', factor_type: 'recovery_code', status: 'verified', friendly_name: 'Recovery codes', can_verify: true },
        { id: 'totp', factor_type: 'totp', status: 'verified', friendly_name: 'Phone', can_verify: true },
        { id: 'key', factor_type: 'webauthn', status: 'verified', friendly_name: 'YubiKey', can_verify: true },
    ])
})

describe('AdditionalLogin second step', () => {
    it('translates the recovery-code option instead of showing its stored English name', async () => {
        const wrapper = render()
        await flushPromises()
        expect(wrapper.findAll('option').map(option => option.text())).toEqual(['復原碼', 'Phone', 'YubiKey'])
    })

    it('completes the second step with a passkey', async () => {
        service.verifyMfaWithPasskey.mockResolvedValue({ redirect: '/dashboard' })
        const wrapper = render()
        await flushPromises()
        await wrapper.get('button:not([data-testid])').trigger('click')
        await flushPromises()
        expect(service.verifyMfaWithPasskey).toHaveBeenCalled()
        expect(wrapper.emitted('verified')).toEqual([['/dashboard']])
    })

    it('offers the passkey step only when passkeys are enabled', async () => {
        const wrapper = render(false)
        await flushPromises()
        expect(wrapper.text()).not.toContain(i18n.global.t('auth.verify_with_passkey'))
    })

    it('never preselects recovery codes and remembers the last authenticator used', async () => {
        const first = render()
        await flushPromises()
        expect((first.get('select').element as HTMLSelectElement).value).toBe('totp')
        await first.get('select').setValue('key')
        await first.get('[data-testid="complete"]').trigger('click')
        expect(preferenceStorage.getItem('edulog.mfaMethod')).toBe('key')

        const second = render()
        await flushPromises()
        expect((second.get('select').element as HTMLSelectElement).value).toBe('key')
        await second.get('select').setValue('codes')
        await second.get('[data-testid="complete"]').trigger('click')
        expect(preferenceStorage.getItem('edulog.mfaMethod')).toBe('key')
    })
})
