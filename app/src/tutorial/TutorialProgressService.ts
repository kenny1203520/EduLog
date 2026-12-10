import { ApiV1Client, ApiV1Error } from '@/services/api/ApiV1Client'
import { DateUtils } from '@/utils/dateUtils'
import type { TutorialState } from './model'
import { parseTutorialState } from './tutorialState'

// Progress belongs to the real account, so it bypasses the tutorial sandbox.
const realApi = new ApiV1Client('/api', { sandboxed: false })

export class TutorialProgressService {
  /** Reads the signed-in user's tutorial progress. A user with no preferences row has none yet. */
  static async load(): Promise<TutorialState> {
    const response = await realApi.get<{ preferences: { tutorial_state?: unknown } | null }>('/pages/me/preferences')
    return parseTutorialState(response.data?.preferences?.tutorial_state)
  }

  /** Saves the whole progress object, creating the preferences row on first use. */
  static async save(state: TutorialState): Promise<void> {
    try {
      await realApi.patch('/user-preferences/me', { tutorial_state: state })
    } catch (error) {
      if (!(error instanceof ApiV1Error) || error.status !== 404) throw error
      await realApi.post('/user-preferences', { time_zone: DateUtils.getDefaultTimeZone(), tutorial_state: state })
    }
  }
}
