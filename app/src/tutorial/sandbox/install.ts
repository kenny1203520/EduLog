import { installApiSandbox } from '@/services/api/ApiV1Client'
import { installGenerationSandbox } from '@/services/ai/ReportAssistService'
import { readTutorialSession } from '../session'
import { TUTORIAL_WRITE_EVENT, type TutorialWriteDetail } from '../events'
import { createSandbox } from './sandboxBackend'
import { SandboxData } from './sandboxData'
import { SANDBOX_ROUTES } from './routes'
import { createDemoGeneration } from './aiStream'

/**
 * Called once before the app mounts. When this tab is in a lesson, every API
 * request is answered from demo data from the very first one, so no page,
 * store or cache ever sees real data during the tutorial.
 */
export function installTutorialSandboxIfActive(): boolean {
  if (!readTutorialSession()) return false
  const data = SandboxData.load()
  const announce = (method: string, path: string) => {
    window.dispatchEvent(new CustomEvent<TutorialWriteDetail>(TUTORIAL_WRITE_EVENT, { detail: { method, path } }))
  }
  installApiSandbox(createSandbox(data, SANDBOX_ROUTES, announce))
  installGenerationSandbox(createDemoGeneration(data, reportId => announce('POST', `/ai/report-assist/reports/${reportId}/generations`)))
  return true
}
