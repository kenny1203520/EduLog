import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createOccurrenceRouter } from './occurrenceRouter.js'

describe('occurrence generation API contract', () => {
  it('uses scoped permission, bounded date input, idempotency and an insert-only upsert', () => {
    const source = readFileSync(new URL('./occurrenceRouter.ts', import.meta.url), 'utf8')
    expect(source).toContain("'/occurrences/generate'")
    expect(source).toContain("teaching.occurrences.create")
    expect(source).toContain('skip_existing_dates')
    expect(source).toContain("onConflict: 'class_session_id,occurrence_date'")
    expect(source).not.toContain('teacher_attendance: previous?.teacher_attendance')
    expect(source).toContain('idempotency(req')
  })
})

const sessionId = '10000000-0000-4000-8000-000000000002'

/** class_occurrences as a table keyed by date, honouring the upsert's conflict option. */
function generationBackend(existing: Array<Record<string, unknown>>) {
  const table = new Map(existing.map((row) => [row.occurrence_date as string, { ...row }]))
  const db = {
    rpc: async () => ({ data: true, error: null }),
    from: (name: string) => {
      if (name === 'class_sessions') {
        const builder: any = {
          select: () => builder,
          eq: () => builder,
          maybeSingle: async () => ({ data: { id: sessionId, time_zone: 'Asia/Taipei', class_session_schedule_rules: [{ schedule_kind: 'weekly', day_of_week: 1, start_time: '18:00:00', end_time: '19:00:00' }] }, error: null }),
        }
        return builder
      }
      return {
        upsert: (rows: Array<Record<string, unknown>>, options: { ignoreDuplicates?: boolean }) => {
          const written = rows.filter((row) => !(options.ignoreDuplicates && table.has(row.occurrence_date as string)))
          for (const row of written) table.set(row.occurrence_date as string, { ...table.get(row.occurrence_date as string), ...row })
          return { select: async () => ({ data: written, error: null }) }
        },
      }
    },
  }
  const generate = async () => {
    const handler = createOccurrenceRouter().stack.find((layer: any) => layer.route?.path === '/occurrences/generate')!.route!.stack[0]!.handle
    const req: any = {
      body: { class_session_id: sessionId, start_date: '2026-10-05', end_date: '2026-10-26' },
      method: 'POST', originalUrl: '/api/occurrences/generate', requestId: 'request-1', traceId: 'trace-1', user: { id: 'user-1' }, db,
      header: () => 'idempotency-key-123',
      adminDb: { rpc: async (rpc: string) => ({ data: rpc === 'reserve_api_idempotency' ? [{ is_replay: false }] : null, error: null }) },
    }
    return new Promise<any>((resolve, reject) => {
      const res: any = { status() { return this }, json: resolve }
      handler(req, res, reject)
    })
  }
  return { table, generate }
}

describe('occurrence generation over existing lessons', () => {
  const lessons = [
    { occurrence_date: '2026-10-05', status: 'cancelled', original_start_time: '17:00:00', original_end_time: '18:00:00', time_zone: 'Asia/Tokyo', is_conducted: false },
    { occurrence_date: '2026-10-12', status: 'completed', original_start_time: '09:00:00', original_end_time: '10:00:00', time_zone: 'Asia/Taipei', is_conducted: true },
  ]

  it('leaves every field of existing lessons alone and reports only the new ones', async () => {
    const backend = generationBackend(lessons)

    const first = await backend.generate()

    expect([...backend.table.values()].slice(0, 2)).toEqual(lessons)
    expect(first.data.map((row: any) => row.occurrence_date)).toEqual(['2026-10-19', '2026-10-26'])
    expect(first.meta.generated).toBe(2)
    expect((await backend.generate()).meta.generated).toBe(0)
  })
})
