import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createAggregateRouter } from './aggregateRouter.js'

const source = readFileSync(resolve(process.cwd(), 'src/routes/pages/aggregateRouter.ts'), 'utf8')

describe('aggregate API contract', () => {
  it('uses the authenticated Supabase client and explicit fields', () => {
    expect(source).toContain('req.db')
    expect(source).toContain("db.rpc('get_classrooms_overview'")
    expect(source).not.toContain("select('*')")
  })

  it('exposes page read models without restoring the removed aggregate aliases', () => {
    expect(source).toContain("router.get('/pages/me/preferences', wrap(preferences))")
    expect(source).toContain("router.get('/pages/classrooms/overview', wrap(classroomManager))")
    expect(source).toContain("router.get('/pages/holidays/overview', wrap(holidays))")
    expect(source).toContain("router.get('/pages/reports/incomplete', wrap(incomplete))")
    expect(source).toContain("router.get('/pages/dashboard', wrap(dashboard))")
    expect(source).toContain("router.get('/pages/courses/overview', wrap(coursesOverview))")
    expect(source).toContain("router.get('/pages/students/overview', wrap(studentsOverview))")
    expect(source).toContain("router.get('/pages/students/:studentId/profile', wrap(studentProfile))")
    expect(source).toContain("router.get('/pages/teachers/overview', wrap(teachersOverview))")
    expect(source).toContain("router.get('/pages/class-sessions/:sessionId/workspace', wrap(classSessionWorkspace))")
    expect(source).not.toContain('/aggregates/')
    expect(source).not.toContain("router.get('/dashboard'")
  })

  it('routes student and enrollment report lists to handlers using their matching IDs', () => {
    expect(source).toContain("router.get('/pages/students/:studentId/reports', wrap(studentReports))")
    expect(source).toContain("router.get('/pages/enrollments/:enrollmentId/reports', wrap(studentReportsPage))")
  })

  it('keeps nested class session selects balanced for PostgREST', () => {
    expect(source).toContain('class_sessions(id,name,classroom_id,classrooms(id,name)))')
  })

  it('segments Dashboard reads into independently scoped RLS queries', () => {
    expect(source).toContain("db.rpc('get_dashboard_counts'")
    expect(source).toContain("loadIncompleteReports(req, pendingQuery, teacher, 'dashboard.pending_reports')")
    expect(source).toContain("loadDashboardOccurrences(req, query.start, query.end, teacher)")
    expect(source).not.toContain("db.rpc('get_dashboard_page'")
    expect(source).not.toContain('edulog-dashboard-diagnostics')
    expect(source).toContain("'dashboard', null, 'dashboard.permission'")
    expect(source).toContain("'dashboard.counts'")
    expect(source).toContain("'dashboard.pending_reports'")
    expect(source).toContain("'dashboard.occurrences'")
    expect(source).toContain('database_error_code')
  })

  it('scopes the dashboard schedule by per-class modes and teaching assignment instead of attendance', () => {
    expect(source).toContain("db.rpc('resolve_dashboard_schedule_modes', { p_user_id: req.user!.id, p_class_session_ids: sessionIds })")
    expect(source).toContain("db.from('class_session_teachers').select('class_session_id,effective_from,effective_to').eq('teacher_id', teacherId)")
    expect(source).toContain('filterOccurrencesByScheduleModes(rows, modes, assignments).slice(0, DASHBOARD_OCCURRENCE_LIMIT)')
    expect(source).not.toContain('hasDashboardScheduleAll')
    expect(source).toContain(".not('status', 'in', '(cancelled,rescheduled)')")
    expect(source).not.toContain("eq('is_conducted', true)")
    expect(source).not.toContain('isTeacherPresent')
  })

  it('orders enrollment reports by the parent lesson date rather than only the embedded rows', () => {
    expect(source).toContain("orderByRelation(reportsQuery, 'class_occurrences', 'occurrence_date', !descending)")
    expect(source).not.toContain('foreignTable')
  })

  it('validates dashboard date ranges before calling the database', () => {
    expect(source).toContain('start and end must be provided together')
    expect(source).toContain('end must not be earlier than start')
    expect(source).toContain('date range must not exceed 31 days')
  })

  it('uses scoped permission checks and explicit safe projections for new page read models', () => {
    expect(source).toContain("requirePagePermission(req, 'teaching.courses.access', 'courses-overview')")
    expect(source).toContain("requirePagePermission(req, 'teaching.students.access', 'students-overview')")
    expect(source).toContain("requirePagePermission(req, 'teaching.dashboard.access', 'dashboard'")
    expect(source).toContain("authorizeResource(req, resources.students, 'teaching.student_personal.read', studentId)")
    expect(source).not.toContain('authorizeCollection')
    expect(source).toContain("db.rpc('get_students_overview'")
    expect(source).toContain("'students_overview.read'")
    expect(source).toContain("authorizeResource(req, resources.students, 'teaching.students.read', studentId)")
    expect(source).toContain("db.rpc('get_student_profile_page', { p_student_id: studentId })")
    expect(source).toContain("'student_profile.read'")
    expect(source).toContain("authorizeResource(req, resources['class-sessions'], 'teaching.class_sessions.read', sessionId)")
    expect(source).toContain("db.rpc('get_courses_overview'")
    expect(source).toContain("db.rpc('get_teachers_overview'")
    expect(source).toContain("db.rpc('get_incomplete_reports_page'")
    expect(source).toContain('p_search: query.search')
    expect(source).toContain('p_sort: query.sort')
    expect(source).toContain("sort: query.sort")
    expect(source).toContain('limit: 3')
    expect(source).toContain("db.rpc('get_holidays_overview'")
    expect(source).toContain("db.rpc('get_class_session_workspace'")
    expect(source).toContain('p_occurrence_date: query.occurrence_date ?? null')
    expect(source).toContain('roster_date: rosterDate')
    expect(source).toContain("'courses_overview.read'")
    expect(source).toContain("'teachers_overview.read'")
    expect(source).not.toContain('classrooms(id,name,address)')
    expect(source).not.toContain('id,name,color,address,phone')
    expect(source).toContain("router.get('/pages/students/:studentId/private-details'")
    expect(source).toContain("router.get('/pages/teachers/:teacherId/private-details'")
    expect(source).not.toContain('student_credentials(')
    expect(source).not.toContain("select('*')")
    expect(source).not.toContain('password,student_id,platform')
  })

  it('uses database pagination for classrooms and aliases nested schedule rules for page DTOs', () => {
    expect(source).toContain("db.rpc('get_classrooms_overview'")
    expect(source).toContain("'classrooms_overview.read'")
    expect(source).toContain('classroomTotal')
    expect(source).toContain('visibleClassroomCount')
    expect(source).toContain('hiddenClassroomCount')
    expect(source).toContain('sessionTotal')
    expect(source).toContain('visibleSessionCount')
    expect(source).toContain('hiddenSessionCount')
  })
})

describe('enrollment reports page', () => {
  function pageRequest(allowed: boolean) {
    const started: string[] = []
    let release = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const db = {
      rpc: async () => ({ data: allowed, error: null }),
      from: (table: string) => {
        const builder: any = {
          select: () => builder, eq: () => builder, order: () => builder,
          maybeSingle: () => builder, range: () => builder,
          then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => {
            started.push(table)
            return gate.then(() => ({ data: table === 'enrollments' ? { id: 'e' } : [], error: null, count: 0 })).then(resolve, reject)
          },
        }
        return builder
      },
    }
    const req: any = { params: { enrollmentId: '10000000-0000-4000-8000-000000000001' }, query: {}, db, user: { id: 'user-1' }, requestId: 'r', traceId: 't' }
    const handler = createAggregateRouter().stack.find((layer: any) => layer.route?.path === '/pages/enrollments/:enrollmentId/reports')!.route!.stack[0]!.handle
    const done = new Promise<{ error?: any }>((resolve) => {
      const res: any = { status() { return this }, set() { return this }, setHeader() {}, json: () => resolve({}) }
      handler(req, res, (error: unknown) => resolve({ error }))
    })
    return { started, release, done }
  }

  it('reads the enrollment and its reports together once access is confirmed', async () => {
    const request = pageRequest(true)
    await new Promise((resolve) => setTimeout(resolve))
    expect(request.started).toEqual(['enrollments', 'occurrence_reports'])
    request.release()
    expect((await request.done).error).toBeUndefined()
  })

  it('reads nothing without access', async () => {
    const request = pageRequest(false)
    expect((await request.done).error).toMatchObject({ status: 404 })
    expect(request.started).toEqual([])
  })
})
