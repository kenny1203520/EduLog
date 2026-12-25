import { mount, flushPromises } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import SessionTeacherAssignments from './SessionTeacherAssignments.vue'
import { createAssignmentDrafts, newAssignmentDraft, type TeacherAssignmentDraft } from '@/utils/teacherAssignmentDraft'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } }) }))
vi.mock('@/components/rbac/EffectiveTeachingRoles.vue', () => ({ default: { template: '<div />' } }))

const today = '2026-10-10'
const value = (teacher_id: string, effective_from: string, effective_to: string | null = null) =>
    ({ teacher_id, role_id: 'r', effective_from, effective_to })

// The editor mutates rows in place, so hold them the way the view does: in a ref.
function render(drafts: TeacherAssignmentDraft[]) {
    const model = ref(drafts)
    return mount({
        setup: () => () => h(SessionTeacherAssignments, {
            modelValue: model.value,
            'onUpdate:modelValue': (next: TeacherAssignmentDraft[]) => { model.value = next },
            teacherOptions: [{ value: 'a', label: 'Amy' }, { value: 'b', label: 'Ben' }],
            roleOptions: [{ value: 'r', label: 'Lead' }],
            today,
            linkedUserId: () => 'user'
        })
    }, { attachTo: document.body, global: { stubs: { SearchableSelect: true } } })
}
const names = (wrapper: ReturnType<typeof render>) => wrapper.findAll('li .font-black').map(node => node.text())

describe('SessionTeacherAssignments', () => {
    it('keeps order, the open row and the typing position while dates change', async () => {
        const wrapper = render(createAssignmentDrafts([value('a', '2026-09-01'), value('b', '2026-09-05')], today))
        await wrapper.findAll('[data-test="assignment-edit"]')[0]!.trigger('click')
        const start = wrapper.find('input[type="date"]')
        const element = start.element as HTMLInputElement
        element.focus()
        await start.setValue('2026-09-30')
        await wrapper.findAll('input[type="date"]')[1]!.setValue('2026-10-01')

        expect(names(wrapper)).toEqual(['Amy', 'Ben'])
        expect(wrapper.find('input[type="date"]').element).toBe(element)
        expect(document.activeElement).toBe(element)
        expect(wrapper.text()).toContain('state_ending')
        wrapper.unmount()
    })

    it('marks a removed saved row and lets it be undone', async () => {
        const drafts = createAssignmentDrafts([value('a', '2026-09-01')], today)
        const wrapper = render(drafts)
        await wrapper.find('[data-test="assignment-remove"]').trigger('click')
        expect(wrapper.text()).toContain('state_removing_end')
        await wrapper.find('[data-test="assignment-undo"]').trigger('click')
        expect(wrapper.text()).toContain('state_active')
        wrapper.unmount()
    })

    it('offers no remove button for history, which the server would ignore', async () => {
        const wrapper = render(createAssignmentDrafts([value('a', '2026-01-01', '2026-02-01')], today))
        await wrapper.findAll('button[aria-pressed]')[1]!.trigger('click')
        expect(names(wrapper)).toEqual(['Amy'])
        expect(wrapper.find('[data-test="assignment-remove"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('stops the save at a row with no teacher and opens it', async () => {
        const drafts = [...createAssignmentDrafts([value('a', '2026-09-01')], today), newAssignmentDraft('r', '2026-10-10')]
        const wrapper = render(drafts)
        expect((wrapper.findComponent(SessionTeacherAssignments).vm as unknown as { validate(): boolean }).validate()).toBe(false)
        await nextTick()
        await flushPromises()
        expect(wrapper.text()).toContain('error_teacher')
        expect(wrapper.find('input[type="date"]').exists()).toBe(true)
        wrapper.unmount()
    })
})
