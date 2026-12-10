import type { LessonId, TutorialState } from './model'

export const EMPTY_TUTORIAL_STATE: TutorialState = Object.freeze({ v: 1, lessons: {} }) as TutorialState

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

/** Reads saved progress, dropping anything that does not fit the current shape. */
export function parseTutorialState(value: unknown): TutorialState {
  if (!isRecord(value) || value.v !== 1 || !isRecord(value.lessons)) return { v: 1, lessons: {} }
  const lessons: TutorialState['lessons'] = {}
  for (const [id, raw] of Object.entries(value.lessons)) {
    if (!isRecord(raw)) continue
    const entry: TutorialState['lessons'][string] = {}
    if (typeof raw.completedAt === 'string') entry.completedAt = raw.completedAt
    if (Number.isInteger(raw.lastStep) && (raw.lastStep as number) >= 0) entry.lastStep = raw.lastStep as number
    lessons[id] = entry
  }
  const state: TutorialState = { v: 1, lessons }
  if (typeof value.welcomeDismissedAt === 'string') state.welcomeDismissedAt = value.welcomeDismissedAt
  return state
}

export function withWelcomeDismissed(state: TutorialState, at: string): TutorialState {
  return { ...state, welcomeDismissedAt: at }
}

export function withStepReached(state: TutorialState, id: LessonId, step: number): TutorialState {
  const current = state.lessons[id] ?? {}
  return { ...state, lessons: { ...state.lessons, [id]: { ...current, lastStep: step } } }
}

export function withLessonCompleted(state: TutorialState, id: LessonId, at: string): TutorialState {
  return { ...state, lessons: { ...state.lessons, [id]: { completedAt: at } } }
}

export type LessonStatus = 'new' | 'started' | 'done'

export function lessonStatus(state: TutorialState, id: LessonId): LessonStatus {
  const entry = state.lessons[id]
  if (entry?.completedAt) return 'done'
  return entry?.lastStep !== undefined ? 'started' : 'new'
}
