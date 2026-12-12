import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import i18n from '@/i18n'
import ToastHost from './ToastHost.vue'
import { clearToasts, showToast, toasts } from '@/services/feedback/toasts'

afterEach(() => clearToasts())

function mountHost() {
    return mount(ToastHost, { global: { plugins: [i18n] }, attachTo: document.body })
}

describe('ToastHost', () => {
    it('lists toasts in a named region and announces them without moving focus', async () => {
        i18n.global.locale.value = 'en'
        const wrapper = mountHost()
        const before = document.activeElement
        showToast('error', { title: 'Save failed', message: 'Offline', hint: null, code: null }, false)
        await new Promise(resolve => setTimeout(resolve))
        await nextTick()
        const region = document.body.querySelector('[role="region"]')!
        expect(region.getAttribute('aria-label')).toBe('Notifications')
        expect(region.textContent).toContain('Save failed')
        expect(region.querySelector('[aria-live="assertive"]')!.textContent).toBe('Save failed. Offline')
        expect(document.activeElement).toBe(before)
        wrapper.unmount()
    })

    it('moves focus to the next toast when the focused one is closed, then back', async () => {
        const opener = document.createElement('button')
        document.body.append(opener)
        opener.focus()
        const wrapper = mountHost()
        showToast('info', 'First', false)
        showToast('info', 'Second', false)
        await nextTick()
        const closeButtons = () => [...document.body.querySelectorAll<HTMLButtonElement>('[data-toast-close]')]
        closeButtons()[0]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true, relatedTarget: opener }))
        closeButtons()[0]!.focus()
        closeButtons()[0]!.click()
        await nextTick()
        await nextTick()
        expect(toasts.map(toast => toast.content)).toEqual(['First'])
        expect(document.activeElement).toBe(closeButtons()[0])
        closeButtons()[0]!.click()
        await nextTick()
        await nextTick()
        expect(document.activeElement).toBe(opener)
        wrapper.unmount()
        opener.remove()
    })

    it('moves into an open modal dialog, where the page behind is inert', async () => {
        const dialog = document.createElement('dialog')
        // jsdom opens dialogs without making them :modal.
        const matches = dialog.matches.bind(dialog)
        dialog.matches = (selector: string) => selector === ':modal' ? dialog.open : matches(selector)
        document.body.append(dialog)
        const wrapper = mountHost()
        dialog.setAttribute('open', '')
        await new Promise(resolve => setTimeout(resolve))
        await nextTick()
        expect(dialog.querySelector('[role="region"]')).not.toBeNull()
        dialog.removeAttribute('open')
        await new Promise(resolve => setTimeout(resolve))
        await nextTick()
        expect(dialog.querySelector('[role="region"]')).toBeNull()
        wrapper.unmount()
        dialog.remove()
    })
})
