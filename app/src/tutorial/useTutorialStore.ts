import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useCapabilityStore } from '@/stores/useCapabilityStore'
import type { Lesson, LessonId, Step, TutorialState, WriteMethod } from './model'
import { LESSONS, findLesson } from './lessons'
import { clearTutorialSession, readTutorialSession, writeTutorialSession, type TutorialSession } from './session'
import { TutorialProgressService } from './TutorialProgressService'
import { EMPTY_TUTORIAL_STATE, lessonStatus, withLessonCompleted, withStepReached, withWelcomeDismissed } from './tutorialState'
import { resetSandboxData } from './sandbox/sandboxData'
import { pageNavigation } from './pageNavigation'

/**
 * Guided-tutorial state: saved progress (real account) and the lesson running
 * in this tab (only ever inside the sandbox, see session.ts).
 */
export const useTutorialStore = defineStore('tutorial', () => {
  const capabilities = useCapabilityStore()
  const router = useRouter()
  const progress = ref<TutorialState>(EMPTY_TUTORIAL_STATE)
  const progressLoaded = ref(false)
  const session = ref<TutorialSession | null>(readTutorialSession())
  /** True after the last step until the user leaves. */
  const finished = ref(false)

  const active = computed(() => session.value !== null)
  const lesson = computed<Lesson | null>(() => session.value ? findLesson(session.value.lessonId) ?? null : null)
  const stepIndex = computed(() => session.value?.step ?? 0)
  const step = computed<Step | null>(() => lesson.value?.steps[stepIndex.value] ?? null)
  const stepCount = computed(() => lesson.value?.steps.length ?? 0)
  const availableLessons = computed(() => LESSONS.filter(item =>
    item.requires.every(key => capabilities.can(key)) && (item.requiresPlatform ?? []).every(key => capabilities.canPlatform(key))))
  const welcomeDue = computed(() => progressLoaded.value && !progress.value.welcomeDismissedAt && !active.value)

  function statusOf(id: LessonId) { return lessonStatus(progress.value, id) }
  function lessonForPage(routeName: string | null | undefined) {
    return routeName ? availableLessons.value.find(item => item.pageRoute === routeName) ?? null : null
  }

  async function loadProgress() {
    try {
      progress.value = await TutorialProgressService.load()
    } catch (error) {
      console.warn('Tutorial progress could not be loaded', error)
    } finally {
      progressLoaded.value = true
    }
  }

  async function saveProgress(next: TutorialState) {
    progress.value = next
    try { await TutorialProgressService.save(next) } catch (error) { console.warn('Tutorial progress could not be saved', error) }
  }

  /** Enters tutorial mode at the lesson's first page (a full page load into the sandbox). */
  function start(id: LessonId, returnTo: string) {
    const target = availableLessons.value.find(item => item.id === id)
    if (!target) return
    writeTutorialSession({ lessonId: id, step: 0, returnTo })
    resetSandboxData()
    pageNavigation.assign(router.resolve(target.start).href)
  }

  /** Leaves tutorial mode and returns to real data, at `to` or else the page the lesson was started from. */
  function leave(to?: string) {
    const returnTo = to ?? session.value?.returnTo ?? '/dashboard/tutorials'
    clearTutorialSession()
    resetSandboxData()
    session.value = null
    pageNavigation.assign(returnTo)
  }

  function goTo(index: number) {
    if (!session.value || !lesson.value) return
    const bounded = Math.max(0, Math.min(index, lesson.value.steps.length - 1))
    session.value = { ...session.value, step: bounded }
    writeTutorialSession(session.value)
    if (bounded > (progress.value.lessons[lesson.value.id]?.lastStep ?? -1) && statusOf(lesson.value.id) !== 'done') {
      void saveProgress(withStepReached(progress.value, lesson.value.id, bounded))
    }
  }

  function next() {
    if (!lesson.value) return
    if (stepIndex.value >= lesson.value.steps.length - 1) {
      finished.value = true
      void saveProgress(withLessonCompleted(progress.value, lesson.value.id, new Date().toISOString()))
      return
    }
    goTo(stepIndex.value + 1)
  }

  function back() { goTo(stepIndex.value - 1) }

  function dismissWelcome() {
    void saveProgress(withWelcomeDismissed(progress.value, new Date().toISOString()))
  }

  /** Moves past an action step once the user has really done it. */
  function noticeWrite(method: string, path: string) {
    const until = step.value?.kind === 'action' ? step.value.until : null
    if (until?.on === 'request' && until.method === (method.toUpperCase() as WriteMethod) && until.path.test(path)) next()
  }
  function noticeRoute(name: string | null | undefined) {
    const until = step.value?.kind === 'action' ? step.value.until : null
    if (until?.on === 'route' && until.name === name) next()
  }
  function noticeClick() {
    const until = step.value?.kind === 'action' ? step.value.until : null
    if (until?.on === 'click') next()
  }

  return {
    progress, progressLoaded, session, finished, active, lesson, step, stepIndex, stepCount, availableLessons, welcomeDue,
    statusOf, lessonForPage, loadProgress, start, leave, next, back, dismissWelcome, noticeWrite, noticeRoute, noticeClick,
  }
})
