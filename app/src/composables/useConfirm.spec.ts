import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ConfirmHost from '@/components/ui/ConfirmHost.vue'
import i18n from '@/i18n'
import { confirmAction, pendingConfirm } from './useConfirm'

describe('confirmAction', () => {
    it('resolves true on confirm and false on cancel, then clears the request', async () => {
        const confirmed = confirmAction({ message: 'Delete it?', isDangerous: true })
        expect(pendingConfirm.value?.message).toBe('Delete it?')
        pendingConfirm.value!.resolve(true)
        await expect(confirmed).resolves.toBe(true)
        expect(pendingConfirm.value).toBeNull()

        const cancelled = confirmAction({ message: 'Leave?' })
        pendingConfirm.value!.resolve(false)
        await expect(cancelled).resolves.toBe(false)
    })

    it('answers an open request with false when a newer one replaces it', async () => {
        const first = confirmAction({ message: 'First' })
        const second = confirmAction({ message: 'Second' })
        await expect(first).resolves.toBe(false)
        expect(pendingConfirm.value?.message).toBe('Second')
        pendingConfirm.value!.resolve(true)
        await expect(second).resolves.toBe(true)
    })

    it('is shown by ConfirmHost, whose buttons answer it', async () => {
        const wrapper = mount(ConfirmHost, { global: { plugins: [i18n] }, attachTo: document.body })
        const answer = confirmAction({ message: 'Remove the role?', confirmText: 'Remove', isDangerous: true })
        await nextTick()
        await nextTick()
        expect(document.body.textContent).toContain('Remove the role?')
        const remove = [...document.body.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Remove')!
        remove.click()
        await expect(answer).resolves.toBe(true)
        wrapper.unmount()
    })
})
