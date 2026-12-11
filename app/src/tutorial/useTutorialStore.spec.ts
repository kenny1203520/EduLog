import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const capabilities = vi.hoisted(() => ({ granted: new Set<string>(), platform: new Set<string>() }))
vi.mock('@/stores/useCapabilityStore', () => ({
  useCapabilityStore: () => ({ can: (key: string) => capabilities.granted.has(key), canPlatform: (key: string) => capabilities.platform.has(key) }),
}))
const saved = vi.hoisted(() => ({ states: [] as unknown[] }))
vi.mock('./TutorialProgressService', () => ({
  TutorialProgressService: { load: vi.fn(async () => ({ v: 1, lessons: {} })), save: vi.fn(async (state: unknown) => { saved.states.push(state) }) },
}))
const navigation = vi.hoisted(() => ({ assigned: [] as string[] }))
vi.mock('./pageNavigation', () => ({ pageNavigation: { assign: (href: string) => navigation.assigned.push(href) } }))
vi.mock('vue-router', () => ({ useRouter: () => ({ resolve: () => ({ href: '/dashboard/start' }) }) }))

import { useTutorialStore } from './useTutorialStore'
import { lessonId } from './model'
import { readTutorialSession, writeTutorialSession } from './session'

describe('useTutorialStore', () => {
  beforeEach(() => {
    sessionStorage.clear()
    capabilities.granted = new Set()
    capabilities.platform = new Set()
    saved.states = []
    navigation.assigned = []
    setActivePinia(createPinia())
  })

  it('shows a lesson only when every permission it needs holds', () => {
    const ids = () => { setActivePinia(createPinia()); return useTutorialStore().availableLessons.map(item => item.id) }
    expect(ids()).toEqual(['basics.layout', 'basics.settings'])
    capabilities.granted.add('teaching.reports.access')
    expect(ids()).not.toContain('teaching.incomplete')
    capabilities.granted.add('teaching.reports.list').add('teaching.reports.update')
    expect(ids()).toEqual(expect.arrayContaining(['teaching.incomplete', 'teaching.report', 'teaching.report-ai']))
    expect(ids()).not.toContain('teaching.attendance')
  })

  it('shows a lesson whose controls check a permission platform-wide only when it holds platform-wide', () => {
    const ids = () => { setActivePinia(createPinia()); return useTutorialStore().availableLessons.map(item => item.id) }
    capabilities.granted.add('teaching.courses.access').add('teaching.lessons.create')
    expect(ids()).not.toContain('scheduling.courses')
    capabilities.platform.add('teaching.lessons.create')
    expect(ids()).toContain('scheduling.courses')
  })

  it('refuses to start a lesson the account may not see', () => {
    useTutorialStore().start(lessonId('teaching.incomplete'), '/dashboard')
    expect(readTutorialSession()).toBeNull()
    expect(navigation.assigned).toEqual([])
  })

  it('starts a lesson with a page load into tutorial mode', () => {
    const store = useTutorialStore()
    store.start(lessonId('basics.layout'), '/dashboard/students')
    expect(readTutorialSession()).toEqual({ lessonId: 'basics.layout', step: 0, returnTo: '/dashboard/students' })
    expect(navigation.assigned).toEqual(['/dashboard/start'])
  })

  it('moves past an action step only when the sandbox receives the matching write', () => {
    writeTutorialSession({ lessonId: lessonId('teaching.attendance'), step: 1, returnTo: '/dashboard' })
    const store = useTutorialStore()
    store.noticeWrite('PATCH', '/reports/abc')
    expect(store.stepIndex).toBe(1)
    store.noticeWrite('PATCH', '/occurrences/abc')
    expect(store.stepIndex).toBe(2)
    expect(readTutorialSession()?.step).toBe(2)
  })

  it('records completion after the last step and returns to real data on leave', () => {
    writeTutorialSession({ lessonId: lessonId('basics.layout'), step: 4, returnTo: '/dashboard/tutorials' })
    const store = useTutorialStore()
    store.next()
    expect(store.finished).toBe(true)
    expect(saved.states.at(-1)).toMatchObject({ lessons: { 'basics.layout': { completedAt: expect.any(String) } } })
    store.leave()
    expect(store.active).toBe(false)
    expect(readTutorialSession()).toBeNull()
    expect(navigation.assigned.at(-1)).toBe('/dashboard/tutorials')
  })

  it('leaves to a given page instead of the page the lesson started from', () => {
    writeTutorialSession({ lessonId: lessonId('basics.layout'), step: 0, returnTo: '/dashboard' })
    useTutorialStore().leave('/dashboard/tutorials')
    expect(navigation.assigned.at(-1)).toBe('/dashboard/tutorials')
  })

  it('offers the welcome card until it is dismissed', async () => {
    const store = useTutorialStore()
    await store.loadProgress()
    expect(store.welcomeDue).toBe(true)
    store.dismissWelcome()
    expect(store.welcomeDue).toBe(false)
  })
})
