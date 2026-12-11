import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import KodingCodeCheckModal from './KodingCodeCheckModal.vue'
import { KodingComparisonService } from '@/services/koding/KodingComparisonService'
import { TeacherService } from '@/services/teacher/TeacherService'

const feedback = vi.hoisted(() => ({ errorKey: vi.fn(), reportError: vi.fn() }))

vi.mock('vue-i18n', () => ({
    useI18n: () => ({ t: (key: string) => key, locale: ref('en') })
}))
vi.mock('@/composables/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => ({ user: { id: 'me' } }) }))
vi.mock('@/stores/usePreferencesStore', () => ({ usePreferencesStore: () => ({ locale: 'en' }) }))
vi.mock('@/services/course/CourseCatalogService', () => ({
    CourseCatalogService: { getLessonsByCourse: vi.fn(async () => [{ id: 'lesson-3', sequence: 3, title: 'Loops' }]) }
}))
vi.mock('@/services/koding/KodingComparisonService', () => ({
    KodingComparisonService: { getStudentCandidates: vi.fn() }
}))
vi.mock('@/services/teacher/TeacherService', () => ({
    TeacherService: { getAllTeachersWithCredentials: vi.fn() }
}))

const target = { studentName: 'Target', courseId: 'course-py', courseDisplayName: 'Python', kodingAdmissionId: 'adm-9' }
const mocks = { $t: (key: string, values?: Record<string, unknown>) => `${key}${values ? ` ${JSON.stringify(values)}` : ''}` }

function enrollment(classId: string, className: string, courseId: string) {
    return { id: `e-${classId}`, status: 'regular', course_id: courseId, course_name: null, class_session_id: classId,
        class_session_name: className, classroom_name: null, koding_admission_id: null }
}

async function open() {
    const wrapper = mount(KodingCodeCheckModal, {
        props: { isOpen: false, target, initialLessonId: 'lesson-3' },
        global: { mocks, stubs: { BaseDropdown: true } }
    })
    await wrapper.setProps({ isOpen: true })
    await flushPromises()
    return wrapper
}

describe('KodingCodeCheckModal comparison picker', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        vi.mocked(TeacherService.getAllTeachersWithCredentials).mockResolvedValue([])
        vi.mocked(KodingComparisonService.getStudentCandidates).mockResolvedValue([
            { id: 's-other', name: 'Other class', enrollments: [enrollment('c-art', 'Art Tue', 'course-art')], koding_accounts: [{ id: 'k1', username: 'oa-other' }] },
            { id: 's-none', name: 'No account', enrollments: [enrollment('c-py', 'Python Mon', 'course-py')], koding_accounts: [] }
        ])
    })

    it('lists cross-class students grouped by class with same course first', async () => {
        const wrapper = await open()
        const legends = wrapper.findAll('legend').map(legend => legend.text())
        expect(legends[0]).toContain('Python Mon')
        expect(legends[0]).toContain('classroom.koding_same_course')
        expect(legends[1]).toContain('Art Tue')
    })

    it('disables students without an Orange Apple account and labels them in text', async () => {
        const wrapper = await open()
        const noAccount = wrapper.findAll('label').find(label => label.text().includes('No account'))!
        expect(noAccount.find('input[type="radio"]').attributes('disabled')).toBeDefined()
        expect(noAccount.text()).toContain('classroom.koding_no_account_note')
    })

    it('opens the check with the selected student account', async () => {
        const openSpy = vi.spyOn(window, 'open').mockReturnValue(null)
        const wrapper = await open()
        const other = wrapper.findAll('label').find(label => label.text().includes('Other class'))!
        await other.find('input[type="radio"]').setValue(true)
        expect(wrapper.text()).not.toContain('classroom.koding_no_account"')
        await wrapper.findAll('button').find(button => button.text() === 'classroom.koding_open_check')!.trigger('click')
        expect(feedback.errorKey).not.toHaveBeenCalled()
        expect(openSpy).toHaveBeenCalledWith(expect.stringContaining('user_name=oa-other'), '_blank', 'noopener,noreferrer')
        expect(openSpy.mock.calls[0]![0]).toContain('admission_id=adm-9')
        expect(openSpy.mock.calls[0]![0]).toContain('lesson=3')
    })

    it('reports a load failure without claiming the candidate has no account', async () => {
        vi.mocked(KodingComparisonService.getStudentCandidates).mockRejectedValue(new Error('boom'))
        const wrapper = await open()
        expect(feedback.reportError).toHaveBeenCalledWith(expect.any(Error), 'classroom.koding_load_candidates_failed')
        expect(wrapper.find('[role="alert"]').text()).toBe('classroom.koding_load_candidates_failed')
        expect(wrapper.text()).not.toContain('classroom.koding_no_account ')
    })
})
