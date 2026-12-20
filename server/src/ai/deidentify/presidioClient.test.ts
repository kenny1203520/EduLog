import { describe, expect, it } from 'vitest'
import { DeidentificationUnavailableError, PresidioClient, PresidioRequestError } from './presidioClient.js'

const request = { text: '王小明', language: 'zh', adHocRecognizers: [], scoreThreshold: 0.3 }
const client = (fetchImpl: typeof fetch, timeoutMs?: number) => new PresidioClient('http://presidio.test', timeoutMs, fetchImpl)

describe('PresidioClient fails closed', () => {
  it('treats an unreachable analyzer as unavailable', async () => {
    const down = client((async () => { throw new TypeError('fetch failed') }) as typeof fetch)
    await expect(down.analyze(request)).rejects.toBeInstanceOf(DeidentificationUnavailableError)
  })

  it('treats a slow analyzer as unavailable once the timeout passes', async () => {
    const slow = client(((_url: unknown, init?: RequestInit) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
    })) as typeof fetch, 20)
    await expect(slow.analyze(request)).rejects.toBeInstanceOf(DeidentificationUnavailableError)
  })

  it('treats a body that stalls or is unreadable as unavailable, not as an internal error', async () => {
    const broken = client((async () => ({ ok: true, json: async () => { throw new DOMException('timed out', 'TimeoutError') } })) as unknown as typeof fetch)
    await expect(broken.analyze(request)).rejects.toBeInstanceOf(DeidentificationUnavailableError)
  })

  it('treats a non-array body and an error status as unavailable', async () => {
    const odd = client((async () => new Response('{"a":1}', { status: 200 })) as typeof fetch)
    await expect(odd.analyze(request)).rejects.toBeInstanceOf(DeidentificationUnavailableError)
    const refused = client((async () => new Response('{"error":"bad"}', { status: 500 })) as typeof fetch)
    await expect(refused.analyze(request)).rejects.toBeInstanceOf(PresidioRequestError)
  })

  it('returns spans from a healthy analyzer', async () => {
    const ok = client((async () => new Response('[{"entity_type":"PERSON","start":0,"end":3,"score":0.9}]', { status: 200 })) as typeof fetch)
    await expect(ok.analyze(request)).resolves.toHaveLength(1)
  })
})
