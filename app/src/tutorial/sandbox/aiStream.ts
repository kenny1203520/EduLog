import type { GenerationResult, PartialReportDraft, ReportDraft } from '@/services/ai/ReportAssistService'
import type { SandboxData } from './sandboxData'

const DEMO_DRAFT: ReportDraft = {
  sections: [
    { key: 'today', title: '今日學習', body: '今天認識了「重複」積木，用迴圈讓角色連續移動，並完成走迷宮的小關卡。' },
    { key: 'performance', title: '課堂表現', body: '上課專注，遇到卡關會先自己嘗試，再主動提問；完成後也願意分享作品給同學。' },
    { key: 'home', title: '回家練習', body: '可以在家試著把迷宮加上計時器，下次上課一起分享。' },
  ],
  teachingSuggestions: ['下堂課可先請孩子說明迴圈與重複次數的關係。'],
}

const pause = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
})

/**
 * A scripted "generation" for tutorial mode: it streams a fixed demo draft
 * section by section, without calling any model or spending quota.
 */
export function createDemoGeneration(data: SandboxData, onDone: (reportId: string) => void) {
  return async (reportId: string, hooks: { signal?: AbortSignal, onStarted?: (id: string) => void, onPartial?: (draft: PartialReportDraft) => void }): Promise<GenerationResult> => {
    data.data.aiGenerations += 1
    data.save()
    const generationId = `7e570000-0000-4000-8000-00ff${data.data.aiGenerations.toString(16).padStart(8, '0')}`
    hooks.onStarted?.(generationId)
    const sections: ReportDraft['sections'] = []
    for (const section of DEMO_DRAFT.sections) {
      for (let length = 8; length < section.body.length; length += 8) {
        await pause(40, hooks.signal)
        hooks.onPartial?.({ sections: [...sections, { ...section, body: section.body.slice(0, length) }] })
      }
      sections.push(section)
      hooks.onPartial?.({ sections: [...sections] })
    }
    onDone(reportId)
    return { generation_id: generationId, draft: DEMO_DRAFT, unresolved_placeholders: [], quota_charged: 0, quota_remaining: null }
  }
}
