import { ApiV1Error, type ApiEnvelope, type ApiSandbox, type ApiSandboxRequest } from '@/services/api/ApiV1Client'
import type { SandboxData } from './sandboxData'

/** Requests that still reach the real API in tutorial mode: who is signed in, and what they may do. */
export const PASS_THROUGH: readonly { method: string; path: RegExp }[] = [
  { method: 'GET', path: /^\/auth\/me$/ },
  { method: 'GET', path: /^\/auth\/csrf$/ },
  { method: 'POST', path: /^\/auth\/(refresh|logout)$/ },
  { method: 'GET', path: /^\/pages\/me\/capabilities$/ },
]

export interface SandboxRequest {
  method: string
  path: string
  params: Record<string, string>
  query: URLSearchParams
  body: Record<string, unknown>
  data: SandboxData
}

export type SandboxHandler = (request: SandboxRequest) => unknown | { data: unknown; meta?: Record<string, unknown> }

export interface SandboxRoute {
  method: string
  /** Path with `:name` segments, e.g. `/reports/:id`. */
  path: string
  handler: SandboxHandler
  /** Return `{ data, meta }` from the handler instead of the bare data. */
  envelope?: boolean
}

let requestCount = 0
const envelope = (data: unknown, meta: Record<string, unknown> = {}): ApiEnvelope<unknown> => {
  requestCount += 1
  return { data, meta, request_id: `tutorial-${requestCount}`, trace_id: '' }
}

export function sandboxError(status: number, code: string, message: string): ApiV1Error {
  requestCount += 1
  return new ApiV1Error(status, { error: { code, message, request_id: `tutorial-${requestCount}`, trace_id: '' } })
}

function compile(path: string) {
  const names: string[] = []
  const pattern = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:(\w+)/g, (_, name: string) => { names.push(name); return '([^/]+)' })
  return { regex: new RegExp(`^${pattern}$`), names }
}

/**
 * Builds the tutorial's stand-in backend. Unknown requests fail with
 * TUTORIAL_UNSUPPORTED rather than reaching the real API.
 */
export function createSandbox(data: SandboxData, routes: readonly SandboxRoute[], onWrite: (method: string, path: string) => void): ApiSandbox {
  const compiled = routes.map(route => ({ ...route, ...compile(route.path) }))
  return async ({ method, path, body }: ApiSandboxRequest) => {
    const [pathname = '', search = ''] = path.split('?')
    if (PASS_THROUGH.some(rule => rule.method === method && rule.path.test(pathname))) return null
    for (const route of compiled) {
      if (route.method !== method) continue
      const match = route.regex.exec(pathname)
      if (!match) continue
      const params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(match[index + 1]!)]))
      const result = await route.handler({ method, path: pathname, params, query: new URLSearchParams(search), body: (body && typeof body === 'object' ? body : {}) as Record<string, unknown>, data })
      if (method !== 'GET') {
        data.save()
        onWrite(method, pathname)
      }
      if (route.envelope) {
        const { data: value, meta } = result as { data: unknown; meta?: Record<string, unknown> }
        return envelope(value, meta)
      }
      return envelope(result)
    }
    if (import.meta.env.DEV) console.warn(`[tutorial sandbox] unsupported ${method} ${pathname}`)
    throw sandboxError(501, 'TUTORIAL_UNSUPPORTED', 'This action is not available in tutorial mode')
  }
}
