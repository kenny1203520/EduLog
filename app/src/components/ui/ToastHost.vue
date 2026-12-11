<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ErrorToast from '@/components/ui/ErrorToast.vue'
import { dismissToast, pauseToast, resumeToast, toastText, toasts, type Toast } from '@/services/feedback/toasts'

/**
 * The one place toasts appear: a named region at the top right (top centre on
 * phones), mounted once in App.vue. A modal dialog makes everything outside it
 * inert -- a toast there could not be closed or read by a screen reader -- so
 * while one is open the region moves into the topmost open dialog.
 * New toasts are announced with ariaNotify() where supported, otherwise through
 * a live region; focus never moves to a toast by itself.
 */
const { t } = useI18n()

const host = shallowRef<HTMLDialogElement | null>(null)
const politeText = ref('')
const assertiveText = ref('')
const list = ref<HTMLElement | null>(null)
/** Where focus was before it entered the toasts, to return it when the last one is closed. */
let returnFocus: HTMLElement | null = null

function topmostModalDialog(): HTMLDialogElement | null {
    const open = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')]
    return open.filter(dialog => dialog.matches(':modal')).at(-1) ?? null
}

let observer: MutationObserver | null = null
onMounted(() => {
    host.value = topmostModalDialog()
    observer = new MutationObserver(() => { host.value = topmostModalDialog() })
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
})
onBeforeUnmount(() => observer?.disconnect())

type AriaNotifyDocument = Document & { ariaNotify?: (text: string, options?: { priority?: 'normal' | 'high' }) => void }

async function announce(toast: Toast) {
    const text = toastText(toast)
    const urgent = toast.type === 'error' || toast.type === 'warning'
    const notify = (document as AriaNotifyDocument).ariaNotify
    if (notify) return notify.call(document, text, { priority: urgent ? 'high' : 'normal' })
    const target = urgent ? assertiveText : politeText
    target.value = ''
    await nextTick()
    target.value = text
}

let announced = 0
watch(() => toasts[0]?.id, id => {
    if (id === undefined || id <= announced) return
    announced = id
    void announce(toasts[0]!)
})

function onFocusIn(event: FocusEvent) {
    const from = event.relatedTarget as HTMLElement | null
    if (from && !list.value?.contains(from)) returnFocus = from
}

/** Closing the focused toast moves focus to the next one, or back to where it was. */
async function close(toast: Toast, event: Event) {
    const hadFocus = (event.currentTarget as HTMLElement).contains(document.activeElement)
    const index = toasts.indexOf(toast)
    dismissToast(toast.id)
    if (!hadFocus) return
    await nextTick()
    // The closed toast stays in the DOM while it fades out, so pick the next one from the store.
    const next = toasts[Math.min(index, toasts.length - 1)]
    const button = next && list.value?.querySelector<HTMLElement>(`[data-toast-close="${next.id}"]`)
    if (button) button.focus()
    else (returnFocus?.isConnected ? returnFocus : null)?.focus()
}

function onFocusOut(toast: Toast, event: FocusEvent) {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) resumeToast(toast.id)
}

const tone: Record<Toast['type'], string> = {
    success: 'bg-emerald-800',
    info: 'bg-sky-800',
    warning: 'bg-amber-800',
    error: 'bg-red-700',
}
const icon: Record<Toast['type'], string> = {
    success: 'M5 13l4 4L19 7',
    info: 'M12 8h.01M11 12h1v4h1',
    warning: 'M12 9v4m0 4h.01',
    error: 'M6 6l12 12M18 6L6 18',
}
</script>

<template>
    <Teleport :to="host ?? 'body'">
        <section class="toast-host pointer-events-none fixed inset-x-3 top-3 z-[200] flex flex-col items-center sm:inset-x-auto sm:right-4 sm:top-4 sm:items-end"
            role="region" :aria-label="t('common.notifications')" data-over-modal>
            <ol ref="list" class="flex w-full max-w-sm flex-col gap-2" @focusin="onFocusIn">
                <TransitionGroup name="toast">
                    <li v-for="toast in toasts" :key="toast.id" :data-toast-type="toast.type"
                        class="pointer-events-auto flex w-full items-start gap-3 rounded-xl px-4 py-3 text-white shadow-lg ring-1 ring-black/10"
                        :class="tone[toast.type]"
                        @mouseenter="pauseToast(toast.id)" @mouseleave="resumeToast(toast.id)"
                        @focusin="pauseToast(toast.id)" @focusout="onFocusOut(toast, $event)">
                        <svg class="mt-0.5 h-5 w-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                            <circle v-if="toast.type !== 'success'" cx="12" cy="12" r="9.5" stroke-width="2" />
                            <path :d="icon[toast.type]" />
                        </svg>
                        <p v-if="typeof toast.content === 'string'" class="min-w-0 flex-1 text-sm font-bold leading-snug">{{ toast.content }}</p>
                        <ErrorToast v-else class="flex-1" v-bind="toast.content"
                            :labels="{ details: t('errors.toast.details'), copy: t('errors.toast.copy'), copied: t('errors.toast.copied') }" />
                        <button type="button" :data-toast-close="toast.id" :aria-label="t('common.dismiss_notification')"
                            class="-mr-2 -mt-1 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/90 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            @click="close(toast, $event)">
                            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                        </button>
                    </li>
                </TransitionGroup>
            </ol>
            <!-- Fallback announcements where document.ariaNotify() is missing. -->
            <p class="sr-only" aria-live="polite">{{ politeText }}</p>
            <p class="sr-only" aria-live="assertive">{{ assertiveText }}</p>
        </section>
    </Teleport>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
    transition: opacity 180ms ease, transform 180ms ease;
}
.toast-enter-from,
.toast-leave-to {
    opacity: 0;
    transform: translateY(-8px);
}
@media (prefers-reduced-motion: reduce) {
    .toast-enter-active,
    .toast-leave-active { transition: opacity 120ms linear; }
    .toast-enter-from,
    .toast-leave-to { transform: none; }
}
</style>
