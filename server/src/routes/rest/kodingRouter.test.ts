import express from 'express'
import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { createKodingRouter } from './kodingRouter.js'

const candidate = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Student A',
  enrollments: [{
    id: '20000000-0000-4000-8000-000000000001', status: 'regular',
    course_id: '30000000-0000-4000-8000-000000000001', course_name: 'Python 1',
    class_session_id: '40000000-0000-4000-8000-000000000001', class_session_name: 'Mon 10:00',
    classroom_name: 'Room A', koding_admission_id: 'adm-1',
  }],
  koding_accounts: [{ id: '50000000-0000-4000-8000-000000000001', username: 'oa-a' }],
}

function setup(result: { data: unknown; error: unknown }, user: unknown = { id: 'teacher' }) {
  const rpc = vi.fn().mockResolvedValue(result)
  const app = express()
  app.use((req, _res, next) => {
    Object.assign(req, { user, db: user ? { rpc } : undefined })
    next()
  }, createKodingRouter())
  app.use(((error, _req, res, _next) => {
    res.status(error.status ?? 500).json({ code: error.code })
  }) satisfies express.ErrorRequestHandler)
  return { app, rpc }
}

describe('GET /koding/comparison-candidates', () => {
  it('returns the RPC candidates through the user client', async () => {
    const { app, rpc } = setup({ data: [candidate], error: null })
    const response = await request(app).get('/koding/comparison-candidates').expect(200)
    expect(rpc).toHaveBeenCalledWith('koding_comparison_candidates')
    expect(response.body.data).toEqual([candidate])
    expect(response.body.meta).toEqual({ total: 1 })
  })

  it('drops any field outside the candidate shape, such as a password', async () => {
    const leaky = { ...candidate, koding_accounts: [{ ...candidate.koding_accounts[0], password: 'secret' }], email: 'x@example.test' }
    const { app } = setup({ data: [leaky], error: null })
    const response = await request(app).get('/koding/comparison-candidates').expect(200)
    expect(JSON.stringify(response.body)).not.toContain('secret')
    expect(JSON.stringify(response.body)).not.toContain('x@example.test')
  })

  it('returns an empty list when the RPC returns nothing', async () => {
    const { app } = setup({ data: null, error: null })
    const response = await request(app).get('/koding/comparison-candidates').expect(200)
    expect(response.body.data).toEqual([])
  })

  it('maps a database permission error to 403', async () => {
    const { app } = setup({ data: null, error: { code: '42501', message: 'AUTH_REQUIRED' } })
    await request(app).get('/koding/comparison-candidates').expect(403)
  })

  it('requires an authenticated user', async () => {
    const { app, rpc } = setup({ data: [], error: null }, null)
    await request(app).get('/koding/comparison-candidates').expect(401)
    expect(rpc).not.toHaveBeenCalled()
  })
})
