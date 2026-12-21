import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusBadge from './StatusBadge.vue'

describe('StatusBadge', () => {
    it('shows its text with the soft fill and ink of the tone', () => {
        const badge = mount(StatusBadge, { props: { tone: 'warning' }, slots: { default: 'Pending' } })
        expect(badge.text()).toBe('Pending')
        expect(badge.classes()).toEqual(expect.arrayContaining(['bg-warning-soft', 'text-warning-ink']))
    })

    it('is neutral by default and only draws a border when outlined', () => {
        const plain = mount(StatusBadge, { slots: { default: 'x' } })
        expect(plain.classes()).toEqual(expect.arrayContaining(['bg-surface-muted', 'text-ink-muted']))
        expect(plain.classes()).not.toContain('border')
        expect(mount(StatusBadge, { props: { outlined: true, tone: 'info' }, slots: { default: 'x' } }).classes()).toEqual(expect.arrayContaining(['border', 'border-info-ink/30']))
    })

    it('passes extra classes through', () => {
        expect(mount(StatusBadge, { attrs: { class: 'ml-2' }, slots: { default: 'x' } }).classes()).toContain('ml-2')
    })
})
