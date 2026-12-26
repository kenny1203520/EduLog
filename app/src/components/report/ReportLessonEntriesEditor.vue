<template>
    <section class="mb-6 rounded-xl border border-warning-ink/30 bg-warning-soft p-4" :aria-labelledby="`${editorId}-title`">
        <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
                <h3 :id="`${editorId}-title`" class="text-sm font-semibold text-ink">
                    {{ $t('report.editor.lesson_entries.title') }}
                </h3>
                <p class="mt-1 text-xs text-ink-muted">{{ $t('report.editor.lesson_entries.description') }}</p>
            </div>
            <button
                type="button"
                :disabled="disabled || (anchorUnavailable && !options.length)"
                class="inline-flex min-h-11 items-center rounded-lg border border-warning-ink/30 bg-surface-raised px-3 text-sm font-semibold text-warning-ink hover:bg-warning-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink disabled:cursor-not-allowed disabled:opacity-50"
                @click="addEntry"
            >
                {{ $t('report.editor.lesson_entries.add') }}
            </button>
        </div>

        <p v-if="optionsLoading" class="mb-3 text-sm text-ink-muted" role="status">
            {{ $t('report.editor.lesson_entries.loading') }}
        </p>
        <div v-if="optionsError" class="mb-3 rounded-md border border-danger-ink/30 bg-surface-raised p-3 text-sm text-danger-ink" role="alert">
            <span>{{ optionsError }}</span>
            <button type="button" class="ml-2 min-h-11 px-2 font-semibold underline focus-visible:outline focus-visible:outline-2" @click="$emit('retry-options')">
                {{ $t('report.editor.progress_check.retry') }}
            </button>
        </div>

        <p v-if="anchorUnavailable" data-test="anchor-unavailable" class="mb-3 rounded-md border border-danger-ink/30 bg-surface-raised p-3 text-sm text-danger-ink" role="status">
            {{ $t('report.editor.lesson_entries.anchor_unavailable') }}
        </p>

        <div v-if="!displayedEntries.length" class="rounded-lg border border-dashed border-warning-ink/30 bg-surface-raised/70 p-4 text-sm text-ink-muted">
            {{ $t('report.editor.lesson_entries.empty') }}
        </div>

        <fieldset
            v-for="(entry, index) in displayedEntries"
            :key="entry.id"
            class="mb-3 min-w-0 rounded-lg border border-warning-ink/30 bg-surface-raised p-3 last:mb-0"
        >
            <legend class="max-w-full px-1 text-sm font-semibold text-ink">
                {{ $t('report.editor.lesson_entries.entry_heading', { index: index + 1 }) }}
                <span v-if="courseName(entry)" class="font-normal text-ink-muted">· {{ courseName(entry) }}</span>
            </legend>

            <div class="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <div class="min-w-0">
                    <label :for="fieldId(entry.id, 'course')" class="mb-1 block text-xs font-medium text-ink-muted">
                        {{ $t('report.editor.lesson_entries.course') }}
                    </label>
                    <select
                        :id="fieldId(entry.id, 'course')"
                        :name="fieldId(entry.id, 'course')"
                        :value="entry.enrollment_id"
                        required
                        :aria-invalid="isEntryIncomplete(entry)"
                        :aria-describedby="isEntryIncomplete(entry) ? fieldId(entry.id, 'required') : undefined"
                        :disabled="disabled || optionsLoading"
                        class="min-h-11 w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink disabled:bg-surface-muted"
                        @change="changeEnrollment(entry, ($event.target as HTMLSelectElement).value)"
                    >
                        <option value="" disabled>{{ $t('report.editor.lesson_entries.select_course') }}</option>
                        <option v-for="option in enrollmentOptions" :key="option.id" :value="option.id">
                            {{ option.course_name }}
                        </option>
                    </select>
                </div>
                <div class="min-w-0">
                    <label :for="fieldId(entry.id, 'lesson')" class="mb-1 block text-xs font-medium text-ink-muted">
                        {{ $t('report.editor.lesson_label') }}
                    </label>
                    <select
                        :id="fieldId(entry.id, 'lesson')"
                        :name="fieldId(entry.id, 'lesson')"
                        :value="entry.lesson_id || ''"
                        required
                        :aria-invalid="isEntryIncomplete(entry)"
                        :aria-describedby="isEntryIncomplete(entry) ? fieldId(entry.id, 'required') : undefined"
                        :disabled="disabled || !lessonsFor(entry).length"
                        class="min-h-11 w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink disabled:bg-surface-muted"
                        @change="changeLesson(entry, ($event.target as HTMLSelectElement).value)"
                    >
                        <option value="">{{ $t('report.editor.select_lesson') }}</option>
                        <option v-for="lesson in lessonsFor(entry)" :key="lesson.id" :value="lesson.id">
                            {{ $t('report.editor.progress_check.lesson', { sequence: lesson.sequence, title: lesson.title }) }}
                        </option>
                    </select>
                    <p v-if="isEntryIncomplete(entry)" :id="fieldId(entry.id, 'required')" class="mt-1 text-xs font-medium text-danger-ink" role="status">
                        {{ $t('report.editor.lesson_entries.select_lesson_required') }}
                    </p>
                </div>
            </div>

            <div class="mt-3 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                <div class="min-w-0">
                    <label :for="fieldId(entry.id, 'start')" class="mb-1 block text-xs font-medium text-ink-muted">
                        {{ $t('report.editor.progress_start_label') }}
                    </label>
                    <select
                        :id="fieldId(entry.id, 'start')"
                        :name="fieldId(entry.id, 'start')"
                        :value="progressStart(entry)"
                        :disabled="disabled"
                        class="min-h-11 w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink disabled:bg-surface-muted"
                        @change="changeProgress(entry, 'start', ($event.target as HTMLSelectElement).value)"
                    >
                        <option value="">{{ $t('report.editor.select_progress') }}</option>
                        <option v-for="letter in letters" :key="letter" :value="letter">{{ letter }}</option>
                    </select>
                </div>
                <div class="min-w-0">
                    <label :for="fieldId(entry.id, 'end')" class="mb-1 block text-xs font-medium text-ink-muted">
                        {{ $t('report.editor.progress_end_label') }}
                    </label>
                    <select
                        :id="fieldId(entry.id, 'end')"
                        :name="fieldId(entry.id, 'end')"
                        :value="progressEnd(entry)"
                        :disabled="disabled"
                        class="min-h-11 w-full rounded-lg border border-line-strong bg-surface-raised px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink disabled:bg-surface-muted"
                        @change="changeProgress(entry, 'end', ($event.target as HTMLSelectElement).value)"
                    >
                        <option value="">{{ $t('report.editor.select_progress') }}</option>
                        <option v-for="letter in letters" :key="letter" :value="letter">{{ letter }}</option>
                    </select>
                </div>
                <label class="flex min-h-11 items-center gap-2 rounded-md px-1 text-sm text-ink-muted">
                    <input
                        type="checkbox"
                        :id="fieldId(entry.id, 'completed')"
                        :name="fieldId(entry.id, 'completed')"
                        :checked="entry.is_completed"
                        :disabled="disabled"
                        class="h-5 w-5 rounded border-line-strong accent-warning-fill focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning-ink"
                        @change="updateEntry(entry.id, { is_completed: ($event.target as HTMLInputElement).checked })"
                    >
                    <span>{{ $t('report.editor.lesson_completed') }}</span>
                </label>
            </div>

            <div class="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <label :for="fieldId(entry.id, 'primary')" class="flex min-h-11 items-center gap-2 px-1 text-sm font-medium text-ink-muted">
                    <input
                        type="radio"
                        :id="fieldId(entry.id, 'primary')"
                        :name="`${editorId}-primary-entry`"
                        :checked="entry.id === primaryEntryId"
                        :disabled="disabled || entry.id === initialDraft?.id"
                        class="h-4 w-4 accent-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
                        @change="$emit('update:primaryEntryId', entry.id)"
                    >
                    <span>{{ $t(entry.id === primaryEntryId ? 'report.editor.lesson_entries.primary_label' : 'report.editor.lesson_entries.primary') }}</span>
                </label>
                <button
                    type="button"
                    :disabled="disabled"
                    class="min-h-11 rounded-md px-3 text-sm font-medium text-danger-ink hover:bg-danger-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-ink disabled:cursor-not-allowed disabled:opacity-50"
                    @click="removeEntry(entry.id)"
                >
                    {{ $t('report.editor.lesson_entries.remove', { index: index + 1 }) }}
                </button>
            </div>
        </fieldset>
        <span class="sr-only" aria-live="polite">{{ announcement }}</span>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ReportLessonEntryDTO } from '@/models/OccurrenceReport'
import { composeProgressLetter, createLessonEntryId, resolveLessonEntryCourseId } from '@/models/ReportEditorSnapshot'
import type { LessonEntryOption } from '@/services/report/ReportQueryService'

const props = withDefaults(defineProps<{
    entries: ReportLessonEntryDTO[]
    primaryEntryId: string | null
    editorId: string
    reportId?: string
    defaultEnrollmentId: string
    defaultCourseName?: string
    defaultLessons?: Array<{ id?: string; sequence?: number; title?: string }>
    options?: LessonEntryOption[]
    optionsLoading?: boolean
    optionsError?: string
    /** The options for this report have arrived, so a missing enrollment is real. */
    optionsLoaded?: boolean
    disabled?: boolean
}>(), {
    defaultCourseName: '',
    defaultLessons: () => [],
    options: () => [],
    optionsLoading: false,
    optionsError: '',
    optionsLoaded: false,
    disabled: false,
})

const emit = defineEmits<{
    'update:entries': [entries: ReportLessonEntryDTO[]]
    'update:primaryEntryId': [id: string | null]
    'retry-options': []
}>()

const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
const { t } = useI18n()
const announcement = ref('')
const enrollmentOptions = computed(() => {
    const options = [...props.options]
    if (props.defaultEnrollmentId && !options.some(option => option.id === props.defaultEnrollmentId)) {
        options.unshift({
            id: props.defaultEnrollmentId,
            course_id: '',
            course_name: props.defaultCourseName,
            lessons: props.defaultLessons.filter((lesson): lesson is { id: string; sequence?: number; title?: string } => Boolean(lesson.id)).map(lesson => ({
                id: lesson.id,
                sequence: lesson.sequence ?? 0,
                title: lesson.title ?? '',
            })),
        })
    }
    return options
})

// The server offers no lessons for a withdrawn enrollment, or one outside this
// class's teaching organization, and refuses to save it.
const anchorUnavailable = computed(() => props.optionsLoaded && !props.disabled
    && !props.options.some(option => option.id === props.defaultEnrollmentId))

const initialDraft = ref<ReportLessonEntryDTO | null>(null)
const draftDismissed = ref(false)
watch(() => props.reportId, () => {
    initialDraft.value = null
    draftDismissed.value = false
})
watch(() => [props.entries.length, props.defaultEnrollmentId, props.disabled, draftDismissed.value, props.reportId, anchorUnavailable.value] as const,
    ([count, enrollmentId, disabled, dismissed, , unavailable]) => {
        if (count || unavailable) {
            initialDraft.value = null
        } else if (enrollmentId && !disabled && !dismissed && !initialDraft.value) {
            initialDraft.value = { id: createLessonEntryId(), enrollment_id: enrollmentId, lesson_id: null, is_completed: false, progress_letter: null }
        }
    }, { immediate: true })
const displayedEntries = computed(() => props.entries.length ? props.entries : initialDraft.value ? [initialDraft.value] : [])

function fieldId(entryId: string, name: string) {
    return `${props.editorId}-entry-${entryId}-${name}`
}

function optionFor(entry: ReportLessonEntryDTO) {
    return enrollmentOptions.value.find(option => option.id === entry.enrollment_id)
}

function courseName(entry: ReportLessonEntryDTO) {
    return optionFor(entry)?.course_name || entry.course_name || ''
}

function isEntryIncomplete(entry: ReportLessonEntryDTO) {
    if (entry.id === initialDraft.value?.id) return false
    return !entry.enrollment_id || !entry.lesson_id || !resolveLessonEntryCourseId(entry, props.options)
}

function lessonsFor(entry: ReportLessonEntryDTO) {
    const option = optionFor(entry)
    const lessons = entry.id === initialDraft.value?.id && !option?.course_id ? [] : option?.lessons ?? []
    if (entry.lesson_id && !lessons.some(lesson => lesson.id === entry.lesson_id)) {
        return [...lessons, {
            id: entry.lesson_id,
            sequence: entry.lesson_sequence ?? 0,
            title: entry.lesson_title || '',
        }]
    }
    return lessons
}

function progressStart(entry: ReportLessonEntryDTO) {
    return entry.progress_letter?.split('-')[0] || ''
}

function progressEnd(entry: ReportLessonEntryDTO) {
    return entry.progress_letter?.split('-')[1] || ''
}

function updateEntry(entryId: string, patch: Partial<ReportLessonEntryDTO>) {
    if (entryId === initialDraft.value?.id) {
        const next = { ...initialDraft.value, ...patch }
        if (next.course_id && next.lesson_id) {
            emit('update:entries', [...props.entries, next])
            if (!props.primaryEntryId) emit('update:primaryEntryId', next.id)
        } else initialDraft.value = next
        return
    }
    emit('update:entries', props.entries.map(entry => entry.id === entryId ? { ...entry, ...patch } : entry))
}

function changeEnrollment(entry: ReportLessonEntryDTO, enrollmentId: string) {
    const option = enrollmentOptions.value.find(item => item.id === enrollmentId)
    updateEntry(entry.id, {
        enrollment_id: enrollmentId,
        lesson_id: null,
        is_completed: false,
        progress_letter: null,
        course_id: option?.course_id,
        course_name: option?.course_name,
        lesson_sequence: undefined,
        lesson_title: undefined,
    })
}

function changeLesson(entry: ReportLessonEntryDTO, lessonId: string) {
    const lesson = lessonsFor(entry).find(item => item.id === lessonId)
    const option = optionFor(entry)
    updateEntry(entry.id, {
        lesson_id: lessonId || null,
        course_id: option?.course_id || entry.course_id,
        course_name: option?.course_name,
        lesson_sequence: lesson?.sequence,
        lesson_title: lesson?.title,
    })
}

function changeProgress(entry: ReportLessonEntryDTO, edge: 'start' | 'end', letter: string) {
    const start = edge === 'start' ? letter : progressStart(entry)
    const end = edge === 'end' ? letter : progressEnd(entry)
    updateEntry(entry.id, { progress_letter: composeProgressLetter(start, end) || null })
}

function addEntry() {
    const enrollmentId = (anchorUnavailable.value ? props.options[0]?.id : props.defaultEnrollmentId) || enrollmentOptions.value[0]?.id || ''
    const option = enrollmentOptions.value.find(item => item.id === enrollmentId)
    const entry: ReportLessonEntryDTO = {
        id: createLessonEntryId(),
        enrollment_id: enrollmentId,
        course_id: option?.course_id || undefined,
        course_name: option?.course_name,
        lesson_id: null,
        is_completed: false,
        progress_letter: null,
    }
    const existing = initialDraft.value ? [initialDraft.value, ...props.entries] : props.entries
    emit('update:entries', [...existing, entry])
    if (!props.primaryEntryId) emit('update:primaryEntryId', existing[0]?.id ?? entry.id)
    announcement.value = t('report.editor.lesson_entries.added', { index: existing.length + 1 })
}

function removeEntry(entryId: string) {
    if (entryId === initialDraft.value?.id) {
        draftDismissed.value = true
        initialDraft.value = null
        return
    }
    if (props.entries.length === 1) draftDismissed.value = true
    const index = props.entries.findIndex(entry => entry.id === entryId)
    const next = props.entries.filter(entry => entry.id !== entryId)
    emit('update:entries', next)
    if (props.primaryEntryId === entryId) emit('update:primaryEntryId', next[Math.min(index, next.length - 1)]?.id ?? null)
    announcement.value = t('report.editor.lesson_entries.removed', { index: index + 1 })
}
</script>
