import { mount } from '@vue/test-utils'
import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LanguageSwitcher from './LanguageSwitcher.vue'

const preferences = reactive({ locale: 'zh-TW' })

vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => preferences }))
vi.mock('vue-i18n', () => ({
    useI18n: () => ({
        t: (key: string) => ({
            'common.language': 'Language',
            'common.languages.zh-TW': '繁體中文',
            'common.languages.en': 'English',
            'common.choose_language': 'Choose your language',
            'common.choose_language_hint': 'Select language',
            'common.language_descriptions.zh-TW': 'Traditional Chinese',
            'common.language_descriptions.en': 'English',
            'common.close': 'Close'
        }[key] || key)
    })
}))

describe('LanguageSwitcher', () => {
    beforeEach(() => { preferences.locale = 'zh-TW' })

    it('opens an accessible menu and changes locale without navigation', async () => {
        const wrapper = mount(LanguageSwitcher, { attachTo: document.body, global: { mocks: { $t: (key: string) => key } } })
        const trigger = wrapper.get('button[aria-haspopup="dialog"]')
        expect(trigger.attributes('aria-label')).toContain('繁體中文')

        await trigger.trigger('click')
        await new Promise(resolve => setTimeout(resolve))
        const menu = document.body.querySelector('dialog[open]') as HTMLElement
        expect(menu).toBeTruthy()
        // Focus starts on the current language.
        expect(document.activeElement?.textContent).toContain('繁體中文')
        const english = [...menu.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
            .find(button => button.textContent?.includes('English'))!
        english.click()
        await wrapper.vm.$nextTick()

        expect(preferences.locale).toBe('en')
        expect(wrapper.get('button[aria-haspopup="dialog"]').attributes('aria-label')).toContain('English')
        wrapper.unmount()
    })

    it('opens from the keyboard, moves between languages with arrows and closes on Escape', async () => {
        const wrapper = mount(LanguageSwitcher, { attachTo: document.body, global: { mocks: { $t: (key: string) => key } } })
        const trigger = wrapper.get('button[aria-haspopup="dialog"]')
        await trigger.trigger('keydown', { key: 'ArrowDown' })
        await new Promise(resolve => setTimeout(resolve))
        const dialog = document.body.querySelector('dialog[open]') as HTMLDialogElement
        expect(dialog).toBeTruthy()
        const radios = [...dialog.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
        radios[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
        expect(document.activeElement).toBe(radios[1])
        // The browser turns Escape into the dialog's cancel event (and returns focus to the trigger).
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        expect(document.body.querySelector('dialog[open]')).toBeFalsy()
        expect(trigger.attributes('aria-expanded')).toBe('false')
        wrapper.unmount()
    })
})
