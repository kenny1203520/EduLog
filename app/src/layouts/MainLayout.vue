<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCapabilityStore } from '@/stores/useCapabilityStore'
import { useRoute, useRouter } from 'vue-router'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher.vue'
import ThemeSwitcher from '@/components/ui/ThemeSwitcher.vue'
import { useFeedback } from '@/composables/useFeedback'
import { useBreadcrumbs } from '@/composables/useBreadcrumbs'
import Breadcrumbs from '@/components/ui/Breadcrumbs.vue'
import { useAccountIdentity } from '@/composables/useAccountIdentity'
import { inExtensionPanel } from '@/composables/useExtensionPanel'
import { usePendingAccounts } from '@/composables/usePendingAccounts'
import { useIdleSignOut } from '@/composables/useIdleSignOut'
import { inertOutside } from '@/composables/inertOutside'
import { authService, sessionIdleTimeoutMs } from '@/services/auth/AuthService'
import { useTutorialStore } from '@/tutorial/useTutorialStore'
import TutorialOverlay from '@/tutorial/components/TutorialOverlay.vue'
import TutorialBanner from '@/tutorial/components/TutorialBanner.vue'
import WelcomeCard from '@/tutorial/components/WelcomeCard.vue'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const tutorial = useTutorialStore()
const preferences = usePreferencesStore()
const capabilities = useCapabilityStore()
const pendingAccounts = usePendingAccounts()
const { info, reportError } = useFeedback()
const isSidebarOpen = ref(false)
const isDesktopSidebarOpen = ref(true)
/** Below the lg breakpoint the sidebar is a drawer over the page. */
const compactQuery = typeof window === 'undefined' || typeof window.matchMedia !== 'function' ? null : window.matchMedia('(max-width: 1023.98px)')
const isCompact = ref(compactQuery?.matches ?? false)
function onCompactChange(event: MediaQueryListEvent) {
    isCompact.value = event.matches
    if (!event.matches) isSidebarOpen.value = false
}
const accountMenuOpen = ref(false)
const logoutBusy = ref(false)
const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
const pendingRequests = ref(0)
const { accountDisplayName, accountInitial } = useAccountIdentity()
// In the extension side panel the panel page supplies its own header; only the content is shown.
const panel = inExtensionPanel()
const breadcrumbs = useBreadcrumbs()
/** The drawer is open over the page: everything behind it is inert until it closes. */
const drawerModal = computed(() => !panel && isCompact.value && isSidebarOpen.value)
/** A closed drawer (off screen) or a collapsed sidebar keeps its links out of the Tab order. */
const navHidden = computed(() => isCompact.value ? !isSidebarOpen.value : !isDesktopSidebarOpen.value)
const sidebar = ref<HTMLElement | null>(null)
const drawerCloseButton = ref<HTMLButtonElement | null>(null)
let drawerOpener: HTMLElement | null = null
let restorePage: (() => void) | null = null
watch(drawerModal, async open => {
    if (open) {
        drawerOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
        await nextTick()
        if (sidebar.value) restorePage = inertOutside(sidebar.value)
        drawerCloseButton.value?.focus()
    } else {
        restorePage?.()
        restorePage = null
        if (drawerOpener?.isConnected) drawerOpener.focus()
        drawerOpener = null
    }
})
/** The lesson that teaches the page on screen, offered as "How this page works". */
const pageLesson = computed(() => tutorial.active || panel ? null : tutorial.lessonForPage(typeof route.name === 'string' ? route.name : null))
function startPageLesson() {
    if (pageLesson.value) tutorial.start(pageLesson.value.id, route.fullPath)
}

function onOnline() { isOnline.value = true }
function onOffline() { isOnline.value = false }
function onRequestStart() { pendingRequests.value += 1 }
function onRequestEnd() { pendingRequests.value = Math.max(0, pendingRequests.value - 1) }
function onOfflineReady() { info('common.offline_ready') }
function onAccountKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    // A dialog opened from the drawer (the language picker) handles its own Escape.
    if (document.querySelector('dialog[open]')) return
    accountMenuOpen.value = false
    if (drawerModal.value) isSidebarOpen.value = false
}

onMounted(() => {
    void pendingAccounts.refresh()
    preferences.loadUserPreferences()
    void capabilities.ensureLoaded()
    void tutorial.loadProgress()
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('edulog:api-request-start', onRequestStart)
    window.addEventListener('edulog:api-request-end', onRequestEnd)
    window.addEventListener('edulog:pwa-offline-ready', onOfflineReady)
    window.addEventListener('keydown', onAccountKeydown)
    compactQuery?.addEventListener('change', onCompactChange)
})

onUnmounted(() => {
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    window.removeEventListener('edulog:api-request-start', onRequestStart)
    window.removeEventListener('edulog:api-request-end', onRequestEnd)
    window.removeEventListener('edulog:pwa-offline-ready', onOfflineReady)
    window.removeEventListener('keydown', onAccountKeydown)
    compactQuery?.removeEventListener('change', onCompactChange)
    restorePage?.()
})

// Sign out after 8 hours without interaction, warning five minutes ahead so open reports can save.
const idle = useIdleSignOut({
    idleTimeoutMs: sessionIdleTimeoutMs,
    keepAlive: () => authService.getSession(),
    onExpire: async () => {
        await auth.signOut().catch(() => undefined)
        auth.clearSession()
        await router.push({ path: '/login', query: { reason: 'idle' } })
    },
})
const idleMinutes = computed(() => Math.floor(idle.secondsLeft.value / 60))
const idleSeconds = computed(() => idle.secondsLeft.value % 60)

async function handleLogout() {
    if (logoutBusy.value) return
    logoutBusy.value = true
    try {
        await auth.signOut()
        router.push('/login')
    } catch (error) {
        reportError(error)
    } finally {
        logoutBusy.value = false
        accountMenuOpen.value = false
    }
}
</script>

<template>
    <div class="flex h-dvh min-h-dvh overflow-hidden bg-surface">
        <div v-if="idle.warning.value" class="fixed inset-x-3 top-3 z-50 mx-auto max-w-lg rounded-2xl border border-warning-ink/30 bg-warning-soft p-4 text-warning-ink shadow-xl" role="alertdialog" aria-live="assertive" aria-labelledby="idle-warning-title" aria-describedby="idle-warning-body" data-testid="idle-warning">
            <p id="idle-warning-title" class="font-bold">{{ $t('auth.idle_warning_title') }}</p>
            <p id="idle-warning-body" class="mt-1 text-sm">{{ $t('auth.idle_warning_body', { minutes: idleMinutes, seconds: idleSeconds }) }}</p>
            <button type="button" class="mt-3 min-h-11 rounded-xl bg-warning-fill px-4 py-2 text-sm font-bold text-white hover:bg-warning-fill-hover focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-warning-ink" @click="idle.staySignedIn()">{{ $t('auth.idle_stay') }}</button>
        </div>
        <!-- Mobile Header -->
        <div v-if="!panel"
            class="lg:hidden fixed top-0 left-0 right-0 h-16 bg-surface-raised border-b border-line z-30 flex items-center px-4 justify-between shadow-sm">
            <div class="flex items-center gap-3">
                <button type="button" @click="isSidebarOpen = !isSidebarOpen" :aria-label="$t('nav.open_menu')"
                    :aria-expanded="isSidebarOpen" aria-controls="app-sidebar"
                    class="-ml-2 flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M4 6h16M4 12h16M4 18h16" />
                    </svg>
                </button>
                <img src="/pwa-192x192.png" alt="" width="32" height="32" class="h-8 w-8 rounded-lg shadow-sm" />
                <div class="font-bold text-brand-ink text-lg">EduLog</div>
            </div>

            <div class="flex items-center gap-1">
            <button v-if="pageLesson" type="button" class="flex min-h-11 min-w-11 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" :aria-label="$t('tour.page_help')" :title="$t('tour.page_help')" @click="startPageLesson">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
            </button>
            <button type="button" class="flex min-h-11 min-w-11 items-center justify-center rounded-full bg-brand-muted text-sm font-bold text-brand-ink" :aria-label="$t('nav.account_menu')" :aria-expanded="isSidebarOpen" @click="isSidebarOpen = true; accountMenuOpen = true">
                {{ accountInitial }}
            </button>
            </div>
        </div>

        <!-- Sidebar Overlay (Mobile) -->
        <div v-if="isSidebarOpen && !panel" aria-hidden="true" @click="isSidebarOpen = false; accountMenuOpen = false"
            class="lg:hidden fixed inset-0 bg-black/50 z-40 transition-opacity"></div>

        <!-- Sidebar -->
        <aside v-if="!panel" id="app-sidebar" ref="sidebar" :inert="navHidden || undefined"
            :role="drawerModal ? 'dialog' : undefined" :aria-modal="drawerModal || undefined" :aria-label="drawerModal ? $t('nav.menu') : undefined"
            class="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col transform border-r border-line bg-surface-raised transition-all duration-300 lg:static lg:z-auto lg:max-w-none lg:transform-none"
            :class="[
                isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
                    isDesktopSidebarOpen ? 'lg:w-64' : 'lg:w-0 lg:overflow-hidden'
            ]">
            <div class="p-6 flex justify-between items-center" :class="{ 'lg:hidden': !isDesktopSidebarOpen }">
                <div class="whitespace-nowrap overflow-hidden">
                    <div class="flex items-center gap-3">
                        <img src="/pwa-192x192.png" alt="" width="40" height="40" class="w-10 h-10 rounded-xl shadow-md" />
                        <div>
                            <h1 class="text-2xl font-bold text-brand-ink">EduLog</h1>
                            <p class="text-xs text-ink-muted mt-1">{{ $t('nav.subtitle') }}</p>
                        </div>
                    </div>
                </div>
                <!-- Close Button (Mobile Only) -->
                <button ref="drawerCloseButton" type="button" @click="isSidebarOpen = false" :aria-label="$t('nav.close_menu')"
                    class="lg:hidden flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            </div>

            <!-- Subtle Divider -->
            <div class="mx-6 h-px bg-surface-muted/60"></div>
            <!-- Language Switcher in Sidebar -->
            <div class="px-6 py-2">
                <LanguageSwitcher full-width label-on-mobile align="left" />
            </div>
            <div class="px-6 py-2">
                <ThemeSwitcher full-width />
            </div>

            <!-- Font Size Switcher in Sidebar -->
            <div class="px-6 py-2">
                <div class="flex items-center justify-between bg-surface-muted rounded-xl p-1 gap-1 select-none touch-manipulation" data-tour="nav.font-size">
                    <button @click="preferences.adjustGlobalScale(-preferences.STEP)"
                        class="w-10 h-10 flex items-center justify-center rounded-lg bg-surface-raised shadow-sm text-ink-muted hover:text-brand-ink hover:bg-brand-soft transition-all font-bold text-sm">
                        -A
                    </button>
                    <div class="flex-1 text-center">
                        <span class="text-xs font-bold text-brand-ink">{{ preferences.globalFontScale }}%</span>
                    </div>
                    <button @click="preferences.adjustGlobalScale(preferences.STEP)"
                        class="w-10 h-10 flex items-center justify-center rounded-lg bg-surface-raised shadow-sm text-ink-muted hover:text-brand-ink hover:bg-brand-soft transition-all font-bold text-sm">
                        +A
                    </button>
                </div>
            </div>

            <!-- Subtle Divider -->
            <div class="mx-6 mt-2 h-px bg-surface-muted/60"></div>

            <nav class="flex-1 p-4 space-y-2 overflow-y-auto" data-tour="nav.menu">
                <router-link v-if="capabilities.can('teaching.dashboard.access')" to="/dashboard" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    exact-active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                        </svg>
                        {{ $t('nav.dashboard') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.students.access')" to="/dashboard/students" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                        {{ $t('nav.students', 'Students') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.courses.access')" to="/dashboard/courses" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                        </svg>
                        {{ $t('nav.courses') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.classrooms.access')" to="/dashboard/classrooms" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        {{ $t('nav.classrooms') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.holidays.access')" to="/dashboard/holidays" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {{ $t('nav.holidays') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.teachers.list')" to="/dashboard/teachers" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path d="M12 14l9-5-9-5-9 5 9 5z" />
                            <path
                                d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                        </svg>
                        {{ $t('nav.teachers') }}
                    </div>
                </router-link>

                <router-link v-if="capabilities.can('teaching.reports.access')" to="/dashboard/reports/incomplete" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        {{ $t('nav.incomplete_reports') }}
                    </div>
                </router-link>

                <router-link to="/dashboard/settings" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        {{ $t('nav.settings') }}
                        <span v-if="pendingAccounts.count.value > 0" class="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-danger-fill px-1.5 text-xs font-black text-white" data-testid="pending-accounts-badge">
                            {{ pendingAccounts.count.value }}<span class="sr-only">{{ $t('rbac.account_approval.pending_badge') }}</span>
                        </span>
                    </div>
                </router-link>

                <router-link to="/dashboard/tutorials" @click="isSidebarOpen = false" data-tour="nav.tutorials"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></svg>
                        {{ $t('tour.center.title') }}
                    </div>
                </router-link>

                <router-link to="/dashboard/about" @click="isSidebarOpen = false"
                    class="block px-4 py-3 rounded-xl text-ink-muted hover:bg-brand-soft hover:text-brand-ink transition font-medium"
                    active-class="bg-brand-soft/60 text-brand-ink font-bold relative before:absolute before:left-[-1rem] before:top-3 before:bottom-3 before:w-1 before:bg-brand-500 before:rounded-r-full">
                    <div class="flex items-center gap-3">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {{ $t('nav.about') }}
                    </div>
                </router-link>
            </nav>

            <!-- Subtle Divider -->
            <div class="mx-6 h-px bg-surface-muted/60"></div>

            <div class="relative p-3" data-tour="nav.account">
                <button type="button" class="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl px-2 text-left hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" :aria-expanded="accountMenuOpen" aria-haspopup="menu" @click="accountMenuOpen = !accountMenuOpen">
                    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-muted font-bold text-brand-ink">{{ accountInitial }}</span>
                    <span class="min-w-0 flex-1"><span class="block truncate text-sm font-bold text-ink">{{ accountDisplayName }}</span><span class="block truncate text-xs text-ink-muted">{{ auth.user?.email }}</span></span>
                    <svg class="h-4 w-4 shrink-0 text-ink-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M5.22 7.47a.75.75 0 011.06 0L10 11.19l3.72-3.72a.75.75 0 111.06 1.06l-4.25 4.25a.75.75 0 01-1.06 0L5.22 8.53a.75.75 0 010-1.06z" clip-rule="evenodd" /></svg>
                </button>
                <div v-if="accountMenuOpen" class="absolute bottom-full left-3 right-3 z-50 mb-2 rounded-2xl border border-line bg-surface-raised p-2 shadow-xl" role="group" :aria-label="$t('nav.account_menu')">
                    <router-link to="/dashboard/settings?tab=personal" class="block min-h-11 rounded-xl px-3 py-3 text-sm font-bold text-ink-muted hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" @click="accountMenuOpen = false; isSidebarOpen = false">{{ $t('nav.account_settings') }}</router-link>
                    <router-link to="/dashboard/tutorials" class="block min-h-11 rounded-xl px-3 py-3 text-sm font-bold text-ink-muted hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" @click="accountMenuOpen = false; isSidebarOpen = false">{{ $t('tour.center.title') }}</router-link>
                    <button type="button" @click="handleLogout" :disabled="logoutBusy" class="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold text-danger-ink hover:bg-danger-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-danger-ink disabled:opacity-50">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                    {{ logoutBusy ? $t('common.processing') : $t('nav.logout') }}
                    </button>
                </div>
            </div>
        </aside>

        <!-- Main Content -->
        <main class="relative min-w-0 flex-1 overflow-auto bg-surface transition-all duration-300 lg:pt-0" :class="panel ? 'pt-0' : 'pt-16'">
            <TutorialBanner v-if="tutorial.active" />
            <div v-if="isOnline && pendingRequests > 0" class="fixed left-0 right-0 top-0 z-[70] h-1 bg-brand-muted lg:left-64" role="status" aria-live="polite">
                <div class="h-full w-1/3 motion-safe:animate-pulse rounded-full bg-brand-700" aria-hidden="true"></div>
                <span class="sr-only">{{ $t('common.processing') }}</span>
            </div>
            <div class="sticky top-0 z-20">
            <div v-if="!isOnline" class="border-b border-warning-ink/30 bg-warning-soft px-4 py-2 text-center text-sm font-bold text-warning-ink" role="status" aria-live="polite">{{ $t('common.offline_notice') }}</div>
            <!-- Top bar: on a narrow screen it shows only for pages that have a trail. -->
            <div v-if="!panel" class="items-center gap-2 bg-surface/90 py-1 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] backdrop-blur-sm lg:flex lg:px-8 lg:py-4"
                :class="breadcrumbs.items.value.length ? 'flex' : 'hidden'">
                <button type="button" @click="isDesktopSidebarOpen = !isDesktopSidebarOpen"
                    :aria-expanded="isDesktopSidebarOpen" aria-controls="app-sidebar"
                    :aria-label="isDesktopSidebarOpen ? $t('nav.collapse') : $t('nav.expand')"
                    class="hidden min-h-11 min-w-11 p-2 -ml-2 text-ink-muted hover:text-brand-ink hover:bg-brand-soft rounded-lg transition-all items-center gap-2 group lg:flex focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
                    :title="isDesktopSidebarOpen ? $t('nav.collapse') : $t('nav.expand')">
                    <div
                        class="p-1 rounded-md border border-line bg-surface-raised group-hover:border-brand-200 transition-colors shadow-sm">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path v-if="isDesktopSidebarOpen" stroke-linecap="round" stroke-linejoin="round"
                                stroke-width="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                            <path v-else stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </div>
                    <span v-if="!isDesktopSidebarOpen"
                        class="text-sm font-bold text-ink-muted group-hover:text-brand-ink">
                        {{ $t('nav.expand') || 'Expand Menu' }}
                    </span>
                </button>
                <Breadcrumbs v-if="breadcrumbs.items.value.length" :items="breadcrumbs.items.value" :can-go-back="breadcrumbs.canGoBack.value" @back="breadcrumbs.back" />
                <button v-if="pageLesson" type="button" class="ml-auto hidden min-h-9 lg:flex shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-bold text-ink-muted hover:bg-brand-soft hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" data-testid="page-help" @click="startPageLesson">
                    <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><path d="M12 17h.01" /></svg>
                    {{ $t('tour.page_help') }}
                </button>
            </div>
            </div>

            <div class="min-w-0 px-3 pb-4 lg:px-6 lg:pb-6">
                <router-view />
            </div>
            <!-- Room to scroll the last items on a page above the tutorial card. -->
            <div v-if="tutorial.active" class="h-64" aria-hidden="true" data-testid="tutorial-scroll-space"></div>
        </main>
        <TutorialOverlay v-if="tutorial.active" />
        <WelcomeCard v-else-if="tutorial.welcomeDue && !panel && route.name !== 'tutorials'" />
    </div>
</template>
