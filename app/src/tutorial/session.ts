import type { LessonId } from './model'

/**
 * The lesson running in this tab. It lives in sessionStorage so a reload keeps
 * the user in the tutorial, and so entering or leaving can be a full page load:
 * no store, cache or open document can then mix demo data with real data.
 */
export interface TutorialSession {
  lessonId: LessonId
  step: number
  /** Where "Leave tutorial" goes back to (an in-app path). */
  returnTo: string
}

export const TUTORIAL_SESSION_KEY = 'edulog.tutorial'

function storage(): Storage | null {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage } catch { return null }
}

export function readTutorialSession(): TutorialSession | null {
  try {
    const raw = JSON.parse(storage()?.getItem(TUTORIAL_SESSION_KEY) ?? 'null') as Partial<TutorialSession> | null
    if (!raw || typeof raw.lessonId !== 'string' || !Number.isInteger(raw.step) || (raw.step as number) < 0) return null
    const returnTo = typeof raw.returnTo === 'string' && raw.returnTo.startsWith('/') && !raw.returnTo.startsWith('//') ? raw.returnTo : '/dashboard/tutorials'
    return { lessonId: raw.lessonId as LessonId, step: raw.step as number, returnTo }
  } catch {
    return null
  }
}

export function writeTutorialSession(session: TutorialSession) {
  storage()?.setItem(TUTORIAL_SESSION_KEY, JSON.stringify(session))
}

export function clearTutorialSession() {
  storage()?.removeItem(TUTORIAL_SESSION_KEY)
}
