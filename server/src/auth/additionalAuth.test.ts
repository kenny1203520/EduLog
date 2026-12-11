import express, { Router } from 'express'
import pino from 'pino'
import request from 'supertest'
import { SignJWT } from 'jose'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ensureSessionAssurance, registerAdditionalAuthRoutes } from './additionalAuth.js'
import { testConfig } from '../test/testConfig.js'
import { requestContext } from '../http/context.js'
import { errorHandler } from '../http/errors.js'

const config = testConfig({
  GOTRUE_INTERNAL_URL: 'http://auth:9999',
  AUTH_MAIL_DELIVERY_ENABLED: 'true',
  AUTH_EMAIL_OTP_ENABLED: 'true',
  AUTH_MAGIC_LINK_ENABLED: 'true',
  AUTH_MFA_RECOVERY_CODES_ENABLED: 'true',
})

const userId = '00000000-0000-4000-8000-000000000042'
function signedIn(req: express.Request, _res: express.Response, next: express.NextFunction) {
  req.accessToken = req.header('x-fixture-token')
  req.cookies = { edulog_access: req.accessToken }
  req.user = { id: userId } as express.Request['user']
  next()
}

function testApp() {
  const app = express()
  const router = Router()
  app.use(express.json())
  app.use(requestContext(pino({ level: 'silent' })))
  const sendSession = vi.fn(async () => 'active' as const)
  registerAdditionalAuthRoutes(router, {
    config,
    activeAccount: signedIn,
    challengeAccount: signedIn,
    sendSession,
  })
  app.use('/api/auth', router)
  app.use(errorHandler)
  return { app, sendSession }
}

const factorId = '3ab210f1-7899-4fa7-92b9-a464492b6fe9'
const factor = { id: factorId, factor_type: 'totp', status: 'verified' }
const settings = { external: { email: true, phone: true }, sms_provider: 'twilio', saml_enabled: true }
const secret = new TextEncoder().encode('test-signing-key-for-assurance')
const tokenFor = (aal: 'aal1' | 'aal2', claims: Record<string, unknown> = {}) => new SignJWT({ aal, ...claims }).setProtectedHeader({ alg: 'HS256' }).sign(secret)
const recoveryFactor = { id: 'a0c7e4f2-6d3b-4c55-9b1e-0f6a2d9e8c11', factor_type: 'recovery_code', status: 'verified' }
/** Routes GoTrue calls by method + path; records every call. */
function stubAuth(routes: Record<string, () => Response>) {
  const calls: Array<{ method: string; path: string; auth: string | undefined; body: unknown }> = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET', path = new URL(url).pathname
    calls.push({ method, path, auth: (init.headers as Record<string, string>).authorization, body: init.body ? JSON.parse(String(init.body)) : undefined })
    const handler = routes[`${method} ${path}`]
    if (!handler) throw new Error(`unexpected ${method} ${path}`)
    return handler()
  }))
  return calls
}

afterEach(() => { vi.unstubAllGlobals() })

describe('additional auth routes', () => {
  it('does not expose whether an OTP destination has an account', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json(settings))
      .mockResolvedValueOnce(Response.json({ code: 'user_not_found' }, { status: 422 }))
    vi.stubGlobal('fetch', fetchMock)
    const { app } = testApp()
    const response = await request(app).post('/api/auth/session/otp').send({ method: 'email', email: 'unknown@example.test' })
    expect(response.status).toBe(200)
    expect(response.body.data).toEqual({ sent: true })
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ email: 'unknown@example.test', create_user: false })
  })

  it('asks for PKCE on SAML and rejects an ACS redirect outside the callback', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json(settings))
      .mockResolvedValueOnce(Response.json({ url: 'https://idp.example.test/authorize' }))
      .mockResolvedValueOnce(Response.json(settings))
      .mockResolvedValueOnce(new Response('', { status: 302, headers: { location: 'https://example.test/unrelated' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { app } = testApp()
    const login = await request(app).post('/api/auth/session/sso').send({ domain: 'example.test' })
    expect(login.status).toBe(200)
    expect(login.headers['set-cookie'][0]).toContain('edulog_passwordless=')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      domain: 'example.test', code_challenge_method: 's256', code_challenge: expect.any(String),
    })
    const callback = await request(app).post('/api/auth/sso/saml/acs').type('form').send({ SAMLResponse: 'response', RelayState: 'state' })
    expect(callback.headers.location).toBe('/login?error=link')
  })

  it('recognizes a verified factor and requires assurance before accessing application data', async () => {
    await expect(ensureSessionAssurance(config, await tokenFor('aal1'), { factors: [factor] })).rejects.toMatchObject({ code: 'MFA_REQUIRED' })
    await expect(ensureSessionAssurance(config, await tokenFor('aal2'), { factors: [factor] })).resolves.toBeUndefined()
    await expect(ensureSessionAssurance(config, await tokenFor('aal1'), {})).resolves.toBeUndefined()
  })

  it('does not require a second step for recovery codes alone or after a passkey sign-in', async () => {
    await expect(ensureSessionAssurance(config, await tokenFor('aal1'), { factors: [recoveryFactor] })).resolves.toBeUndefined()
    await expect(ensureSessionAssurance(config, await tokenFor('aal1'), { factors: [factor, recoveryFactor] })).rejects.toMatchObject({ code: 'MFA_REQUIRED' })
    const passkey = await tokenFor('aal1', { amr: [{ method: 'passkey', timestamp: 1 }] })
    await expect(ensureSessionAssurance(config, passkey, { factors: [factor] })).resolves.toBeUndefined()
    const password = await tokenFor('aal1', { amr: [{ method: 'password', timestamp: 1 }] })
    await expect(ensureSessionAssurance(config, password, { factors: [factor] })).rejects.toMatchObject({ code: 'MFA_REQUIRED' })
  })

  it('removes recovery codes with the last authenticator through the admin API', async () => {
    let remaining = [factor, recoveryFactor]
    const calls = stubAuth({
      'GET /user': () => Response.json({ factors: remaining }),
      [`DELETE /factors/${factorId}`]: () => { remaining = [recoveryFactor]; return Response.json({ id: factorId }) },
      [`DELETE /admin/users/${userId}/factors/${recoveryFactor.id}`]: () => new Response(null, { status: 204 }),
    })
    const { app } = testApp()
    await request(app).delete(`/api/auth/me/factors/${factorId}`).set('x-fixture-token', 'user-token').expect(200)
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/admin/users/${userId}/factors/${recoveryFactor.id}`, auth: 'Bearer service-role-test-key' })
  })

  it('keeps recovery codes while another authenticator exists', async () => {
    const calls = stubAuth({ 'GET /user': () => Response.json({ factors: [factor, recoveryFactor] }) })
    const { app } = testApp()
    const response = await request(app).delete('/api/auth/me/recovery-codes').set('x-fixture-token', 'user-token').expect(409)
    expect(response.body.error.code).toBe('RECOVERY_CODES_REQUIRED')
    expect(calls.every(call => call.method === 'GET')).toBe(true)
  })

  it('renames only the caller\'s own authenticator', async () => {
    const calls = stubAuth({
      'GET /user': () => Response.json({ factors: [factor, recoveryFactor] }),
      [`PUT /admin/users/${userId}/factors/${factorId}`]: () => Response.json({ ...factor, friendly_name: 'Phone' }),
    })
    const { app } = testApp()
    await request(app).patch(`/api/auth/me/factors/${factorId}`).set('x-fixture-token', 'user-token').send({ friendly_name: ' Phone ' }).expect(200)
    expect(calls.at(-1)).toMatchObject({ method: 'PUT', body: { friendly_name: 'Phone' }, auth: 'Bearer service-role-test-key' })
    await request(app).patch(`/api/auth/me/factors/${recoveryFactor.id}`).set('x-fixture-token', 'user-token').send({ friendly_name: 'x' }).expect(404)
    await request(app).patch('/api/auth/me/factors/9c1d7b0e-2f4a-4c3e-8d5b-6a7f8e9d0c1b').set('x-fixture-token', 'user-token').send({ friendly_name: 'x' }).expect(404)
    expect(calls.filter(call => call.method === 'PUT')).toHaveLength(1)
  })

  it('accepts a passkey as the second step only for the same account', async () => {
    const credential = { challenge_id: '5f0c2a8e-1b7d-4e3a-9c6f-2d8b4a1e7c35', credential: { id: 'credential' } }
    const otherUser = await tokenFor('aal1', { sub: '00000000-0000-4000-8000-000000000099', amr: [{ method: 'passkey' }] })
    stubAuth({
      'GET /settings': () => Response.json({ ...settings, passkeys_enabled: true }),
      'POST /passkeys/authentication/verify': () => Response.json({ access_token: otherUser, refresh_token: 'r', user: { id: 'other' } }),
    })
    const { app, sendSession } = testApp()
    const response = await request(app).post('/api/auth/me/mfa/passkey/verify').set('x-fixture-token', 'user-token').send(credential).expect(403)
    expect(response.body.error.code).toBe('PASSKEY_ACCOUNT_MISMATCH')
    expect(sendSession).not.toHaveBeenCalled()
  })

  it('does not use an unverified factor to step up when a verified factor exists', async () => {
    const enrollmentId = 'd86455e0-0e71-416b-92b8-bd69cbe70cb2'
    const fetchMock = vi.fn().mockImplementation(async () => Response.json({
      factors: [factor, { ...factor, id: enrollmentId, status: 'unverified' }],
    }))
    vi.stubGlobal('fetch', fetchMock)
    const { app } = testApp()
    const response = await request(app).post(`/api/auth/me/factors/${enrollmentId}/challenge`)
      .set('x-fixture-token', await tokenFor('aal1')).send({})
    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('MFA_REQUIRED')
    expect(fetchMock.mock.calls.map(([url]) => new URL(url).pathname)).not.toContain(`/factors/${enrollmentId}/challenge`)
  })
})
