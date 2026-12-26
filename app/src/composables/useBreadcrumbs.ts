import { computed, onScopeDispose, shallowRef, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCapabilityStore } from '@/stores/useCapabilityStore'
import { breadcrumbTrail, type CrumbContext } from '@/utils/breadcrumbs'

const context = shallowRef<CrumbContext>({})

/** Called by a page to name its crumbs; cleared when the page goes away. */
export function useCrumbContext(source: () => CrumbContext) {
    watchEffect(() => { context.value = source() })
    onScopeDispose(() => { context.value = {} })
}

export function useBreadcrumbs() {
    const route = useRoute()
    const router = useRouter()
    const capabilities = useCapabilityStore()
    const items = computed(() => breadcrumbTrail(String(route.name ?? ''), route.params, context.value).map(item => {
        const capability = router.resolve(item.to).meta.capability
        // A parent this account cannot open is named, not linked.
        return { ...item, linked: typeof capability !== 'string' || capabilities.can(capability) }
    }))
    // Vue Router records the previous in-app page here; an installed app has no
    // back button of its own, and a cold start has nowhere to go back to.
    const canGoBack = computed(() => Boolean(route.fullPath && window.history.state?.back))
    return { items, canGoBack, back: () => router.back() }
}
