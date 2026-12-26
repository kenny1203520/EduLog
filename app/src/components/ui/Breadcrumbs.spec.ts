import { mount, RouterLinkStub } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import Breadcrumbs from './Breadcrumbs.vue'

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))
vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/x' }), RouterLink: { name: 'RouterLink' } }))

const item = (text: string, linked = true) => ({ text, labelKey: 'label', linked, to: { name: text } })
const render = (props: Record<string, unknown>) => mount(Breadcrumbs, {
    props: { items: [item('A'), item('B', false), item('C'), item('D')], canGoBack: false, ...props },
    global: { stubs: { RouterLink: RouterLinkStub } }
})

describe('Breadcrumbs', () => {
    it('marks the current page and names a parent it cannot open without linking it', () => {
        const wrapper = render({})
        expect(wrapper.find('[aria-current="page"]').text()).toBe('D')
        expect(wrapper.findAllComponents(RouterLinkStub).map(link => link.text())).toEqual(['A', 'C', 'D'])
    })

    it('hides all but the parent and the page on a narrow screen until asked', async () => {
        const wrapper = render({})
        const hidden = () => wrapper.findAll('li.max-sm\\:hidden').map(li => li.text())
        expect(hidden()).toEqual(['A', 'B'])
        await wrapper.find('[data-test="breadcrumb-more"]').trigger('click')
        expect(hidden()).toEqual([])
    })

    it('offers the previous page only when there is one', async () => {
        expect(render({}).find('[data-test="breadcrumb-back"]').exists()).toBe(false)
        const wrapper = render({ canGoBack: true })
        await wrapper.find('[data-test="breadcrumb-back"]').trigger('click')
        expect(wrapper.emitted('back')).toHaveLength(1)
    })
})
