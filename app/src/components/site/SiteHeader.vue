<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher.vue'
import ThemeSwitcher from '@/components/ui/ThemeSwitcher.vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useAccountIdentity } from '@/composables/useAccountIdentity'

export interface SiteSection {
    id: string
    label: string
}

/** In-page anchors for the nav. With none (legal pages), the header has no nav. */
const props = withDefaults(defineProps<{ sections?: SiteSection[] }>(), { sections: () => [] })

const auth = useAuthStore()
const { accountDisplayName, accountInitial } = useAccountIdentity()

/** Served from public/; bound so the build does not try to import it. */
const LOGO_SRC = '/pwa-192x192.png'
const header = ref<HTMLElement | null>(null)
const row = ref<HTMLElement | null>(null)
const menu = ref<HTMLElement | null>(null)

function isOpen(element: HTMLElement): boolean {
    try {
        return element.matches(':popover-open')
    } catch {
        return false
    }
}

let measuredWidth = 0
/**
 * Shows the nav inline when the whole row fits and as a popover menu when it
 * does not. Collapsed, it remeasures only when the header grows, so a shrinking
 * window does not flip the layout back and forth.
 */
function syncLayout() {
    const headerEl = header.value
    const rowEl = row.value
    const menuEl = menu.value
    if (!headerEl || !rowEl || !menuEl) return
    const width = headerEl.clientWidth
    const wide = headerEl.classList.contains('is-wide')
    if (!wide && width <= measuredWidth) {
        measuredWidth = width
        return
    }
    measuredWidth = width
    const wasOpen = isOpen(menuEl)
    headerEl.classList.add('is-measuring', 'is-wide')
    menuEl.removeAttribute('popover')
    const fits = rowEl.scrollWidth <= rowEl.clientWidth
    if (!fits) {
        headerEl.classList.remove('is-wide')
        menuEl.setAttribute('popover', 'auto')
        if (wasOpen) menuEl.showPopover?.()
    }
    requestAnimationFrame(() => headerEl.classList.remove('is-measuring'))
}

function closeMenu() {
    const menuEl = menu.value
    if (menuEl && isOpen(menuEl)) menuEl.hidePopover?.()
}

let observer: ResizeObserver | undefined
onMounted(() => {
    if (!props.sections.length) return
    if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
        import('@oddbird/popover-polyfill').catch(() => undefined)
    }
    syncLayout()
    if (typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(syncLayout)
    if (header.value) observer.observe(header.value)
    if (menu.value) observer.observe(menu.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
    <header ref="header" class="site-header sticky top-0 z-40 print:hidden border-b border-line bg-surface/90 backdrop-blur-md">
        <div ref="row" class="site-header-row mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
            <router-link to="/"
                class="flex min-h-11 items-center gap-2.5 rounded-xl text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink">
                <img :src="LOGO_SRC" alt="" width="40" height="40" class="h-10 w-10 rounded-xl border border-line" />
                <span class="text-xl font-extrabold tracking-tight max-[399px]:sr-only">EduLog</span>
            </router-link>

            <nav v-if="sections.length" class="site-nav ms-auto" :aria-label="$t('site.nav.label')">
                <button type="button" class="menu-button flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-ink transition-colors duration-200 hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink"
                    popovertarget="site-menu" aria-controls="site-menu">
                    <svg class="h-5 w-5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16" />
                    </svg>
                    <span class="max-[479px]:sr-only">{{ $t('site.nav.menu') }}</span>
                </button>
                <ul id="site-menu" ref="menu" class="site-menu" popover="auto">
                    <li v-for="section in sections" :key="section.id">
                        <a :href="`#${section.id}`" class="nav-link" @click="closeMenu">{{ section.label }}</a>
                    </li>
                </ul>
            </nav>

            <div class="flex shrink-0 items-center gap-2 sm:gap-3" :class="sections.length ? '' : 'ms-auto'">
                <ThemeSwitcher variant="button" />
                <LanguageSwitcher align="right" />
                <router-link v-if="auth.isAuthenticated" :to="{ name: 'dashboard' }"
                    :aria-label="$t('site.open_app_as', { name: accountDisplayName })"
                    class="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-transparent bg-ink py-1.5 pl-1.5 pr-4 font-bold text-surface transition-colors duration-200 hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink">
                    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface text-sm font-extrabold text-ink" aria-hidden="true">{{ accountInitial || '?' }}</span>
                    <span>{{ $t('site.open_app') }}</span>
                </router-link>
                <router-link v-else to="/login"
                    class="flex min-h-11 items-center justify-center rounded-xl border border-transparent bg-ink px-4 font-bold text-surface transition-colors duration-200 hover:bg-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink sm:px-5">
                    {{ $t('site.sign_in') }}
                </router-link>
            </div>
        </div>
    </header>
</template>

<style scoped>
/* Keep the row's natural width measurable. */
.site-header-row > * {
    flex-shrink: 0;
    white-space: nowrap;
}

.is-measuring * {
    transition: none !important;
}

.menu-button {
    anchor-name: --site-menu-button;
}

.site-menu {
    position: fixed;
    inset: auto;
    /* Without anchor positioning the menu sits just below the header. */
    inset-block-start: 4.5rem;
    inset-block-start: anchor(--site-menu-button bottom);
    inset-inline-end: 1rem;
    inline-size: min(80dvw, 20rem);
    max-inline-size: calc(100dvw - 2rem);
    block-size: fit-content;
    max-block-size: calc(100dvh - 6rem);
    margin: 0.5rem 0 0;
    overflow: auto;
    padding: 0.5rem;
    border: 1px solid var(--color-line);
    border-radius: 1rem;
    background: var(--color-surface-raised);
    color: var(--color-ink);
    box-shadow: 0 20px 40px -12px rgb(15 23 42 / 0.25);
    list-style: none;
}

@supports not selector(:popover-open) {
    .site-menu[popover]:not(.\:popover-open) {
        display: none;
    }
}

.nav-link {
    display: flex;
    align-items: center;
    min-block-size: 2.75rem;
    padding-inline: 0.875rem;
    border-radius: 0.75rem;
    font-weight: 600;
    color: var(--color-ink);
    text-decoration: none;
    transition: background-color 200ms, color 200ms;
}

.nav-link:hover {
    background: var(--color-brand-soft);
    color: var(--color-brand-ink);
}

.nav-link:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 2px;
}

.is-wide .menu-button {
    display: none;
}

.is-wide .site-menu {
    position: static;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    inline-size: auto;
    max-inline-size: none;
    block-size: auto;
    max-block-size: none;
    overflow: visible;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
}

.is-wide .nav-link {
    color: var(--color-ink-muted);
}

.is-wide .nav-link:hover {
    color: var(--color-brand-ink);
}

.is-wide .site-menu::backdrop {
    display: none;
}
</style>
