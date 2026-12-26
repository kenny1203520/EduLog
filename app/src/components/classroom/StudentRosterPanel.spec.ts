import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import StudentRosterPanel, { type StudentRosterItem } from './StudentRosterPanel.vue'

vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key: string) => key })
}))

const item: StudentRosterItem = {
    id: 'enrollment-1',
    studentId: 'student-1',
    reportTo: '/dashboard/students/enrollment-1/reports',
    profileTo: '/dashboard/student/student-1',
    name: '王小明',
    initials: '王',
    currentCourse: 'HTML5 網頁程式開發班',
    enrollmentStatus: '正式',
    enrollmentTone: 'regular',
    isGuest: false,
    attendanceStatus: 'pending',
    attendanceLabel: '待點名',
    isSavingAttendance: false,
    todayTitle: 'L15 Emoji 配對大作戰',
    todayProgress: 'A-K',
    todayCompletion: '未完成',
    todayTone: 'incomplete',
    highestTitle: 'L15 Emoji 配對大作戰',
    highestStatus: '已完成',
    highestTone: 'completed',
    latestTitle: 'L14 接水果王',
    latestStatus: '已完成',
    latestTone: 'completed',
    isEditing: false
}

// Renders the target as the link's address, which is all these tests read.
const RouterLink = defineComponent({ props: ['to'], setup: (props, { slots }) => () => h('a', { href: props.to }, slots.default?.()) })

function mountPanel(overrides: Record<string, unknown> = {}) {
    return mount(StudentRosterPanel, {
        global: { stubs: { RouterLink } },
        props: {
            items: [item],
            resultCount: 1,
            hasOccurrence: true,
            emptyMessage: 'No students',
            ...overrides
        }
    })
}

describe('StudentRosterPanel', () => {
    it('keeps identity, attendance, course and learning progress visible in responsive representations', () => {
        const wrapper = mountPanel()

        expect(wrapper.find('.roster-container').exists()).toBe(true)
        expect(wrapper.find('.roster-cards').exists()).toBe(true)
        expect(wrapper.find('.roster-table').exists()).toBe(true)
        expect(wrapper.text()).toContain('王小明')
        expect(wrapper.text()).toContain('HTML5 網頁程式開發班')
        expect(wrapper.text()).toContain('L15 Emoji 配對大作戰')
        expect(wrapper.text()).toContain('L14 接水果王')
        expect(wrapper.findAll('[data-enrollment-id="enrollment-1"]')).toHaveLength(2)
    })

    it('shows the same gap hint in both responsive roster presentations', () => {
        const wrapper = mountPanel({ items: [{ ...item, progressGaps: [{ id: 'lesson-6', sequence: 6, title: 'Lesson Six' }] }] })

        const cards = wrapper.find('.roster-cards [data-enrollment-id="enrollment-1"]')
        const tableRow = wrapper.find('.roster-table [data-enrollment-id="enrollment-1"]')
        expect(cards.text()).toContain('classroom.progress_gap_short')
        expect(tableRow.text()).toContain('classroom.progress_gap_short')
    })

    it('cycles attendance from the list without coupling it to report actions', async () => {
        const wrapper = mountPanel()
        const attendanceButton = wrapper.find('[data-enrollment-id="enrollment-1"] button[aria-label]')

        await attendanceButton.trigger('click')
        expect(wrapper.emitted('set-attendance')).toEqual([['enrollment-1', 'present']])
        expect(wrapper.emitted('quick-edit')).toBeUndefined()
    })

    it('disables attendance during saving or protected occurrences', () => {
        const saving = mountPanel({ items: [{ ...item, isSavingAttendance: true }] })
        expect(saving.find('[data-enrollment-id="enrollment-1"] button[aria-label]').attributes('disabled')).toBeDefined()

        const protectedOccurrence = mountPanel({ attendanceDisabled: true })
        expect(protectedOccurrence.find('[data-enrollment-id="enrollment-1"] button[aria-label]').attributes('disabled')).toBeDefined()
    })

    it('uses same-tab links for reports and profiles while actions keep emitting identifiers', async () => {
        const wrapper = mountPanel()
        const card = wrapper.find('.roster-cards [data-enrollment-id="enrollment-1"]')
        const buttons = card.findAll('button')
        const [reportLink, profileLink] = card.findAll('a')

        expect(reportLink?.attributes('href')).toBe('/dashboard/students/enrollment-1/reports')
        expect(reportLink?.attributes('target')).toBeUndefined()
        expect(reportLink?.attributes('rel')).toBeUndefined()
        expect(profileLink?.attributes('href')).toBe('/dashboard/student/student-1')
        expect(profileLink?.attributes('target')).toBeUndefined()
        expect(profileLink?.attributes('rel')).toBeUndefined()

        await buttons.find(button => button.text() === 'classroom.quick_edit')!.trigger('click')
        await buttons.find(button => button.text() === 'classroom.koding_check')!.trigger('click')

        expect(wrapper.emitted('quick-edit')).toEqual([['enrollment-1']])
        expect(wrapper.emitted('koding-check')).toEqual([['enrollment-1']])
    })

    it('gives quick edit and homework check pointer and keyboard focus styles in both layouts', () => {
        const actions = mountPanel().findAll('button').filter(button =>
            ['classroom.quick_edit', 'classroom.koding_check'].includes(button.text()))
        expect(actions).toHaveLength(4)
        for (const action of actions) {
            expect(action.classes()).toContain('enabled:cursor-pointer')
            expect(action.classes()).toContain('focus-visible:outline-2')
            if (action.text() === 'classroom.quick_edit') expect(action.classes()).toContain('disabled:cursor-not-allowed')
        }
    })

    it('keeps trial enrollments visible while disabling unavailable report actions', async () => {
        const wrapper = mountPanel({ items: [{ ...item, enrollmentTone: 'trial', reportAvailable: false }] })
        const card = wrapper.get('.roster-cards [data-enrollment-id="enrollment-1"]')
        expect(card.text()).toContain(item.name)
        expect(card.find('a[href="/dashboard/students/enrollment-1/reports"]').exists()).toBe(false)
        expect(card.find('button[aria-label]').attributes('disabled')).toBeDefined()
        const editButton = card.findAll('button').find(button => button.text() === 'classroom.quick_edit')!
        expect(editButton.attributes('disabled')).toBeDefined()
        await editButton.trigger('click')
        expect(wrapper.emitted('quick-edit')).toBeUndefined()
    })

    it('keeps suspended students in the roster and shows the absence reason', () => {
        const wrapper = mountPanel({ items: [{ ...item, attendanceStatus: 'absent', absenceReason: 'suspension', absenceReasonLabel: 'report.editor.absence_reasons.suspension' }] })
        const card = wrapper.get('.roster-cards [data-enrollment-id="enrollment-1"]')
        expect(card.text()).toContain('report.editor.absence_reasons.suspension')
        expect(card.find('[aria-label]').exists()).toBe(true)
    })

    it('does not create an empty profile link when no student account is available', () => {
        const wrapper = mountPanel({ items: [{ ...item, studentId: '', profileTo: null }] })
        const card = wrapper.find('.roster-cards [data-enrollment-id="enrollment-1"]')

        expect(card.findAll('a')).toHaveLength(1)
        expect(card.find('[aria-disabled="true"]').exists()).toBe(true)
    })

    it('distinguishes an empty filter result and exposes filter reset', async () => {
        const wrapper = mountPanel({ items: [], resultCount: 0, showClearFilters: true, emptyMessage: 'No matches' })
        expect(wrapper.text()).toContain('No matches')
        await wrapper.get('button').trigger('click')
        expect(wrapper.emitted('clear-filters')).toHaveLength(1)
    })
})
