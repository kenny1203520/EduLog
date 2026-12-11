import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiV1Client, ApiV1Error, installApiSandbox } from '@/services/api/ApiV1Client'
import { createSandbox } from './sandboxBackend'
import { SandboxData } from './sandboxData'
import { SANDBOX_ROUTES } from './routes'
import { DEMO_IDS, DEMO_REPORT_ENROLLMENT, createDemoData } from './demoSeed'

const NOW = new Date('2026-12-10T08:00:00Z')

function setup() {
  const data = new SandboxData(createDemoData(NOW))
  const writes: string[] = []
  const sandbox = createSandbox(data, SANDBOX_ROUTES, (method, path) => writes.push(`${method} ${path}`))
  const call = async <T = any>(method: string, path: string, body?: unknown) => (await sandbox({ method, path, body }))!.data as T
  return { data, writes, sandbox, call }
}

afterEach(() => {
  installApiSandbox(null)
  sessionStorage.clear()
  vi.restoreAllMocks()
})

describe('tutorial sandbox backend', () => {
  it('lets identity and capability reads reach the real API', async () => {
    const { sandbox } = setup()
    await expect(sandbox({ method: 'GET', path: '/auth/me', body: undefined })).resolves.toBeNull()
    await expect(sandbox({ method: 'GET', path: '/pages/me/capabilities', body: undefined })).resolves.toBeNull()
  })

  it('refuses anything it does not implement instead of reaching the server', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { sandbox } = setup()
    const failure = await sandbox({ method: 'DELETE', path: '/students/abc', body: undefined }).catch(error => error)
    expect(failure).toBeInstanceOf(ApiV1Error)
    expect(failure).toMatchObject({ status: 501, code: 'TUTORIAL_UNSUPPORTED' })
  })

  it('keeps what the module lessons create and lists it back', async () => {
    const { call, writes } = setup()
    await call('POST', '/students', { name: '新同學' })
    expect((await call('GET', '/pages/students/overview?search=新')).map((row: { name: string }) => row.name)).toEqual(['新同學'])
    await call('POST', '/lessons', { course_id: DEMO_IDS.course, title: '加分題', sequence: 13 })
    const [course] = await call('GET', '/pages/courses/overview')
    expect(course.lessons.at(-1)).toMatchObject({ title: '加分題', sequence: 13 })
    await call('POST', '/holidays', { name: '颱風假', kind: 'closure', start_date: '2026-12-11', end_date: '2026-12-11' })
    expect((await call('GET', '/pages/holidays/overview')).map((row: { name: string }) => row.name)).toContain('颱風假')
    await call('PATCH', '/pages/me/person-profile', { nickname: '小林', unknown: 'ignored' })
    expect(await call('GET', '/pages/me/person-profile')).toMatchObject({ nickname: '小林' })
    expect(await call('GET', '/pages/me/person-profile')).not.toHaveProperty('unknown')
    expect(writes).toEqual(['POST /students', 'POST /lessons', 'POST /holidays', 'PATCH /pages/me/person-profile'])
  })

  it('rejects a holiday that ends before it starts', async () => {
    const { sandbox } = setup()
    const failure = await sandbox({ method: 'POST', path: '/holidays', body: { start_date: '2026-12-11', end_date: '2026-12-10' } }).catch(error => error)
    expect(failure).toMatchObject({ status: 400 })
  })

  it('serves the option lists the report reference panel filters by', async () => {
    const { call } = setup()
    expect((await call('GET', '/courses?limit=1000&offset=0')).map((row: any) => row.id)).toHaveLength(1)
    expect((await call('GET', '/classrooms?limit=100&offset=0'))[0].id).toBe(DEMO_IDS.classroom)
    expect((await call('GET', '/class-sessions?limit=100&offset=0'))[0].id).toBe(DEMO_IDS.session)
    const overview = await call('GET', '/pages/classrooms/overview?limit=100&offset=0&session_limit=1')
    expect(overview).toMatchObject({ count: 1, sessionCount: 1, hiddenClassroomIds: [], hiddenSessionIds: [] })
  })

  it('serves the dashboard with today\'s demo class and unfinished reports', async () => {
    const { call, data } = setup()
    const dashboard = await call('GET', `/pages/dashboard?start=${data.data.today}&end=${data.data.today}`)
    expect(dashboard.occurrences).toHaveLength(1)
    expect(dashboard.occurrences[0].class_sessions.id).toBe(DEMO_IDS.session)
    expect(dashboard.stats.pendingReportsCount).toBeGreaterThan(0)
    expect(dashboard.pendingReports.length).toBeLessThanOrEqual(3)
  })

  it('saves report edits with optimistic versions and announces the write', async () => {
    const { call, writes, data } = setup()
    const report = data.data.reports.find(row => row.enrollment_id === DEMO_REPORT_ENROLLMENT)!
    const saved = await call('PATCH', `/reports/${report.id}`, { content: '今天學會迴圈', expected_version: report.version })
    expect(saved).toMatchObject({ content: '今天學會迴圈', version: (report.version as number) })
    expect(writes).toEqual([`PATCH /reports/${report.id}`])
    await expect(call('PATCH', `/reports/${report.id}`, { content: 'x', expected_version: 0 })).rejects.toMatchObject({ status: 409, code: 'VERSION_CONFLICT' })
  })

  it('keeps changes across a reload of the page', async () => {
    const { call, data } = setup()
    const occurrence = data.data.occurrences.find(row => row.occurrence_date === data.data.today)!
    await call('PATCH', `/occurrences/${occurrence.id}`, { is_conducted: true })
    const reloaded = SandboxData.load(NOW)
    expect(reloaded.data.occurrences.find(row => row.id === occurrence.id)?.is_conducted).toBe(true)
  })

  it('lists incomplete reports with the total the page needs', async () => {
    const { sandbox } = setup()
    const answer = await sandbox({ method: 'GET', path: '/pages/reports/incomplete?days_back=90&scope=all&limit=100&offset=0', body: undefined })
    expect(answer!.meta.total).toBe((answer!.data as unknown[]).length)
    expect((answer!.data as unknown[]).length).toBeGreaterThan(0)
  })
})

describe('ApiV1Client tutorial seam', () => {
  it('answers sandboxed clients without any network request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const { sandbox } = setup()
    installApiSandbox(sandbox)
    const result = await new ApiV1Client('/api').get<{ count: number }>('/accounts/pending/count')
    expect(result.data.count).toBe(0)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('keeps unsandboxed clients on the real API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: { ok: true }, meta: {}, request_id: 'r', trace_id: '' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const { sandbox } = setup()
    installApiSandbox(sandbox)
    await new ApiV1Client('/api', { sandboxed: false }).get('/pages/me/preferences')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })
})
