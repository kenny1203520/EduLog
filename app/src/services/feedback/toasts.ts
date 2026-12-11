import { shallowReactive } from 'vue'
import { MAX_TOASTS, toastSignature } from '@/services/errors/describeError'

export type ToastType = 'success' | 'info' | 'warning' | 'error'

/** What an error toast shows: what failed, why, what to do next and a code for support. */
export interface ErrorToastContent {
    title: string | null
    message: string
    hint: string | null
    code: string | null
}

export interface Toast {
    id: number
    type: ToastType
    /** Already translated: plain text, or the parts of an error toast. */
    content: string | ErrorToastContent
    /** Milliseconds before it closes by itself; false keeps it until closed. */
    timeout: number | false
}

/** Toasts on screen, newest first. ToastHost (mounted once in App.vue) renders them. */
export const toasts = shallowReactive<Toast[]>([])

const timers = new Map<number, { handle: ReturnType<typeof setTimeout> | null; remaining: number; startedAt: number }>()
let nextId = 1

/** The text a screen reader announces for a toast (its visible text, nothing else). */
export function toastText(toast: Pick<Toast, 'content'>): string {
    const { content } = toast
    return typeof content === 'string' ? content : [content.title, content.message, content.hint].filter(Boolean).join('. ')
}

/**
 * Shows a toast. The same message already on screen is not shown twice, and
 * past MAX_TOASTS the oldest one closes. Works without a component instance,
 * so global error handlers can use it.
 */
export function showToast(type: ToastType, content: Toast['content'], timeout: number | false): number | null {
    const signature = toastSignature(type, content)
    if (toasts.some(existing => toastSignature(existing.type, existing.content) === signature)) return null
    const toast: Toast = { id: nextId++, type, content, timeout }
    toasts.unshift(toast)
    while (toasts.length > MAX_TOASTS) dismissToast(toasts.at(-1)!.id)
    if (timeout !== false) {
        timers.set(toast.id, { handle: null, remaining: timeout, startedAt: 0 })
        resumeToast(toast.id)
    }
    return toast.id
}

export function dismissToast(id: number) {
    const timer = timers.get(id)
    if (timer?.handle) clearTimeout(timer.handle)
    timers.delete(id)
    const index = toasts.findIndex(toast => toast.id === id)
    if (index >= 0) toasts.splice(index, 1)
}

/** Stops the countdown while the toast is hovered or focused. */
export function pauseToast(id: number) {
    const timer = timers.get(id)
    if (!timer?.handle) return
    clearTimeout(timer.handle)
    timer.handle = null
    timer.remaining = Math.max(1000, timer.remaining - (Date.now() - timer.startedAt))
}

export function resumeToast(id: number) {
    const timer = timers.get(id)
    if (!timer || timer.handle) return
    timer.startedAt = Date.now()
    timer.handle = setTimeout(() => dismissToast(id), timer.remaining)
}

/** For tests: closes every toast. */
export function clearToasts() {
    for (const toast of [...toasts]) dismissToast(toast.id)
}
