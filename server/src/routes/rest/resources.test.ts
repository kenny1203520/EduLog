import { describe, expect, it } from 'vitest'
import { genericOperationsOf, resources, resourceSchemas } from './resources.js'

describe('student API resource boundaries', () => {
  it('accepts nullable school dates while retaining strict write validation', () => {
    const schemas = resourceSchemas['student-schools']
    const create = { student_id: 'ffe5b8ab-4657-4977-b6c9-3320da82046f', name: '高中', status: 'enrolled', grade: '高一', start_date: '2026-09-01', end_date: null }
    expect(schemas.createSchema!.parse(create)).toEqual(create)
    expect(schemas.updateSchema!.parse({ end_date: null })).toEqual({ end_date: null })
    expect(schemas.updateSchema!.parse({ name: '國中' })).toEqual({ name: '國中' })
    for (const schema of [schemas.createSchema!, schemas.updateSchema!]) {
      const base = schema === schemas.createSchema ? create : {}
      for (const end_date of ['', 'invalid', '2026/06/30']) {
        expect(schema.safeParse({ ...base, end_date }).success).toBe(false)
      }
      for (const field of ['id', 'created_at', 'updated_at']) {
        expect(schema.safeParse({ ...base, [field]: 'readonly' }).success).toBe(false)
      }
    }
  })

  it('returns report-only links and nullable scores in report list projections', () => {
    expect(resources.reports.listFields).toEqual(expect.arrayContaining([
      'external_link', 'class_participation', 'classroom_behavior',
    ]))
  })

  it('exposes the read-only source report identity on report projections', () => {
    const sourceFields = ['source_origin', 'source_admission_id', 'source_report_id']
    expect(resources.reports.fields).toEqual(expect.arrayContaining(sourceFields))
    expect(resources.reports.listFields).toEqual(expect.arrayContaining(sourceFields))
    for (const field of sourceFields) expect(resources.reports.writable).not.toContain(field)
  })

  it('registers explicit student child resources with the student permission scope', () => {
    expect(resources['student-contacts'].table).toBe('student_contacts')
    expect(resources['student-schools'].table).toBe('student_schools')
    expect(resources['student-credentials'].table).toBe('student_credentials')
    expect(resources['student-contacts'].permission).toBe('teaching.student_contacts.read')
    expect(resources['student-schools'].permission).toBe('teaching.student_schools.read')
    expect(resources['student-credentials'].permission).toBe('teaching.student_credentials.read')
  })

  it('never includes credential passwords in generic readable fields', () => {
    const credentialFields = resources['student-credentials'].fields
    const studentFields = resources.students.fields
    expect(credentialFields).not.toContain('password')
    expect(studentFields.join(',')).not.toContain('student_credentials(id,student_id,platform,username,password')
    expect(resources['student-credentials'].writable).toContain('password')
  })

  it('keeps all child resources explicitly allowlisted', () => {
    for (const key of ['student-contacts', 'student-schools', 'student-credentials']) {
      const resource = resources[key]
      expect(resource.fields.length).toBeGreaterThan(0)
      expect(resource.writable.every((field) => !['id', 'user_id', 'created_at', 'updated_at'].includes(field))).toBe(true)
      expect(resource.sortable.length).toBeGreaterThan(0)
    }
  })

  it('registers the teacher-assignment resource used by the client facade', () => {
    expect(resources['class-session-teachers'].table).toBe('class_session_teachers')
    expect(resources['class-session-teachers'].scope).toBe('session-child')
    // Schedule rules are written through class sessions; the generic resource had no caller.
    expect(resources).not.toHaveProperty('class-session-schedule-rules')
  })

  it('does not expose generic mutations for business-sensitive resources', () => {
    for (const key of ['enrollments', 'reports', 'student-suspensions', 'holidays']) {
      expect(resources[key].genericOperations).toEqual(['list', 'read'])
    }
  })

  it('leaves routes served by earlier domain routers out of the generic registry', () => {
    // rbacRouter serves every /roles route; occurrenceRouter serves GET /occurrences and /occurrences/:id;
    // sessionRouter serves GET /class-sessions/:id; studentRouter serves DELETE /students/:id.
    expect(resources).not.toHaveProperty('roles')
    expect(resources).not.toHaveProperty('occurrences')
    expect(resources['class-sessions'].genericOperations).toEqual(['list'])
    expect(resources.students.genericOperations).toEqual(['list', 'create', 'read', 'update'])
  })

  it('models holidays by referenced classroom/session scopes', () => {
    expect(resources.holidays.scope).toBe('holiday')
    expect(resources.holidays.fields).toEqual(expect.arrayContaining(['classroom_ids', 'class_session_ids']))
  })

  it('declares explicit system permissions instead of deriving them from list', () => {
    expect(resources.permissions.genericOperations).toEqual(['list', 'read'])
    expect(resources['audit-events'].genericOperations).toEqual(['list', 'read'])
    expect(resources.users.permissions).toMatchObject({ list: 'system.users.list', read: 'system.users.read' })
    expect(resources.permissions.permissions).toMatchObject({ list: 'system.permissions.read', read: 'system.permissions.read' })
    expect(resources['audit-events'].permissions).toMatchObject({ list: 'system.audit.list', read: 'system.audit.list' })
  })

  it('allows audit filters, text search, and newest-first timestamp sorting', () => {
    expect(resources['audit-events'].fields).toEqual(expect.arrayContaining([
      'actor_user_id', 'action', 'domain', 'resource', 'resource_id', 'scope_id', 'request_id', 'outcome', 'metadata', 'created_at',
    ]))
    expect(resources['audit-events'].filterable).toEqual(expect.arrayContaining([
      'actor_user_id', 'action', 'domain', 'resource', 'resource_id', 'scope_id', 'outcome', 'created_at',
    ]))
    expect(resources['audit-events'].searchable).toEqual(expect.arrayContaining(['action', 'resource', 'outcome']))
    expect(resources['audit-events'].sortable).toContain('created_at')
  })

  it('allows the system user list sort requested by the settings UI', () => {
    expect(resources.users.sortable).toEqual(expect.arrayContaining(['display_name', 'email']))
    expect(resources.users.sortable).not.toContain('password')
  })

  it('normalizes blank classroom external links while rejecting invalid URLs', () => {
    const createSchema = resourceSchemas.classrooms.createSchema!
    const updateSchema = resourceSchemas.classrooms.updateSchema!
    for (const schema of [createSchema, updateSchema]) {
      for (const value of ['', '   ']) {
        const parsed = schema.safeParse({ ...(schema === createSchema ? { name: 'Room' } : {}), external_link: value })
        expect(parsed.success).toBe(true)
        if (parsed.success) expect(parsed.data.external_link).toBeNull()
      }
      expect(schema.safeParse({ ...(schema === createSchema ? { name: 'Room' } : {}), external_link: 'https://example.com/room' }).success).toBe(true)
      expect(schema.safeParse({ ...(schema === createSchema ? { name: 'Room' } : {}), external_link: 'not-a-url' }).success).toBe(false)
    }
  })

  it('allows report queries to sort by creation time in either direction', () => {
    expect(resources.reports.sortable).toEqual(expect.arrayContaining(['created_at', 'updated_at']))
  })

  it('keeps the frontend collection projections complete without exposing student profile details', () => {
    expect(resources['class-sessions'].fields).toEqual(expect.arrayContaining(['time_zone', 'session_type', 'schedule_mode']))
    expect(resources.holidays.fields).toEqual(expect.arrayContaining(['kind', 'teacher_ids', 'time_zone']))
    expect(resources.students.listFields).not.toContain('email')
    expect(resources.students.itemFields).not.toEqual(expect.arrayContaining(['email', 'phone', 'residence_address', 'mailing_address', 'birthday']))
  })

  it('requires typed schemas for every generic write route', () => {
    for (const resource of Object.values(resources)) {
      const operations = genericOperationsOf(resource)
      if (operations.has('create')) expect(resource.createSchema, resource.route).toBeDefined()
      if (operations.has('update')) expect(resource.updateSchema, resource.route).toBeDefined()
    }
  })

  it('keeps sensitive profile fields in authorized detail projections only', () => {
    expect(resources.students.listFields).not.toEqual(expect.arrayContaining(['gov_id', 'email', 'student_credentials(id,student_id,platform,username,url,created_at,updated_at)']))
    expect(resources.students.itemFields).not.toEqual(expect.arrayContaining(['gov_id', 'email', 'phone', 'residence_address', 'mailing_address', 'birthday']))
    expect(resources.students.itemFields?.join(',')).not.toContain('student_contacts(')
    expect(resources.students.itemFields?.join(',')).not.toContain('student_schools(')
    expect(resources.students.itemFields?.join(',')).not.toContain('student_credentials(')
    expect(resources.teachers.listFields).not.toContain('gov_id')
    expect(resources.teachers.itemFields).not.toContain('gov_id')
    expect(resources.teachers.itemFields?.join(',')).not.toContain('password')
  })

  it('accepts versioned tutorial progress on the user preferences row and rejects other shapes', () => {
    const schema = resourceSchemas['user-preferences'].updateSchema!
    expect(resources['user-preferences'].writable).toContain('tutorial_state')
    const state = { v: 1, welcomeDismissedAt: '2026-12-10T08:00:00.000Z', lessons: { 'teaching.report': { completedAt: '2026-12-10T08:05:00.000Z', lastStep: 4 } } }
    expect(schema.parse({ tutorial_state: state })).toEqual({ tutorial_state: state })
    expect(schema.safeParse({ tutorial_state: { v: 1, lessons: {} } }).success).toBe(true)
    for (const bad of [
      { v: 2, lessons: {} },
      { v: 1 },
      { v: 1, lessons: { 'Bad Id': {} } },
      { v: 1, lessons: { ok: { lastStep: -1 } } },
      { v: 1, lessons: { ok: { extra: true } } },
      { v: 1, lessons: {}, welcomeDismissedAt: 'yesterday' },
      { v: 1, lessons: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`l${i}`, {}])) },
    ]) expect(schema.safeParse({ tutorial_state: bad }).success).toBe(false)
  })
})
