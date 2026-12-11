import { reactive } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = reactive({ loading: false, accountDisabled: false, isAuthenticated: false, accountPending: false, initialize: vi.fn() })

vi.mock('@/stores/useAuthStore', () => ({ useAuthStore: () => auth }))
vi.mock('@/stores/useCapabilityStore', () => ({
    useCapabilityStore: () => ({ ensureLoaded: async () => undefined, can: () => true }),
}))
// The guard is under test, not the pages.
vi.mock('@/views/LoginView.vue', () => ({ default: { render: () => null } }))

const { default: router } = await import('./index')

async function visit(path: string) {
    await router.push(path)
    return router.currentRoute.value
}

describe('router', () => {
    beforeEach(async () => {
        Object.assign(auth, { isAuthenticated: false, accountPending: false, accountDisabled: false })
        await router.replace('/')
    })

    it.each([false, true])('renders the not-found page for an unknown path (signed in: %s)', async (signedIn) => {
        auth.isAuthenticated = signedIn

        const route = await visit('/no-such-page?x=1')

        expect(route.name).toBe('not-found')
        expect(route.fullPath).toBe('/no-such-page?x=1')
        expect(route.meta.noindex).toBe(true)
    })

    it('renders not-found for an unknown path under a signed-in section instead of asking to sign in', async () => {
        expect((await visit('/dashboard/no-such-page')).name).toBe('not-found')
    })

    it.each(['/privacy', '/terms', '/accessibility'])('lets a signed-out visitor read %s', async (path) => {
        const route = await visit(path)

        expect(route.path).toBe(path)
        expect(route.meta.requiresAuth).toBe(false)
    })

    it.each(['/privacy', '/terms', '/accessibility', '/no-such-page'])('lets an account waiting for approval open %s', async (path) => {
        Object.assign(auth, { isAuthenticated: true, accountPending: true })

        expect((await visit(path)).path).toBe(path)
    })

    it('still keeps an account waiting for approval out of the app', async () => {
        Object.assign(auth, { isAuthenticated: true, accountPending: true })

        expect((await visit('/dashboard')).name).toBe('account-pending')
    })
})
