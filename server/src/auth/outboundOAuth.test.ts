import express from 'express'
import pino from 'pino'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createOutboundOAuthRouter } from './outboundOAuth.js'
import { requestContext } from '../http/context.js'
import { errorHandler } from '../http/errors.js'
import { testConfig } from '../test/testConfig.js'

function harness(gotrueBody: unknown, enabled = true) {
  const config = testConfig({ GOTRUE_INTERNAL_URL: 'http://gotrue.test', AUTH_OUTBOUND_OAUTH_ENABLED: enabled ? 'true' : 'false' })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(gotrueBody))
  const app = express()
  app.use(express.json(), requestContext(pino({ level: 'silent' })))
  app.use((req, _res, next) => {
    Object.assign(req, {
      user: { id: '00000000-0000-4000-8000-000000000010' },
      accessToken: 'user-token',
      db: { rpc: async () => ({ data: true, error: null }) },
    })
    next()
  })
  app.use('/outbound', createOutboundOAuthRouter(config, (_req, _res, next) => next()))
  app.use(errorHandler)
  return app
}

afterEach(() => { vi.restoreAllMocks() })

// External applications are an opt-in feature: an operator turns it on with EDULOG_AUTH_OUTBOUND_OAUTH_ENABLED.
describe('outbound OAuth when the feature is off', () => {
  const routes = [
    ['get', '/outbound/clients'],
    ['post', '/outbound/clients'],
    ['delete', '/outbound/clients/c1'],
    ['get', '/outbound/authorizations/a1'],
    ['post', '/outbound/authorizations/a1/consent'],
    ['get', '/outbound/grants'],
    ['delete', '/outbound/grants/g1'],
  ] as const

  it.each(routes)('refuses %s %s with OAUTH_SERVER_DISABLED and never calls GoTrue', async (method, path) => {
    const app = harness({ clients: [] }, false)
    const response = await request(app)[method](path).send({})
    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('OAUTH_SERVER_DISABLED')
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('is off unless the operator sets the flag', () => {
    expect(testConfig({}).AUTH_OUTBOUND_OAUTH_ENABLED).toBe(false)
  })
})

describe('outbound OAuth GoTrue responses', () => {
  it('treats a null client list (an empty Go slice) as no applications', async () => {
    const response = await request(harness({ clients: null })).get('/outbound/clients')
    expect(response.status).toBe(200)
    expect(response.body.data).toEqual({ clients: [] })
  })

  it('accepts clients whose redirect URI list is null', async () => {
    const client = { client_id: '7c7d3a52-9a0e-4b7e-9d43-2f2d5c3f7a10', client_name: 'Portal', redirect_uris: null, client_type: 'confidential' }
    const response = await request(harness({ clients: [client] })).get('/outbound/clients')
    expect(response.status).toBe(200)
    expect(response.body.data.clients[0].redirect_uris).toEqual([])
  })

  it('treats an omitted client list (GoTrue omitempty) as no applications', async () => {
    const response = await request(harness({})).get('/outbound/clients?page=1')
    expect(response.status).toBe(200)
    expect(response.body.data).toEqual({ clients: [] })
  })

  it('accepts clients whose omitempty fields are missing', async () => {
    const client = { client_id: '7c7d3a52-9a0e-4b7e-9d43-2f2d5c3f7a10', client_type: 'public', created_at: '2026-12-10T00:00:00Z' }
    const response = await request(harness({ clients: [client] })).get('/outbound/clients')
    expect(response.status).toBe(200)
    expect(response.body.data.clients[0]).toMatchObject({ client_name: '', redirect_uris: [] })
  })

  it('still rejects a malformed client list', async () => {
    const response = await request(harness({ clients: [{ client_id: 'not-a-uuid', client_type: 'public' }] })).get('/outbound/clients')
    expect(response.status).toBe(503)
    expect(response.body.error.code).toBe('OAUTH_SERVER_UNAVAILABLE')
  })

  it('accepts grants whose scopes are omitted', async () => {
    const grant = { client: { id: '7c7d3a52-9a0e-4b7e-9d43-2f2d5c3f7a10' }, granted_at: '2026-12-10T00:00:00Z' }
    const response = await request(harness([grant])).get('/outbound/grants')
    expect(response.status).toBe(200)
    expect(response.body.data[0].scopes).toEqual([])
  })

  it('treats a null grant list as no grants', async () => {
    const response = await request(harness(null)).get('/outbound/grants')
    expect(response.status).toBe(200)
    expect(response.body.data).toEqual([])
  })
})
