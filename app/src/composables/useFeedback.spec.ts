import { describe, expect, it, vi, beforeEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { ApiV1Error } from '@/services/api/ApiV1Client'

const showToast = vi.hoisted(() => vi.fn())
vi.mock('@/services/feedback/toasts', () => ({ showToast }))
vi.mock('vue-i18n', () => ({
    useI18n: () => ({
        t: (key: string) => `t:${key}`,
        te: (key: string) => key === 'errors.hints.permission_denied' || key === 'errors.hints.network',
    }),
}))

import { useFeedback } from './useFeedback'

beforeEach(() => vi.clearAllMocks())

describe('useFeedback', () => {
    it('uses per-type durations', () => {
        const feedback = useFeedback()
        feedback.success('common.saved')
        feedback.info('common.info')
        feedback.warning('common.warn')
        expect(showToast).toHaveBeenCalledWith('success', 't:common.saved', 3000)
        expect(showToast).toHaveBeenCalledWith('info', 't:common.info', 4000)
        expect(showToast).toHaveBeenCalledWith('warning', 't:common.warn', 6000)
    })

    it('shows already-translated text, keeping errors until closed', () => {
        const feedback = useFeedback()
        feedback.notify('success', 'Saved')
        feedback.notify('error', 'Offline')
        expect(showToast).toHaveBeenCalledWith('success', 'Saved', 3000)
        expect(showToast).toHaveBeenCalledWith('error', { title: null, message: 'Offline', hint: null, code: null }, false)
    })

    it('shows what failed, why, what to do next and a support code', () => {
        useFeedback().reportError(new ApiV1Error(403, { error: { code: 'PERMISSION_DENIED', message: 'English', request_id: 'req-9', trace_id: 't' } }), 'student.errors.add_contact_failed')
        const [type, content, timeout] = showToast.mock.calls[0]!
        expect(type).toBe('error')
        expect(content).toMatchObject({
            title: 't:student.errors.add_contact_failed',
            message: 't:errors.permission_denied',
            hint: 't:errors.hints.permission_denied',
            code: 'PERMISSION_DENIED · req-9',
        })
        expect(JSON.stringify(content)).not.toContain('English')
        // A missing permission needs the user to act, so it stays.
        expect(timeout).toBe(false)
    })

    it('lets ordinary errors close after 8 seconds', () => {
        useFeedback().errorKey('student.errors.email_invalid')
        expect(showToast).toHaveBeenCalledWith('error', { title: null, message: 't:student.errors.email_invalid', hint: null, code: null }, 8000)
    })

    it('can keep any error until it is closed', () => {
        useFeedback().errorKey('common.save_error', undefined, { persistent: true })
        expect(showToast.mock.calls[0]![2]).toBe(false)
    })
})

describe('error toast entry point', () => {
    function sourceFiles(dir: string): string[] {
        return readdirSync(dir).flatMap(name => {
            const path = join(dir, name)
            if (statSync(path).isDirectory()) return sourceFiles(path)
            return /\.(vue|ts)$/.test(name) && !name.endsWith('.spec.ts') ? [path] : []
        })
    }

    // Only useFeedback shows toasts (plus main.ts's last-resort error handler,
    // which runs without a component), so every message is translated.
    it('keeps every toast behind useFeedback', () => {
        const root = resolve(process.cwd(), 'src')
        const allowed = new Set(['composables/useFeedback.ts', 'main.ts', 'components/ui/ToastHost.vue'])
        const offenders = sourceFiles(root)
            .map(path => [relative(root, path).replace(/\\/g, '/'), readFileSync(path, 'utf8')] as const)
            .filter(([path, source]) => !allowed.has(path) && /from ['"]@\/services\/feedback\/toasts['"]/.test(source))
            .map(([path]) => path)
        expect(offenders).toEqual([])
    })
})
