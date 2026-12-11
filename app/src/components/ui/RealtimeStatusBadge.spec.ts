import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import RealtimeStatusBadge from './RealtimeStatusBadge.vue'

const base = { label: '重新連線中', message: '即時協作已中斷。', statusLabel: '即時協作連線狀態' }

describe('RealtimeStatusBadge', () => {
    it('keeps a fixed-size badge and shows details only in the popover', async () => {
        const wrapper = mount(RealtimeStatusBadge, { props: { ...base, tone: 'warning', canRetry: true, retryLabel: '重新連線', detail: 'socket closed' }, attachTo: document.body })
        const badge = wrapper.get('button')
        expect(badge.classes()).toContain('min-w-[8.5rem]')
        expect(badge.attributes('aria-expanded')).toBe('false')
        expect(wrapper.text()).not.toContain('socket closed')

        await badge.trigger('click')
        expect(badge.attributes('aria-expanded')).toBe('true')
        expect(wrapper.text()).toContain('即時協作已中斷。')
        expect(wrapper.text()).toContain('socket closed')

        await wrapper.findAll('button')[1]!.trigger('click')
        expect(wrapper.emitted('retry')).toHaveLength(1)
        wrapper.unmount()
    })

    it('recolors by tone without a retry action when not retryable', async () => {
        const wrapper = mount(RealtimeStatusBadge, { props: { ...base, tone: 'live', label: '即時協作' } })
        expect(wrapper.get('button').classes()).toContain('bg-emerald-50')
        await wrapper.get('button').trigger('click')
        expect(wrapper.findAll('button')).toHaveLength(1)
    })

    it('aligns the popover to the requested edge and shifts it to stay inside a narrow viewport', async () => {
        const place = async (align: 'start' | 'end', badge: { left: number; right: number }, viewport: number) => {
            Object.defineProperty(window, 'innerWidth', { configurable: true, value: viewport })
            const wrapper = mount(RealtimeStatusBadge, { props: { ...base, tone: 'live', align }, attachTo: document.body })
            wrapper.element.getBoundingClientRect = () => ({ ...badge, top: 0, bottom: 36, width: badge.right - badge.left, height: 36, x: badge.left, y: 0, toJSON: () => ({}) })
            await wrapper.get('button').trigger('click')
            const dialog = wrapper.get('[role="dialog"]').element as HTMLElement
            Object.defineProperty(dialog, 'offsetWidth', { configurable: true, value: 288 })
            window.dispatchEvent(new Event('resize'))
            await wrapper.vm.$nextTick()
            const left = Number.parseFloat(dialog.style.left)
            wrapper.unmount()
            return badge.left + left
        }
        // Room on the left: the popover's right edge meets the badge's right edge.
        expect(await place('end', { left: 600, right: 736 }, 1024)).toBe(736 - 288)
        // Side panel: the badge sits near the left edge, so the popover moves right to stay visible.
        expect(await place('end', { left: 40, right: 176 }, 400)).toBe(8)
        // Start-aligned near the right edge: shifted left to keep its right side visible.
        expect(await place('start', { left: 300, right: 436 }, 400)).toBe(400 - 8 - 288)
    })
})
