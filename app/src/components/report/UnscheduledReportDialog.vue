<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/AppDialog.vue'
import RatingInput from '@/components/ui/RatingInput.vue'
import { useFeedback } from '@/composables/useFeedback'
import { safeExternalHref } from '@/utils/safeExternalHref'
import type { useUnscheduledReports } from '@/composables/useUnscheduledReports'
import type { EnrollmentHistoryReport, UnscheduledReportFields } from '@/models/EnrollmentHistoryReport'

/**
 * Edit an unscheduled report (a source report with no matching lesson), or
 * assign it to a lesson so it becomes that lesson's regular report.
 */
const props = defineProps<{
    report: EnrollmentHistoryReport | null
    reports: ReturnType<typeof useUnscheduledReports>
    lessons: Array<{ id?: string; sequence?: number | null; title?: string | null }>
}>()
const emit = defineEmits<{ close: []; assigned: [] }>()
const { t } = useI18n()
const { success, reportError } = useFeedback()
// The parent owns this composable; its selection refs are the dialog's form state.
const { occurrence, includeInternal, overwrite } = props.reports

type Form = Required<Omit<UnscheduledReportFields, 'attendance_status'>> & { attendance_status: '' | 'present' | 'absent' | 'pending' }
const form = ref<Form>(emptyForm())
const saving = ref(false)
const assignOpen = ref(false)

function emptyForm(): Form {
    return {
        attendance_status: '', absence_reason: '', is_completed: false, lesson_id: '', progress_letter: '',
        class_participation: null, classroom_behavior: null, content: '', contact_notes: '', class_notes: '', external_link: '',
    }
}
watch(() => props.report?.id, () => {
    const row = props.report
    assignOpen.value = false
    if (!row) return
    form.value = {
        attendance_status: (['present', 'absent', 'pending'].includes(row.attendance_status ?? '') ? row.attendance_status : '') as Form['attendance_status'],
        absence_reason: row.absence_reason ?? '', is_completed: row.is_completed ?? false, lesson_id: row.lesson_id ?? '',
        progress_letter: row.progress_letter ?? '', class_participation: row.class_participation ?? null, classroom_behavior: row.classroom_behavior ?? null,
        content: row.content ?? '', contact_notes: row.contact_notes ?? '', class_notes: row.class_notes ?? '', external_link: row.external_link ?? '',
    }
}, { immediate: true })

const sourceHref = computed(() => safeExternalHref(props.report?.external_link))
const fieldLabels = computed<Record<string, string>>(() => ({
    lesson_id: t('report.unscheduled.lesson'), is_completed: t('report.unscheduled.completed'), progress_letter: t('report.unscheduled.progress_letter'),
    attendance_status: t('report.unscheduled.attendance'), absence_reason: t('report.unscheduled.absence_reason'),
    class_participation: t('report.unscheduled.participation'), classroom_behavior: t('report.unscheduled.behavior'),
    content: t('report.unscheduled.content'), contact_notes: t('report.unscheduled.contact_notes'),
    class_notes: t('report.unscheduled.class_notes'), external_link: t('report.unscheduled.report_link'),
}))

function lessonLabel(lesson: { sequence?: number | null; title?: string | null }) {
    return [lesson.sequence ? `${lesson.sequence}.` : '', lesson.title ?? ''].join(' ').trim()
}
function nullable(value: string) {
    return value.trim() ? value : null
}

async function save() {
    const row = props.report
    if (!row || saving.value) return
    saving.value = true
    try {
        const value = form.value
        await props.reports.save(row, {
            attendance_status: value.attendance_status || null,
            absence_reason: value.attendance_status === 'absent' ? nullable(value.absence_reason ?? '') : null,
            is_completed: value.is_completed, lesson_id: value.lesson_id || null,
            progress_letter: nullable((value.progress_letter ?? '').toUpperCase()),
            class_participation: value.class_participation, classroom_behavior: value.classroom_behavior,
            content: value.content, contact_notes: value.contact_notes, class_notes: value.class_notes,
            external_link: nullable(value.external_link ?? ''),
        })
        success('report.unscheduled.saved')
        emit('close')
    } catch (error) {
        reportError(error, 'report.unscheduled.save_failed')
    } finally {
        saving.value = false
    }
}

async function openAssign() {
    if (!props.report) return
    assignOpen.value = true
    await props.reports.choose(props.report)
}
async function assign(apply: boolean) {
    const bound = await props.reports.bind(apply)
    if (bound) {
        success('report.unscheduled.assigned')
        emit('assigned')
        emit('close')
    }
}

const inputClass = 'mt-1 block w-full rounded-xl border border-line-strong bg-surface-raised px-3 py-2.5 text-base text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600'
const labelClass = 'block text-sm font-bold text-ink-muted'
</script>

<template>
    <AppDialog :open="Boolean(report)" size="lg"
        :title="report ? t('report.unscheduled.dialog_title', { date: report.report_date }) : ''"
        :description="t('report.unscheduled.dialog_description')" @close="emit('close')">
        <form v-if="report" id="unscheduled-report-form" class="space-y-4" data-testid="unscheduled-report-form" @submit.prevent="save">
            <div class="grid gap-4 sm:grid-cols-2">
                <label :class="labelClass">{{ t('report.unscheduled.attendance') }}
                    <select v-model="form.attendance_status" :class="inputClass" data-autofocus>
                        <option value="">{{ t('report.unscheduled.attendance_unset') }}</option>
                        <option value="present">{{ t('attendance.present') }}</option>
                        <option value="absent">{{ t('attendance.absent') }}</option>
                        <option value="pending">{{ t('attendance.pending') }}</option>
                    </select>
                </label>
                <label v-if="form.attendance_status === 'absent'" :class="labelClass">{{ t('report.unscheduled.absence_reason') }}
                    <input v-model="form.absence_reason" type="text" maxlength="200" :class="inputClass">
                </label>
                <label :class="labelClass">{{ t('report.unscheduled.lesson') }}
                    <select v-model="form.lesson_id" :class="inputClass">
                        <option value="">{{ t('report.unscheduled.lesson_unset') }}</option>
                        <option v-for="lesson in lessons" :key="lesson.id" :value="lesson.id">{{ lessonLabel(lesson) }}</option>
                    </select>
                </label>
                <label :class="labelClass">{{ t('report.unscheduled.progress_letter') }}
                    <input v-model="form.progress_letter" type="text" maxlength="1" pattern="[A-Za-z]" autocapitalize="characters" :class="inputClass">
                </label>
            </div>
            <label class="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold text-ink-muted">
                <input v-model="form.is_completed" type="checkbox" class="h-5 w-5 accent-brand-600">
                {{ t('report.unscheduled.completed') }}
            </label>
            <div class="grid gap-4 sm:grid-cols-2">
                <div>
                    <span :class="labelClass">{{ t('report.unscheduled.participation') }}</span>
                    <RatingInput v-model="form.class_participation" />
                </div>
                <div>
                    <span :class="labelClass">{{ t('report.unscheduled.behavior') }}</span>
                    <RatingInput v-model="form.classroom_behavior" />
                </div>
            </div>
            <label :class="labelClass">{{ t('report.unscheduled.content') }}
                <textarea v-model="form.content" rows="4" :class="inputClass" />
            </label>
            <label :class="labelClass">{{ t('report.unscheduled.contact_notes') }}
                <textarea v-model="form.contact_notes" rows="3" :class="inputClass" />
            </label>
            <label :class="labelClass">{{ t('report.unscheduled.class_notes') }}
                <textarea v-model="form.class_notes" rows="3" :class="inputClass" />
            </label>
            <label :class="labelClass">{{ t('report.unscheduled.report_link') }}
                <input v-model="form.external_link" type="url" inputmode="url" maxlength="2048" :class="inputClass">
            </label>
            <a v-if="sourceHref" :href="sourceHref" target="_blank" rel="noopener noreferrer"
                class="inline-flex min-h-11 items-center rounded-xl border border-info-ink/30 bg-info-soft px-4 text-sm font-bold text-info-ink hover:bg-info-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-ink">
                {{ t('report.unscheduled.view_source') }}
            </a>
        </form>

        <section v-if="report" class="mt-6 rounded-2xl border border-line bg-surface p-4" :aria-busy="reports.binding.value">
            <h3 class="font-black text-ink">{{ t('report.unscheduled.assign_title') }}</h3>
            <p class="mt-1 text-sm text-ink-muted">{{ t('report.unscheduled.assign_hint') }}</p>
            <button v-if="!assignOpen" type="button" data-testid="unscheduled-find-occurrences"
                class="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-line-strong bg-surface-raised px-4 text-sm font-bold text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                @click="openAssign">
                {{ t('report.unscheduled.find_occurrences') }}
            </button>
            <template v-else>
                <p v-if="reports.bindMessage.value" role="status" class="mt-3 text-sm text-ink-muted">
                    {{ t(reports.bindMessage.value.i18nKey, reports.bindMessage.value.i18nParams ?? {}) }}
                </p>
                <label v-if="reports.candidates.value.length" :class="[labelClass, 'mt-3']">{{ t('report.unscheduled.occurrence') }}
                    <select v-model="occurrence" :class="inputClass">
                        <option value="">{{ t('report.unscheduled.occurrence_placeholder') }}</option>
                        <option v-for="item in reports.candidates.value" :key="item.id" :value="item.id">
                            {{ item.occurrence_date }} · {{ item.class_name }}<template v-if="item.start_time"> · {{ item.start_time.slice(0, 5) }}–{{ item.end_time?.slice(0, 5) }}</template>
                        </option>
                    </select>
                </label>
                <button v-if="reports.candidateCursor.value" type="button" :disabled="reports.binding.value"
                    class="mt-2 min-h-11 cursor-pointer rounded-xl px-3 text-sm font-bold text-brand-ink hover:bg-brand-soft"
                    @click="reports.choose(report, true)">
                    {{ t('report.unscheduled.more_occurrences') }}
                </button>
                <label v-if="reports.occurrence.value && report.class_notes" class="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink-muted">
                    <input v-model="includeInternal" type="checkbox" class="h-5 w-5 accent-brand-600">
                    {{ t('report.unscheduled.include_internal') }}
                </label>
                <fieldset v-if="reports.conflicts.value.length" class="mt-3">
                    <legend class="text-sm font-black text-ink">{{ t('report.unscheduled.conflicts_title') }}</legend>
                    <label v-for="conflict in reports.conflicts.value" :key="conflict.field" class="mt-2 flex cursor-pointer items-start gap-3 text-sm text-ink-muted">
                        <input v-model="overwrite" type="checkbox" :value="conflict.field" class="mt-0.5 h-5 w-5 shrink-0 accent-brand-600">
                        <span><strong>{{ fieldLabels[conflict.field] ?? conflict.field }}</strong>：{{ conflict.before ?? '—' }} → {{ conflict.after ?? '—' }}</span>
                    </label>
                    <p class="mt-2 text-xs text-ink-muted">{{ t('report.unscheduled.conflicts_hint') }}</p>
                </fieldset>
                <button v-if="reports.occurrence.value" type="button" :disabled="reports.binding.value" data-testid="unscheduled-assign"
                    class="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-neutral-fill px-4 text-sm font-bold text-white hover:bg-neutral-fill-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                    @click="assign(Boolean(reports.preview.value))">
                    {{ reports.preview.value ? t('report.unscheduled.confirm_assign') : t('report.unscheduled.check_differences') }}
                </button>
            </template>
        </section>

        <template #footer>
            <button type="button" class="min-h-11 cursor-pointer rounded-xl px-4 text-sm font-bold text-ink-muted hover:bg-surface-muted" @click="emit('close')">
                {{ t('common.cancel') }}
            </button>
            <button type="submit" form="unscheduled-report-form" :disabled="saving" data-testid="unscheduled-save"
                class="min-h-11 cursor-pointer rounded-xl bg-brand-700 px-5 text-sm font-bold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-800">
                {{ saving ? t('common.saving') : t('common.save') }}
            </button>
        </template>
    </AppDialog>
</template>
