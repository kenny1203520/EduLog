import { mount, flushPromises } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import ClassroomRoleAssignmentsPanel from './ClassroomRoleAssignmentsPanel.vue'

vi.mock('vue-i18n', () => ({
    createI18n: () => ({ global: { locale: { value: 'en' }, t: (key: string) => key } }),
    useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } })
}))
vi.mock('@/composables/useFeedback', () => ({ useFeedback: () => ({ success: vi.fn() }) }))
vi.mock('@/components/rbac/EffectiveTeachingRoles.vue', () => ({ default: { template: '<div />' } }))
vi.mock('@/services/auth/AuthUserSearchService', () => ({ AuthUserSearchService: {} }))
vi.mock('@/services/rbac/RoleService', () => ({ RoleService: {
    canManageRoleScope: async () => true,
    getRolesForScope: async () => [{ id: 'r', name: 'Lead', code: 'lead' }]
} }))
vi.mock('@/services/rbac/ClassroomRoleAssignmentService', () => ({ ClassroomRoleAssignmentService: {
    list: async () => ({ total: 1, canListUsers: true, data: [{ id: 'x', user_id: 'u', role_id: 'r', effective_from: '2020-01-01', effective_to: null, user: { email: 'amy@example.com', display_name: 'Amy' } }] })
} }))

const render = async () => {
    const wrapper = mount(ClassroomRoleAssignmentsPanel, { props: { classroomId: 'room' }, global: { stubs: { SearchableSelect: true, Pagination: true } } })
    await flushPromises()
    return wrapper
}

describe('ClassroomRoleAssignmentsPanel', () => {
    it('opens the editor inside the row being edited and closes it again', async () => {
        const wrapper = await render()
        const edit = () => wrapper.find('li button[aria-expanded]')
        await edit().trigger('click')
        expect(wrapper.findAll('form')).toHaveLength(1)
        expect(wrapper.find('li form').exists()).toBe(true)
        expect(edit().attributes('aria-expanded')).toBe('true')
        await edit().trigger('click')
        expect(wrapper.find('form').exists()).toBe(false)
    })

    it('adds at the top of the list with a single form', async () => {
        const wrapper = await render()
        await wrapper.find('header button').trigger('click')
        expect(wrapper.findAll('form')).toHaveLength(1)
        expect(wrapper.findAll('li')[0]!.find('form').exists()).toBe(true)
    })
})
