import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import i18n from '@/i18n'
import { resetPreferenceStorageForTests } from '@/consent/preferenceStorage'
import { storageRegistry } from '@/consent/storageRegistry'
import { useConsentStore } from '@/consent/useConsentStore'
import ConsentBanner from './ConsentBanner.vue'
import ConsentDialog from './ConsentDialog.vue'

const panel = vi.hoisted(() => ({ embedded: false }))
vi.mock('@/composables/useExtensionPanel', () => ({ inExtensionPanel: () => panel.embedded }))

const global = { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } }

describe('consent banner and dialog', () => {
    beforeEach(() => {
        localStorage.clear()
        setActivePinia(createPinia())
        resetPreferenceStorageForTests()
        panel.embedded = false
        i18n.global.locale.value = 'en'
        // jsdom may lack the modal API; the component only needs it to toggle `open`.
        HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', '') }
        HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')) }
    })

    it('offers accept and reject as equally prominent buttons and hides once decided', async () => {
        const banner = mount(ConsentBanner, { global })
        const buttons = banner.findAll('button')
        expect(buttons.map(button => button.text())).toEqual(['Accept all', 'Necessary only', 'Customize'])
        expect(new Set(buttons.map(button => button.classes().join(' '))).size).toBe(1)

        await buttons[1]!.trigger('click')
        expect(banner.find('section').exists()).toBe(false)
        expect(useConsentStore().functional).toBe(false)
    })

    it('lists every stored item and saves the toggled choice', async () => {
        const consent = useConsentStore()
        const dialog = mount(ConsentDialog, { global, attachTo: document.body })
        consent.openSettings()
        await nextTick()
        await nextTick()
        expect(dialog.find('dialog').attributes()).toHaveProperty('open')
        for (const name of storageRegistry.flatMap(entry => entry.names)) expect(dialog.text()).toContain(name)

        await dialog.find('input[role="switch"]:not([disabled])').setValue(true)
        await dialog.findAll('button').find(button => button.text() === 'Save choices')!.trigger('click')
        await nextTick()
        expect(consent.functional).toBe(true)
        expect(dialog.find('dialog').attributes()).not.toHaveProperty('open')
        dialog.unmount()
    })

    it('does not show the banner inside the extension side panel', () => {
        panel.embedded = true
        const banner = mount(ConsentBanner, { global })
        expect(banner.find('section').exists()).toBe(false)
        expect(useConsentStore().functional).toBe(false)
        banner.unmount()
    })

    it('moves focus to the page heading when saving removed the banner that opened the dialog', async () => {
        document.body.innerHTML = '<main><h1 tabindex="-1">Page</h1></main>'
        const banner = mount(ConsentBanner, { global, attachTo: document.body })
        const dialog = mount(ConsentDialog, { global, attachTo: document.body })
        const customize = banner.findAll('button').find(button => button.text() === 'Customize')!
        ;(customize.element as HTMLButtonElement).focus()
        await customize.trigger('click')
        await nextTick()
        await nextTick()

        await dialog.findAll('button').find(button => button.text() === 'Save choices')!.trigger('click')
        await nextTick()
        await nextTick()

        expect(customize.element.isConnected).toBe(false)
        expect(document.activeElement?.tagName).toBe('H1')
        banner.unmount()
        dialog.unmount()
        document.body.innerHTML = ''
    })
})
