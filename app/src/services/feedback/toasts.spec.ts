import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToasts, pauseToast, resumeToast, showToast, toastText, toasts } from './toasts'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
    clearToasts()
    vi.useRealTimers()
})

describe('toast store', () => {
    it('shows the newest first, once per message, and at most three', () => {
        showToast('success', 'Saved', 3000)
        expect(showToast('success', 'Saved', 3000)).toBeNull()
        showToast('info', 'One', 3000)
        showToast('info', 'Two', 3000)
        showToast('info', 'Three', 3000)
        expect(toasts.map(toast => toast.content)).toEqual(['Three', 'Two', 'One'])
    })

    it('closes after its timeout, pauses while hovered, and keeps persistent ones', () => {
        const id = showToast('success', 'Saved', 3000)!
        showToast('error', { title: 'Save failed', message: 'Offline', hint: null, code: null }, false)
        vi.advanceTimersByTime(2000)
        pauseToast(id)
        vi.advanceTimersByTime(10_000)
        expect(toasts).toHaveLength(2)
        resumeToast(id)
        vi.advanceTimersByTime(1000)
        expect(toasts.map(toast => toast.type)).toEqual(['error'])
        vi.advanceTimersByTime(60_000)
        expect(toasts).toHaveLength(1)
    })

    it('announces only the visible text', () => {
        expect(toastText({ content: { title: 'Save failed', message: 'Offline', hint: 'Try again', code: 'E1' } })).toBe('Save failed. Offline. Try again')
    })
})
