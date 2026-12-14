import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { resetPreferenceStorageForTests } from '@/consent/preferenceStorage'
import { useThemeStore } from '@/stores/useThemeStore'
import { useConsentStore } from '@/consent/useConsentStore'
import ThemeSwitcher from './ThemeSwitcher.vue'

const labels: Record<string, string> = { 'common.theme': 'Theme', 'common.themes.auto': 'Auto', 'common.themes.light': 'Light', 'common.themes.dark': 'Dark', 'common.theme_hint': 'Hint', 'common.theme_not_remembered': 'Not kept', 'common.theme_remember_action': 'Remember', 'common.theme_managed_by_extension': 'Set by extension' }
const mountSwitcher = (props = {}) => mount(ThemeSwitcher, { props, global: { mocks: { $t: (key: string) => labels[key] ?? key }, config: { globalProperties: {} } } })

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => labels[key] ?? key }) }))

describe('ThemeSwitcher', () => {
    beforeEach(() => {
        localStorage.clear()
        resetPreferenceStorageForTests()
        document.head.innerHTML = '<meta name="color-scheme" content="light dark">'
        setActivePinia(createPinia())
    })

    it('offers light, dark and auto as one named group of radio buttons', () => {
        const wrapper = mountSwitcher()
        expect(wrapper.find('legend').text()).toBe('Theme')
        const radios = wrapper.findAll('input[type="radio"]')
        expect(radios.map(radio => radio.attributes('value'))).toEqual(['light', 'dark', 'auto'])
        expect(new Set(radios.map(radio => radio.attributes('name'))).size).toBe(1)
        expect((radios[2].element as HTMLInputElement).checked).toBe(true)
    })

    it('every option has a visible or screen-reader name', () => {
        const wrapper = mountSwitcher()
        expect(wrapper.findAll('label').map(label => label.text())).toEqual(['Light', 'Dark', 'Auto'])
    })

    it('shows the labels and a hint only when asked', () => {
        expect(mountSwitcher().text()).not.toContain('Hint')
        const wrapper = mountSwitcher({ showLabels: true })
        expect(wrapper.text()).toContain('Hint')
        expect(wrapper.find('label span.sr-only').exists()).toBe(false)
    })

    it('choosing an option changes the theme', async () => {
        const wrapper = mountSwitcher()
        await wrapper.find('input[value="dark"]').setValue(true)
        expect(useThemeStore().theme).toBe('dark')
        expect(document.documentElement.dataset.theme).toBe('dark')
        expect((wrapper.find('input[value="dark"]').element as HTMLInputElement).checked).toBe(true)
    })

    it('two switchers on a page use separate radio groups', () => {
        const page = mount({ components: { ThemeSwitcher }, template: '<div><ThemeSwitcher /><ThemeSwitcher /></div>' }, { global: { config: { globalProperties: {} } } })
        const names = page.findAll('input[value="light"]').map(input => input.attributes('name'))
        expect(names).toHaveLength(2)
        expect(names[0]).not.toBe(names[1])
    })

    it('the button variant names the current theme and steps light, dark, auto', async () => {
        const wrapper = mountSwitcher({ variant: 'button' })
        const button = wrapper.find('button')
        expect(button.attributes('aria-label')).toBe('Theme: Auto')
        await button.trigger('click')
        expect(useThemeStore().theme).toBe('light')
        expect(button.attributes('aria-label')).toBe('Theme: Light')
        await button.trigger('click')
        expect(useThemeStore().theme).toBe('dark')
        await button.trigger('click')
        expect(useThemeStore().theme).toBe('auto')
        expect(wrapper.find('[aria-live="polite"]').text()).toBe('Theme: Auto')
    })

    it('says a pinned choice is not kept until preferences may be stored, and opens the settings', async () => {
        const wrapper = mountSwitcher()
        expect(wrapper.text()).not.toContain('Not kept')
        await wrapper.find('input[value="dark"]').setValue(true)
        expect(wrapper.text()).toContain('Not kept')
        await wrapper.find('button').trigger('click')
        expect(useConsentStore().settingsOpen).toBe(true)
        useConsentStore().acceptAll()
        await wrapper.vm.$nextTick()
        expect(wrapper.text()).not.toContain('Not kept')
        expect(localStorage.getItem('theme')).toBe('dark')
    })
})
