<script setup lang="ts">
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import BasePageHeader from '@/components/ui/BasePageHeader.vue'
import { useCapabilityStore } from '@/stores/useCapabilityStore'
import { useTutorialStore } from '@/tutorial/useTutorialStore'
import { LESSON_GROUPS } from '@/tutorial/lessons'
import type { Lesson } from '@/tutorial/model'

const { t } = useI18n()
const tutorial = useTutorialStore()
const capabilities = useCapabilityStore()

const groups = computed(() => LESSON_GROUPS
  .map(group => ({ group, lessons: tutorial.availableLessons.filter(lesson => lesson.group === group) }))
  .filter(entry => entry.lessons.length > 0))
const total = computed(() => tutorial.availableLessons.length)
const done = computed(() => tutorial.availableLessons.filter(lesson => tutorial.statusOf(lesson.id) === 'done').length)

function startLabel(lesson: Lesson) {
  const status = tutorial.statusOf(lesson.id)
  return status === 'done' ? t('tour.center.practice_again') : status === 'started' ? t('tour.center.continue') : t('tour.center.start')
}

onMounted(() => {
  void capabilities.ensureLoaded()
  if (!tutorial.progressLoaded) void tutorial.loadProgress()
})
</script>

<template>
  <div class="mx-auto max-w-5xl">
    <BasePageHeader :title="t('tour.center.title')" :subtitle="t('tour.center.subtitle')" compact />

    <section class="mt-4 rounded-2xl border border-line bg-surface-raised p-5" aria-labelledby="tutorial-progress-title" data-tour="tutorials.progress">
      <div class="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="tutorial-progress-title" class="text-base font-bold text-ink">{{ t('tour.center.progress_title') }}</h2>
          <p class="mt-1 text-sm text-ink-muted">{{ t('tour.center.progress_body') }}</p>
        </div>
        <p class="text-sm font-bold tabular-nums text-brand-ink">{{ t('tour.center.progress_count', { done, total }) }}</p>
      </div>
      <div class="mt-3 h-2 overflow-hidden rounded-full bg-surface-muted" role="progressbar" :aria-valuenow="done" aria-valuemin="0" :aria-valuemax="total" :aria-label="t('tour.center.progress_title')">
        <div class="h-full rounded-full bg-brand-500 motion-safe:transition-[width]" :style="{ width: total ? `${(done / total) * 100}%` : '0%' }"></div>
      </div>
      <p class="mt-3 text-xs text-ink-muted">{{ t('tour.center.sandbox_note') }}</p>
    </section>

    <section v-for="entry in groups" :key="entry.group" class="mt-6" :aria-labelledby="`tutorial-group-${entry.group}`">
      <h2 :id="`tutorial-group-${entry.group}`" class="px-1 text-sm font-bold text-ink-muted">{{ t(`tour.groups.${entry.group}`) }}</h2>
      <ul class="mt-2 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface-raised">
        <li v-for="lesson in entry.lessons" :key="lesson.id" class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center" :data-testid="`tutorial-lesson-${lesson.id}`">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-base font-bold text-ink">{{ t(lesson.titleKey) }}</h3>
              <span v-if="tutorial.statusOf(lesson.id) === 'done'" class="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand-ink">
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                {{ t('tour.center.status_done') }}
              </span>
              <StatusBadge v-else-if="tutorial.statusOf(lesson.id) === 'started'" tone="warning" size="sm">{{ t('tour.center.status_started') }}</StatusBadge>
            </div>
            <p class="mt-1 text-sm text-ink-muted">{{ t(lesson.summaryKey) }}</p>
            <p class="mt-1 text-xs tabular-nums text-ink-muted">{{ t('tour.center.meta', { minutes: lesson.minutes, steps: lesson.steps.length }) }}</p>
          </div>
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-xl px-4 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 md:min-h-9"
            :class="tutorial.statusOf(lesson.id) === 'done' ? 'border border-line-strong bg-surface-raised text-ink hover:bg-surface' : 'bg-brand-700 text-white hover:bg-brand-800'"
            :aria-label="t('tour.center.action_label', { action: startLabel(lesson), lesson: t(lesson.titleKey) })"
            @click="tutorial.start(lesson.id, '/dashboard/tutorials')"
          >{{ startLabel(lesson) }}</button>
        </li>
      </ul>
    </section>
  </div>
</template>
