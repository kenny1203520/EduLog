import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const repoRoot = resolve(process.cwd(), '..')
const platform = readFileSync(resolve(repoRoot, 'supabase/migrations/2000005_baseline_platform.sql'), 'utf8')

describe('editor security contracts', () => {
    it('scopes private realtime report rooms to report access', () => {
        const publish = platform.slice(platform.indexOf('CREATE POLICY "Report editors can publish private room messages"'))
        expect(publish).toContain('ON realtime.messages AS PERMISSIVE FOR INSERT TO authenticated')
        expect(publish.slice(0, publish.indexOf(';'))).toContain('public.can_access_occurrence_report(')
        expect(platform).toContain('CREATE POLICY reject_external_oauth ON realtime.messages AS RESTRICTIVE')
    })

    it('keeps collaboration channels private and payloads bounded', () => {
        const provider = readFileSync(resolve(repoRoot, 'app/src/services/report/CollaborationProvider.ts'), 'utf8')
        expect(provider).toContain('private: true')
        expect(provider).toContain('MAX_YJS_UPDATE_BYTES')
        expect(provider).toContain('MAX_SNAPSHOT_BYTES')
        expect(provider).toContain('decodeBoundedBase64')
    })

    it('uses optimistic concurrency for restore and conflict resolution', () => {
        const command = readFileSync(resolve(repoRoot, 'app/src/services/report/ReportCommandService.ts'), 'utf8')
        expect(command).toContain('/restore`, { expected_version: currentVersion }')
        expect(command).toContain('/conflicts/resolve`, { expected_version: expectedVersion')
        expect(command).toContain('expectedVersion is required')
    })
})