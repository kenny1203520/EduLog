<script setup lang="ts">
import { usePanelUiState } from '@/composables/usePanelUiState'

// The course-progress notes under the lesson picker. In compact mode (side
// panel) they collapse into a one-line summary.
const props = defineProps<{
    compact: boolean
    loading: boolean
    error: boolean
    gaps: Array<{ id: string; sequence: number; title: string }>
    previous: { report: { progress_letter?: string | null; is_completed?: boolean | null; shared_content?: string; can_open_report?: boolean }; lesson: { sequence: number; title: string } } | null
    summary: string
}>()

const emit = defineEmits<{
    retry: []
    'view-previous': []
}>()

const panelUi = usePanelUiState()
</script>

<template>
    <section v-if="loading || error || gaps.length || previous"
        class="mt-3 rounded-xl border px-3 py-3 sm:px-4"
        :class="error ? 'border-danger-ink/30 bg-danger-soft' : 'border-warning-ink/30 bg-warning-soft'"
        :aria-busy="loading" aria-live="polite" aria-atomic="true" data-testid="progress-context">
        <button v-if="props.compact" type="button" data-testid="progress-summary"
            class="flex min-h-[36px] w-full cursor-pointer items-center gap-2 text-left text-sm"
            :aria-expanded="panelUi.progressOpen" @click="panelUi.progressOpen = !panelUi.progressOpen">
            <svg class="h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none" :class="{ 'rotate-90': panelUi.progressOpen }" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
            <span class="font-bold text-warning-ink">{{ $t('report.editor.progress_check.summary_title') }}</span>
            <span class="min-w-0 truncate text-ink-muted">{{ summary }}</span>
        </button>
        <div v-show="!props.compact || panelUi.progressOpen" :class="{ 'mt-2': props.compact }">
        <p v-if="loading" class="text-sm text-ink-muted" role="status">{{ $t('report.editor.progress_check.loading') }}</p>
        <div v-else-if="error" class="flex flex-wrap items-center justify-between gap-2 text-sm text-danger-ink" role="status">
            <span>{{ $t('report.editor.progress_check.load_error') }}</span>
            <button type="button" class="min-h-9 rounded-lg border border-danger-ink/30 bg-surface-raised px-3 font-semibold" @click="emit('retry')">{{ $t('report.editor.progress_check.retry') }}</button>
        </div>
        <div v-else class="space-y-3 text-sm">
            <div v-if="gaps.length">
                <p class="font-bold text-warning-ink">{{ $t('report.editor.progress_check.gaps_title') }}</p>
                <ul class="mt-1 flex flex-wrap gap-2">
                    <li v-for="lesson in gaps" :key="lesson.id" class="rounded-full bg-surface-raised px-3 py-1 text-warning-ink ring-1 ring-warning-ink/30">
                        {{ $t('report.editor.progress_check.lesson', { sequence: lesson.sequence, title: lesson.title }) }}
                    </li>
                </ul>
            </div>
            <div v-if="previous" class="flex flex-wrap items-center justify-between gap-2 border-t border-warning-ink/30 pt-2">
                <div class="min-w-0">
                    <p class="font-bold text-ink">{{ $t('report.editor.progress_check.previous_title') }}</p>
                    <p class="break-words text-ink-muted">
                        {{ $t('report.editor.progress_check.lesson', { sequence: previous.lesson.sequence, title: previous.lesson.title }) }}
                        <span v-if="previous.report.progress_letter"> · {{ previous.report.progress_letter }}</span>
                        <span> · {{ previous.report.is_completed ? $t('report.editor.progress_check.completed') : $t('report.editor.progress_check.incomplete') }}</span>
                    </p>
                    <p v-if="previous.report.shared_content" class="mt-2 whitespace-pre-wrap rounded-lg bg-surface-raised/80 px-3 py-2 text-ink-muted">
                        <span class="font-semibold">{{ $t('report.editor.progress_check.shared_comment') }}：</span>{{ previous.report.shared_content }}
                    </p>
                </div>
                <button v-if="previous.report.can_open_report !== false" type="button" class="min-h-9 shrink-0 rounded-lg border border-warning-ink/30 bg-surface-raised px-3 font-semibold text-warning-ink hover:bg-warning-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-warning-ink"
                    @click="emit('view-previous')">{{ $t('report.editor.progress_check.view_report') }}</button>
            </div>
        </div>
        </div>
    </section>
</template>
