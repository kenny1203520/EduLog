import type { RouteLocationRaw } from 'vue-router'

/** Stable lesson identifier, e.g. `teaching.report`. Also the key in the saved progress. */
export type LessonId = string & { readonly __brand: 'LessonId' }

/** Matches `data-tour="..."` on the element a step points at. */
export type TourAnchor = string

export type LessonGroup = 'basics' | 'teaching' | 'students' | 'scheduling' | 'admin'

export type WriteMethod = 'POST' | 'PATCH' | 'PUT' | 'DELETE'

/** What makes an `action` step done. */
export type Completion =
  /** The user navigated to this route. */
  | { on: 'route'; name: string }
  /** The tutorial sandbox received this write (so the user really saved something). */
  | { on: 'request'; method: WriteMethod; path: RegExp }
  /** The user clicked the highlighted element. */
  | { on: 'click' }

interface StepText {
  /** i18n key of the step heading. The step must make sense on its own. */
  titleKey: string
  /** i18n key of the explanation. */
  bodyKey: string
}

/** A step the user reads and moves past with "Next". */
export interface ExplainStep extends StepText {
  kind: 'explain'
  /** Element to spotlight; without it the card is centred. */
  anchor?: TourAnchor
}

/** A step the user completes by doing it in the real page. */
export interface ActionStep extends StepText {
  kind: 'action'
  anchor: TourAnchor
  until: Completion
}

export type Step = ExplainStep | ActionStep

export interface Lesson {
  id: LessonId
  group: LessonGroup
  titleKey: string
  summaryKey: string
  /** Rough length, shown in the tutorial centre. */
  minutes: number
  /**
   * Permissions the real version of this lesson needs: opening its pages and
   * doing its action steps. The lesson is hidden unless every one holds
   * (see useCapabilityStore.can).
   */
  requires: readonly string[]
  /** Permissions in `requires` whose controls check them platform-wide (see useCapabilityStore.canPlatform). */
  requiresPlatform?: readonly string[]
  /** Route name whose page-header help button opens this lesson. */
  pageRoute?: string
  /** Where the lesson begins, using demo-data ids. */
  start: RouteLocationRaw
  steps: readonly Step[]
}

/** Progress saved on the user's preferences row (`user_preferences.tutorial_state`). */
export interface TutorialState {
  v: 1
  welcomeDismissedAt?: string
  lessons: Record<string, LessonProgress>
}

export interface LessonProgress {
  completedAt?: string
  lastStep?: number
}

export const lessonId = (value: string) => value as LessonId
