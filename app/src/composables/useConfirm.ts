import { shallowRef } from 'vue'

export interface ConfirmRequest {
    /** Defaults to the generic 「確認」 title. */
    title?: string
    message: string
    /** Defaults to 「確認」; name the action instead where it helps ("刪除", "離開"). */
    confirmText?: string
    isDangerous?: boolean
}

interface PendingConfirm extends ConfirmRequest {
    resolve: (confirmed: boolean) => void
}

/** The one confirmation the app is asking; ConfirmHost (mounted once in App.vue) shows it. */
export const pendingConfirm = shallowRef<PendingConfirm | null>(null)

/**
 * In-app replacement for window.confirm(): opens the shared ConfirmModal and
 * resolves true on confirm, false on cancel, Escape or backdrop. A newer request
 * replaces an open one, which then resolves false.
 */
export function confirmAction(options: ConfirmRequest): Promise<boolean> {
    pendingConfirm.value?.resolve(false)
    return new Promise(resolve => {
        const request: PendingConfirm = {
            ...options,
            resolve: confirmed => {
                if (pendingConfirm.value === request) pendingConfirm.value = null
                resolve(confirmed)
            },
        }
        pendingConfirm.value = request
    })
}
