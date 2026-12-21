import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { MockLanguageModelV4, convertArrayToReadableStream } from 'ai/test'
import { errorHandler } from '../../http/errors.js'
import { Deidentifier } from '../../ai/deidentify/deidentifier.js'
import { DeidentificationUnavailableError, type AnalyzeRequest, type PresidioSpan } from '../../ai/deidentify/presidioClient.js'
import { GenerationRegistry } from '../../ai/report/generationRegistry.js'
import type { GenerationLogRow, HistoryGeneration, ReportAssistRepository, ReportFacts, StoredGeneration } from '../../ai/report/reportAssistRepository.js'
import { ReportGenerationService } from '../../ai/report/reportGenerationService.js'
import { createAiReportAssistRouter } from './aiReportAssistRouter.js'

const REPORT = 'a1000000-0000-4000-8000-000000000001'
const MODEL = 'b1000000-0000-4000-8000-000000000001'
const GENERATION = 'c1000000-0000-4000-8000-000000000001'

const facts: ReportFacts = {
  reportId: REPORT, enrollmentId: 'e1', classSessionId: null, occurrenceDate: '2026-10-20', studentId: 's1', studentName: '王小明',
  courseName: 'Scratch', subject: null, stage: null, lessonTitle: '迴圈', progressLetter: null, isCompleted: true,
  attendance: 'present', absenceReason: null, participation: 4, behavior: 4, classNotes: '小明今天完成迴圈作品，表現很穩定，也會主動幫忙同學。', content: '', previousReports: [],
}

class Repo implements ReportAssistRepository {
  quotaLedger: Array<{ kind: 'consume', delta: number, created_at: string }> = []
  logs: GenerationLogRow[] = []
  adoptions: unknown[] = []
  stored: StoredGeneration = {
    id: GENERATION, userId: 'u1', occurrenceReportId: REPORT, createdAt: '2026-10-20T00:00:00Z',
    sanitizedInput: {}, sanitizedOutput: { sections: [{ key: 'today', title: '今日', body: '[學生A]很棒' }], teachingSuggestions: ['加深練習'] },
  }
  async getSettings() { return { enabled: true, noticeVersion: 2, defaultModelId: MODEL } }
  async loadDeidentificationConfig() { return { languages: ['zh'], rules: [] } }
  async hasAcknowledgedNotice() { return true }
  async acknowledgeNotice() {}
  async listModelSources() {
    return [{ modelRowId: MODEL, modelId: 'qwen', displayName: 'Qwen', isDefault: true, quotaWeight: 1, priceInputPerMtok: null, priceOutputPerMtok: null, credentialId: 'c1', credentialScope: 'site' as const, credentialLabel: 'Local', provider: 'ollama' as const }]
  }
  async resolveModel() { return { ...(await this.listModelSources())[0], authType: 'none' as const, secretCiphertext: null, baseUrl: null } }
  async loadReportFacts() { return facts }
  async loadKnownEntities() { return [{ id: 's1', kind: 'student' as const, name: '王小明' }] }
  async loadTemplate() { return null }
  async getActivePromptOverride() { return null }
  async loadQuotaInputs() {
    return { policies: [{ scope: 'default' as const, target_id: null, one_time_total: 1, period: 'none' as const, period_amount: null }], roleIds: [], ledger: this.quotaLedger }
  }
  async startGeneration(row: GenerationLogRow) { this.logs.push({ ...row }); return GENERATION }
  async finishGeneration(_id: string, outcome: Partial<GenerationLogRow>) { Object.assign(this.logs[this.logs.length - 1], outcome) }
  async failStaleRunning() { return 0 }
  unsupported: string[] = []
  async markStructuredOutputUnsupported(id: string) { this.unsupported.push(id) }
  async chargeQuota() { this.quotaLedger.push({ kind: 'consume', delta: -1, created_at: '2026-10-20T00:00:00Z' }) }
  async listGenerationsForReports() { return [] }
  async keptSuggestionIndexes() { return new Map() }
  async getGeneration(id: string) { return id === GENERATION ? this.stored : null }
  history: HistoryGeneration[] = []
  async listReportHistory() { return this.history }
  async setSuggestionState() {}
  async insertAdoption(row: unknown) { this.adoptions.push(row); return 'adoption-1' }
}

const analyzer = {
  async analyze(req: AnalyzeRequest): Promise<PresidioSpan[]> {
    return req.adHocRecognizers.flatMap((rec) => rec.patterns.flatMap((p) => [...req.text.matchAll(new RegExp(p.regex, 'g'))]
      .map((m) => ({ entity_type: rec.supported_entity, start: m.index, end: m.index + m[0].length, score: 1 }))))
  },
}

const model = () => new MockLanguageModelV4({
  doStream: async () => ({
    stream: convertArrayToReadableStream([
      { type: 'stream-start', warnings: [] },
      { type: 'text-start', id: 't' },
      { type: 'text-delta', id: 't', delta: '{"sections":[{"key":"today","title":"今日學習","body":"[學生A]完成' },
      { type: 'text-delta', id: 't', delta: '迴圈。"}],"teachingSuggestions":["下次挑戰巢狀迴圈"]}' },
      { type: 'text-end', id: 't' },
      { type: 'finish', usage: { inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 5, text: 5, reasoning: undefined } }, finishReason: { unified: 'stop', raw: 'stop' } },
    ]),
  }),
})

interface AppOptions {
  /** Replaces the Presidio stand-in; `null` means no analyzer is configured at all. */
  analyzer?: typeof analyzer | null
  createModel?: () => ReturnType<typeof model>
}

function app(repo: Repo, allow = true, registry = new GenerationRegistry(), options: AppOptions = {}) {
  const instance = express()
  instance.use(express.json())
  instance.use((req, _res, next) => {
    req.user = { id: 'u1' } as never
    req.db = { rpc: async () => ({ data: allow, error: null }) } as never
    req.adminDb = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ai_settings: { tone: 'warm' } }, error: null }) }) }) }) } as never
    req.auditContext = {} as never
    req.log = { error: () => {}, warn: () => {}, info: () => {} } as never
    next()
  })
  instance.use('/api', createAiReportAssistRouter({
    repository: () => repo,
    registry,
    service: (repository) => new ReportGenerationService({ repository, deidentifier: options.analyzer === null ? null : new Deidentifier(options.analyzer ?? analyzer), cipher: null, createModel: options.createModel ?? model, registry }),
  }))
  instance.use(errorHandler)
  return instance
}

const body = { model_row_id: MODEL, options: { tone: 'warm', length: 'short' }, session_seq: 1 }

describe('AI report assist router', () => {
  it('streams partial drafts and a restored final draft, then charges quota', async () => {
    const repo = new Repo()
    const response = await request(app(repo)).post(`/api/ai/report-assist/reports/${REPORT}/generations`).send(body)

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toContain('text/event-stream')
    const events = response.text.trim().split('\n\n').map((chunk) => {
      const [eventLine, dataLine] = chunk.split('\n')
      return { event: eventLine.slice(7), data: JSON.parse(dataLine.slice(6)) }
    })
    expect(events[0]).toMatchObject({ event: 'start', data: { generation_id: GENERATION } })
    expect(events.some((event) => event.event === 'partial')).toBe(true)
    const done = events.at(-1)!
    expect(done.event).toBe('done')
    expect(done.data.draft.sections[0].body).toBe('王小明完成迴圈。')
    expect(done.data.quota_remaining).toBe(0)
    expect(JSON.stringify(repo.logs)).not.toContain('王小明')
    expect(repo.quotaLedger).toHaveLength(1)
    expect(repo.logs.map((row) => row.status)).toEqual(['succeeded'])
  })

  it('offers the default model only while the teacher can use it', async () => {
    const repo = new Repo()
    const usable = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}`)
    expect(usable.status).toBe(200)
    expect(usable.body.data.default_model_row_id).toBe(MODEL)

    repo.getSettings = async () => ({ enabled: true, noticeVersion: 2, defaultModelId: 'b1000000-0000-4000-8000-00000000dead' })
    const disabled = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}`)
    expect(disabled.body.data.default_model_row_id).toBeNull()
  })

  it('tells the panel whether the caller can manage AI and whether a quota is configured', async () => {
    const repo = new Repo()
    const manager = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}`)
    expect(manager.body.data.can_manage).toBe(true)
    expect(manager.body.data.quota.configured).toBe(true)

    repo.loadQuotaInputs = async () => ({ policies: [], roleIds: [], ledger: [] })
    const unconfigured = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}`)
    expect(unconfigured.body.data.quota).toMatchObject({ configured: false, remaining: 0 })

    const asTeacher = express()
    asTeacher.use(express.json())
    asTeacher.use((req, _res, next) => {
      req.user = { id: 'u1' } as never
      req.db = { rpc: async (name: string, args: { p_permission_key?: string }) => ({ data: name === 'has_api_permission' && args.p_permission_key === 'system.ai.manage' ? false : true, error: null }) } as never
      req.adminDb = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) } as never
      req.auditContext = {} as never
      next()
    })
    asTeacher.use('/api', createAiReportAssistRouter({ repository: () => repo, registry: new GenerationRegistry(), service: (repository) => new ReportGenerationService({ repository, deidentifier: null, cipher: null, registry: new GenerationRegistry() }) }))
    asTeacher.use(errorHandler)
    const teacher = await request(asTeacher).get(`/api/ai/report-assist/reports/${REPORT}`)
    expect(teacher.status).toBe(200)
    expect(teacher.body.data.can_manage).toBe(false)
  })

  it('cancels only a running generation of the caller', async () => {
    const registry = new GenerationRegistry()
    const controller = registry.register(GENERATION, 'u1')
    const response = await request(app(new Repo(), true, registry)).post(`/api/ai/report-assist/generations/${GENERATION}/cancel`)
    expect(response.body.data).toEqual({ generation_id: GENERATION, cancelled: true })
    expect(controller.signal.aborted).toBe(true)

    const other = new GenerationRegistry()
    other.register(GENERATION, 'someone-else')
    const refused = await request(app(new Repo(), true, other)).post(`/api/ai/report-assist/generations/${GENERATION}/cancel`)
    expect(refused.body.data.cancelled).toBe(false)
  })

  it('lists the history restored for the teacher, classmates as 同學 in parent sections', async () => {
    const repo = new Repo()
    repo.history = [{
      id: GENERATION, userId: 'u1', occurrenceReportId: REPORT, createdAt: '2026-10-20T00:00:00Z', completedAt: '2026-10-20T00:00:20Z',
      status: 'succeeded', provider: 'ollama', modelId: 'qwen', errorCode: null, quotaCharged: 1, adoptionCount: 2, suggestionStates: { 0: 'kept' },
      sanitizedInput: { known_refs: { '[學生A]': 's1', '[學生B]': 's2' }, prompt: '學生：[學生A]' },
      systemPrompt: '你是補習班老師的課後報告助手', promptVersion: 'report.v2', errorDetail: null,
      sanitizedOutput: { sections: [{ key: 'today', title: '今日', body: '[學生A]幫助[學生B]，[電話A]' }], teachingSuggestions: ['讓[學生A]與[學生B]分組'] },
    }]
    const response = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}/generations`)
    expect(response.status).toBe(200)
    const [entry] = response.body.data
    expect(entry).toMatchObject({ generation_id: GENERATION, status: 'succeeded', adoption_count: 2, suggestion_states: { 0: 'kept' } })
    expect(entry.draft.sections[0].body).toBe('王小明幫助同學，[電話A]')
    expect(entry.draft.teachingSuggestions[0]).toBe('讓王小明與[學生B]分組')
    expect(entry.unresolved_placeholders).toEqual(expect.arrayContaining(['[電話A]']))
    expect(entry.input).toEqual({ system_prompt: '你是補習班老師的課後報告助手', prompt_version: 'report.v2', prompt: '學生：[學生A]' })
  })

  it('refuses with JSON before streaming once quota is spent', async () => {
    const repo = new Repo()
    repo.quotaLedger.push({ kind: 'consume', delta: -1, created_at: '2026-10-19T00:00:00Z' })
    const response = await request(app(repo)).post(`/api/ai/report-assist/reports/${REPORT}/generations`).send(body)
    expect(response.status).toBe(429)
    expect(response.body.error.code).toBe('AI_QUOTA_EXHAUSTED')
  })

  describe('before anything leaves the server', () => {
    const down = { analyze: async (): Promise<PresidioSpan[]> => { throw new DeidentificationUnavailableError('down') } }
    const generate = (instance: express.Express) => request(instance).post(`/api/ai/report-assist/reports/${REPORT}/generations`).send(body)

    it('fails closed with JSON when Presidio is down: no model call, no charge, no stream', async () => {
      const repo = new Repo()
      let modelCalls = 0
      const response = await generate(app(repo, true, new GenerationRegistry(), { analyzer: down, createModel: () => { modelCalls += 1; return model() } }))
      expect(response.status).toBe(503)
      expect(response.headers['content-type']).toContain('application/json')
      expect(response.body.error.code).toBe('AI_DEIDENTIFICATION_UNAVAILABLE')
      expect(modelCalls).toBe(0)
      expect(repo.quotaLedger).toHaveLength(0)
      expect(repo.logs).toHaveLength(0)
    })

    it('fails closed when no Presidio URL is configured', async () => {
      let modelCalls = 0
      const response = await generate(app(new Repo(), true, new GenerationRegistry(), { analyzer: null, createModel: () => { modelCalls += 1; return model() } }))
      expect(response.status).toBe(503)
      expect(response.body.error.code).toBe('AI_DEIDENTIFICATION_UNAVAILABLE')
      expect(modelCalls).toBe(0)
    })

    it('does not even preview when Presidio is down', async () => {
      const response = await request(app(new Repo(), true, new GenerationRegistry(), { analyzer: down }))
        .post(`/api/ai/report-assist/reports/${REPORT}/preview`).send({ options: body.options })
      expect(response.status).toBe(503)
      expect(response.body.error.code).toBe('AI_DEIDENTIFICATION_UNAVAILABLE')
    })

    it('requires the usage notice first: the analyzer and the model are never reached', async () => {
      const repo = new Repo()
      repo.hasAcknowledgedNotice = async () => false
      let analyzed = 0
      let modelCalls = 0
      const counting = { analyze: async (): Promise<PresidioSpan[]> => { analyzed += 1; return [] } }
      const response = await generate(app(repo, true, new GenerationRegistry(), { analyzer: counting, createModel: () => { modelCalls += 1; return model() } }))
      expect(response.status).toBe(428)
      expect(response.body.error.code).toBe('AI_NOTICE_REQUIRED')
      expect(analyzed + modelCalls).toBe(0)
    })

    it('reports the notice as unacknowledged in the bootstrap', async () => {
      const repo = new Repo()
      repo.hasAcknowledgedNotice = async () => false
      const response = await request(app(repo)).get(`/api/ai/report-assist/reports/${REPORT}`)
      expect(response.body.data.notice).toEqual({ version: 2, acknowledged: false })
    })
  })

  it('denies reports outside the caller’s AI scope', async () => {
    const response = await request(app(new Repo(), false)).post(`/api/ai/report-assist/reports/${REPORT}/generations`).send(body)
    expect(response.status).toBe(403)
  })

  it('returns a de-identified preview without calling a model', async () => {
    const response = await request(app(new Repo())).post(`/api/ai/report-assist/reports/${REPORT}/preview`).send({ options: body.options })
    expect(response.status).toBe(200)
    expect(response.body.data.fields.classNotes).toBe('[學生A]今天完成迴圈作品，表現很穩定，也會主動幫忙同學。')
    expect(response.body.data.prompt).not.toContain('小明')
  })

  it('records adoptions from the stored sanitized output and validates suggestion indexes', async () => {
    const repo = new Repo()
    const adopted = await request(app(repo)).post(`/api/ai/report-assist/generations/${GENERATION}/adoptions`).send({ section_key: 'today', action: 'insert' })
    expect(adopted.status).toBe(201)
    expect(repo.adoptions).toEqual([{ generation_id: GENERATION, section_key: 'today', action: 'insert', sanitized_snapshot: '[學生A]很棒', adopted_by: 'u1' }])

    const missing = await request(app(repo)).post(`/api/ai/report-assist/generations/${GENERATION}/adoptions`).send({ section_key: 'home', action: 'insert' })
    expect(missing.status).toBe(400)

    const badIndex = await request(app(repo)).put(`/api/ai/report-assist/generations/${GENERATION}/suggestions/5`).send({ state: 'kept' })
    expect(badIndex.status).toBe(400)
    const kept = await request(app(repo)).put(`/api/ai/report-assist/generations/${GENERATION}/suggestions/0`).send({ state: 'kept' })
    expect(kept.status).toBe(200)
  })
})
