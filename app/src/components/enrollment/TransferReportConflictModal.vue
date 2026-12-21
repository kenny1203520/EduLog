<script setup lang="ts">
import AppDialog from '@/components/ui/AppDialog.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { OccurrenceReportDTO } from '@/models/OccurrenceReport'
import RichTextViewer from '@/components/text-editor/RichTextViewer.vue'
import type { SingleLessonTransferConflict } from '@/services/enrollment/SingleLessonTransferConflictService'
import type { TransferConflictDisplayContext } from '@/services/enrollment/EnrollmentTransferQueryService'
import {
    TRANSFER_REPORT_FIELDS,
    createDefaultTransferFieldSelections,
    transferFieldDiffers,
    type TransferReportField,
    type TransferReportFieldSelections,
    type TransferReportFieldSource
} from '@/services/report/ReportFieldConflictService'
import {
    TransferReportConflictDisplayService,
    type TransferConflictDisplayValue
} from '@/services/report/TransferReportConflictDisplayService'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { copyToClipboard } from '@/utils/clipboard'

const props = defineProps<{
    conflict: SingleLessonTransferConflict
    isResolving?: boolean
}>()

const emit = defineEmits<{
    cancel: []
    resolve: [selections: TransferReportFieldSelections]
}>()

const { t } = useI18n()
const preferences = usePreferencesStore()
const copiedId = ref('')
const selections = ref(createDefaultTransferFieldSelections(
    props.conflict.sourceReport,
    props.conflict.targetReport
))

watch(() => props.conflict, conflict => {
    selections.value = createDefaultTransferFieldSelections(conflict.sourceReport, conflict.targetReport)
}, { deep: false })

const labels: Record<TransferReportField, string> = {
    lesson_id: 'report.fields.lesson_name',
    is_completed: 'report.fields.is_completed',
    progress_letter: 'report.fields.progress_letter',
    attendance: 'report.fields.attendance_status',
    class_participation: 'report.fields.class_participation',
    classroom_behavior: 'report.fields.classroom_behavior',
    contact_notes: 'report.fields.contact_notes',
    class_notes: 'report.fields.class_notes',
    content: 'report.fields.content',
    external_link: 'report.fields.external_link'
}

const differingFields = computed(() => TRANSFER_REPORT_FIELDS.filter(field =>
    transferFieldDiffers(props.conflict.sourceReport, props.conflict.targetReport, field)
))

const sourceHeading = computed(() => TransferReportConflictDisplayService.formatContext(
    props.conflict.sourceContext,
    preferences.locale,
    preferences.timeZone,
    t
))
const targetHeading = computed(() => TransferReportConflictDisplayService.formatContext(
    props.conflict.targetContext,
    preferences.locale,
    preferences.timeZone,
    t
))

const comparisonRows = computed(() => differingFields.value.map(field => ({
    field,
    source: displayValue(props.conflict.sourceReport, props.conflict.sourceContext, field),
    target: displayValue(props.conflict.targetReport, props.conflict.targetContext, field)
})))

const technicalGroups = computed(() => [
    {
        key: 'source',
        label: t('student.transfer_conflict.source_report'),
        items: technicalItems(props.conflict.sourceReport, props.conflict.sourceContext)
    },
    {
        key: 'target',
        label: t('student.transfer_conflict.target_report'),
        items: technicalItems(props.conflict.targetReport, props.conflict.targetContext)
    }
])

function displayValue(
    report: OccurrenceReportDTO | null,
    context: TransferConflictDisplayContext,
    field: TransferReportField
): TransferConflictDisplayValue {
    return TransferReportConflictDisplayService.formatField(report, context, field, t)
}

function technicalItems(report: OccurrenceReportDTO | null, context: TransferConflictDisplayContext) {
    return [
        { label: t('student.transfer_conflict.report_id'), value: report?.id },
        { label: t('student.transfer_conflict.occurrence_id'), value: context.occurrenceId },
        { label: t('student.transfer_conflict.session_id'), value: context.sessionId },
        { label: t('student.transfer_conflict.classroom_id'), value: context.classroomId },
        { label: t('student.transfer_conflict.lesson_id'), value: context.lessonId },
        { label: t('student.transfer_conflict.enrollment_id'), value: props.conflict.enrollmentId }
    ].filter((item): item is { label: string; value: string } => Boolean(item.value))
}

function selectAll(source: TransferReportFieldSource) {
    differingFields.value.forEach(field => {
        selections.value[field] = source
    })
}

function toneClass(value: TransferConflictDisplayValue): string {
    if (value.kind !== 'text') return 'text-ink-muted'
    if (value.tone === 'success') return 'text-brand-ink bg-brand-muted'
    if (value.tone === 'danger') return 'text-danger-ink bg-danger-soft'
    if (value.tone === 'warning') return 'text-warning-ink bg-warning-soft'
    return 'text-ink-muted'
}

async function copyId(value: string) {
    if (!await copyToClipboard(value)) return
    copiedId.value = value
    window.setTimeout(() => {
        if (copiedId.value === value) copiedId.value = ''
    }, 1600)
}

</script>

<template>
    <AppDialog open :title="t('student.transfer_conflict.title')" :description="t('student.transfer_conflict.description')"
        size="xl" :dismissible="!isResolving" @close="emit('cancel')">
        <div data-testid="conflict-body" class="space-y-6 py-1">
            <div class="grid gap-3 sm:grid-cols-2">
                <section class="rounded-2xl border border-warning-ink/30 bg-warning-soft/60 p-4">
                    <p class="text-xs font-black uppercase tracking-widest text-warning-ink">
                        {{ t('student.transfer_conflict.source_report') }}
                    </p>
                    <h3 class="mt-2 text-base font-black text-ink">{{ sourceHeading.title }}</h3>
                    <p class="mt-1 text-sm font-bold text-ink-muted">{{ sourceHeading.details }}</p>
                </section>
                <section class="rounded-2xl border border-brand-200 bg-brand-soft/60 p-4">
                    <p class="text-xs font-black uppercase tracking-widest text-brand-ink">
                        {{ t('student.transfer_conflict.target_report') }}
                    </p>
                    <h3 class="mt-2 text-base font-black text-ink">{{ targetHeading.title }}</h3>
                    <p class="mt-1 text-sm font-bold text-ink-muted">{{ targetHeading.details }}</p>
                </section>
            </div>

            <div v-if="!conflict.sourceReport" data-testid="no-source-report"
                class="rounded-2xl border border-info-ink/30 bg-info-soft p-5 text-sm font-bold leading-relaxed text-info-ink">
                {{ t('student.transfer_conflict.no_source_report') }}
            </div>

            <template v-else>
                <div class="flex flex-wrap gap-2">
                    <button type="button" class="rounded-xl bg-warning-fill px-4 py-2 text-xs font-black text-white"
                        @click="selectAll('source')">
                        {{ t('student.transfer_conflict.use_all_source') }}
                    </button>
                    <button type="button" class="rounded-xl bg-surface-muted px-4 py-2 text-xs font-black text-ink-muted"
                        @click="selectAll('target')">
                        {{ t('student.transfer_conflict.keep_all_target') }}
                    </button>
                </div>

                <div class="space-y-4">
                    <section v-for="row in comparisonRows" :key="row.field"
                        class="overflow-hidden rounded-2xl border border-line">
                        <h3 class="bg-surface px-4 py-3 text-sm font-black text-ink">
                            {{ t(labels[row.field]) }}
                        </h3>
                        <div class="grid gap-0 sm:grid-cols-2">
                            <label class="cursor-pointer border-b border-line p-4 sm:border-b-0 sm:border-r"
                                :class="selections[row.field] === 'source' ? 'bg-warning-soft ring-2 ring-inset ring-warning-ink' : ''">
                                <span class="flex items-center gap-2 text-xs font-black text-warning-ink">
                                    <input v-model="selections[row.field]" type="radio" :name="row.field" value="source">
                                    {{ t('student.transfer_conflict.source_report') }}
                                </span>
                                <div class="mt-3 min-w-0">
                                    <RichTextViewer v-if="row.source.kind === 'rich'" :content="row.source.content"
                                        :font-scale="preferences.editorFontScale" />
                                    <a v-else-if="row.source.kind === 'link'" :href="row.source.href" target="_blank" rel="noopener noreferrer"
                                        class="block break-words font-bold text-info-ink underline decoration-info-ink/40 underline-offset-4">
                                        {{ row.source.text }}<span v-if="row.source.detail" class="block text-xs font-medium text-ink-muted">{{ row.source.detail }}</span>
                                    </a>
                                    <div v-else-if="row.source.kind === 'rating'" class="flex items-center gap-2">
                                        <span class="text-warning-ink" :aria-label="row.source.text">
                                            <span v-for="star in 5" :key="star" :class="star <= row.source.rating ? '' : 'text-line-strong'">★</span>
                                        </span>
                                        <span class="text-sm font-black text-ink-muted">{{ row.source.text }}</span>
                                    </div>
                                    <span v-else class="inline-flex rounded-lg px-2 py-1 text-sm font-bold" :class="toneClass(row.source)">
                                        {{ row.source.text }}
                                    </span>
                                </div>
                            </label>

                            <label class="cursor-pointer p-4"
                                :class="selections[row.field] === 'target' ? 'bg-brand-soft ring-2 ring-inset ring-brand-400' : ''">
                                <span class="flex items-center gap-2 text-xs font-black text-brand-ink">
                                    <input v-model="selections[row.field]" type="radio" :name="row.field" value="target">
                                    {{ t('student.transfer_conflict.target_report') }}
                                </span>
                                <div class="mt-3 min-w-0">
                                    <RichTextViewer v-if="row.target.kind === 'rich'" :content="row.target.content"
                                        :font-scale="preferences.editorFontScale" />
                                    <a v-else-if="row.target.kind === 'link'" :href="row.target.href" target="_blank" rel="noopener noreferrer"
                                        class="block break-words font-bold text-info-ink underline decoration-info-ink/40 underline-offset-4">
                                        {{ row.target.text }}<span v-if="row.target.detail" class="block text-xs font-medium text-ink-muted">{{ row.target.detail }}</span>
                                    </a>
                                    <div v-else-if="row.target.kind === 'rating'" class="flex items-center gap-2">
                                        <span class="text-warning-ink" :aria-label="row.target.text">
                                            <span v-for="star in 5" :key="star" :class="star <= row.target.rating ? '' : 'text-line-strong'">★</span>
                                        </span>
                                        <span class="text-sm font-black text-ink-muted">{{ row.target.text }}</span>
                                    </div>
                                    <span v-else class="inline-flex rounded-lg px-2 py-1 text-sm font-bold" :class="toneClass(row.target)">
                                        {{ row.target.text }}
                                    </span>
                                </div>
                            </label>
                        </div>
                    </section>
                </div>
            </template>

            <details data-testid="technical-details" class="rounded-2xl border border-line bg-surface">
                <summary class="cursor-pointer select-none px-5 py-4 text-sm font-black text-ink-muted">
                    {{ t('student.transfer_conflict.technical_details') }}
                </summary>
                <div class="grid gap-5 border-t border-line p-5 sm:grid-cols-2">
                    <section v-for="group in technicalGroups" :key="group.key">
                        <h3 class="text-xs font-black uppercase tracking-widest text-ink-muted">{{ group.label }}</h3>
                        <dl class="mt-3 space-y-3">
                            <div v-for="item in group.items" :key="item.label" class="rounded-xl bg-surface-raised p-3">
                                <dt class="text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ item.label }}</dt>
                                <dd class="mt-1 flex items-center gap-2">
                                    <code class="min-w-0 flex-1 break-all text-xs text-ink-muted">{{ item.value }}</code>
                                    <button type="button" class="shrink-0 rounded-lg bg-surface-muted px-2 py-1 text-[10px] font-black text-ink-muted"
                                        @click="copyId(item.value)">
                                        {{ copiedId === item.value ? t('student.transfer_conflict.copied') : t('student.transfer_conflict.copy_id') }}
                                    </button>
                                </dd>
                            </div>
                        </dl>
                    </section>
                </div>
            </details>
        </div>

        <template #footer>
            <button type="button" :disabled="isResolving" @click="emit('cancel')"
                class="min-h-11 flex-1 cursor-pointer rounded-2xl px-5 py-4 font-black text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink disabled:cursor-not-allowed disabled:opacity-50">
                {{ t('student.transfer_conflict.cancel_transfer') }}
            </button>
            <button type="button" :disabled="isResolving" :aria-busy="isResolving || undefined" @click="emit('resolve', selections)"
                class="min-h-11 flex-1 cursor-pointer rounded-2xl bg-warning-fill px-5 py-4 font-black text-white transition-colors hover:bg-warning-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
                {{ isResolving ? t('common.loading') : t('student.transfer_conflict.confirm') }}
            </button>
        </template>
    </AppDialog>
</template>
