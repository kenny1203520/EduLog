import { describe, expect, it, vi } from 'vitest'
import { createEditorNotifier } from './notifier'

describe('editor notifier', () => {
    it('always emits structured events and only shows enabled toast notifications', () => {
        const onNotification = vi.fn()
        const showToast = vi.fn()
        const notifier = createEditorNotifier(onNotification, showToast)
        const notification = { code: 'save-failed' as const, level: 'error' as const, message: 'offline' }

        notifier.notify(notification)
        expect(onNotification).toHaveBeenCalledWith(notification)
        expect(showToast).toHaveBeenCalledWith('error', 'offline')

        notifier.setEnabled(false)
        notifier.notify(notification)
        expect(onNotification).toHaveBeenCalledTimes(2)
        expect(showToast).toHaveBeenCalledTimes(1)
    })

    it('passes the level and message to the toast', () => {
        const showToast = vi.fn()
        const notifier = createEditorNotifier(undefined, showToast)

        notifier.notify({ code: 'save-succeeded', level: 'success', message: 'Saved' })
        expect(showToast).toHaveBeenCalledWith('success', 'Saved')
    })
    it('dedupes the same report revision and error code but allows a new revision', () => {
        const showToast = vi.fn()
        const notifier = createEditorNotifier(undefined, showToast)
        const notification = {
            code: 'save-failed' as const,
            level: 'error' as const,
            message: 'offline',
            dedupeKey: 'report-1:2:request_timeout'
          }

        notifier.notify(notification)
        notifier.notify(notification)
        notifier.notify({ ...notification, dedupeKey: 'report-1:3:request_timeout' })

        expect(showToast).toHaveBeenCalledTimes(2)
    })
})
