<script setup lang="ts">
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { SingleLessonTransferHistoryItem } from '@/services/enrollment/EnrollmentTransferQueryService'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { DateUtils } from '@/utils/dateUtils'
import { domainErrorCode, mapDomainError } from '@/services/errors/mapDomainError'
import AppDialog from '@/components/ui/AppDialog.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import { mapErrorKey } from '@/services/errors/mapErrorKey'
import { EnrollmentTransferQueryService } from '@/services/enrollment/EnrollmentTransferQueryService'
import { EnrollmentCommandService } from '@/services/enrollment/EnrollmentCommandService'

const props = defineProps<{
    isOpen: boolean
    enrollmentId: string | null
}>()

const emit = defineEmits<{ 'update:isOpen': [value: boolean]; changed: [] }>()
const { t } = useI18n()

// Never show a raw thrown message: a recognized domain sentinel code gets its
// specific translation, anything else falls back to the call site's generic,
// translated description.
function describeError(cause: unknown, fallbackKey: string): string {
    const message = cause instanceof Error ? cause.message : undefined
    const domain = mapDomainError(domainErrorCode(cause))
    if (domain) return t(domain.i18nKey)
    if (message) return t(fallbackKey)
    return t(mapErrorKey(cause).i18nKey)
}

const preferences = usePreferencesStore()
const history = ref<SingleLessonTransferHistoryItem[]>([])
const isLoading = ref(false)
const error = ref<string | null>(null)
const effectiveTargets = ref<Array<{ transfer_id: string; target_occurrence_id: string; is_effective_target: boolean; target_report_id: string | null }>>([])
const repairingTransferId = ref<string | null>(null)
const pendingCancel = ref<SingleLessonTransferHistoryItem | null>(null)
const isCancelling = ref(false)
const notice = ref<string | null>(null)

const activeHistory = computed(() => history.value.filter(item => !item.cancelled_at))
const closedHistory = computed(() => history.value.filter(item => item.cancelled_at))

function close() {
    emit('update:isOpen', false)
}

function formatDate(value: string) {
    return DateUtils.displayDate(value, preferences.locale, preferences.timeZone)
}

function formatDateTime(value: string) {
    return DateUtils.displayDateTime(value, preferences.locale, preferences.timeZone)
}

function formatTime(start: string | null, end: string | null) {
    const display = (value: string | null) => value?.slice(0, 5) || ''
    return [display(start), display(end)].filter(Boolean).join(' – ') || '-'
}

function occurrenceTitle(item: SingleLessonTransferHistoryItem, side: 'source' | 'target') {
    const prefix = side === 'source' ? 'source' : 'target'
    const session = item[`${prefix}_session_name` as keyof SingleLessonTransferHistoryItem] as string | null
    const classroom = item[`${prefix}_classroom_name` as keyof SingleLessonTransferHistoryItem] as string | null
    return [item.course_display_name, session, classroom].filter(Boolean).join(' · ') || '-'
}

function occurrenceDate(item: SingleLessonTransferHistoryItem, side: 'source' | 'target') {
    const prefix = side === 'source' ? 'source' : 'target'
    return item[`${prefix}_occurrence_date` as keyof SingleLessonTransferHistoryItem] as string
}

function occurrenceTime(item: SingleLessonTransferHistoryItem, side: 'source' | 'target') {
    const prefix = side === 'source' ? 'source' : 'target'
    return formatTime(
        item[`${prefix}_start_time` as keyof SingleLessonTransferHistoryItem] as string | null,
        item[`${prefix}_end_time` as keyof SingleLessonTransferHistoryItem] as string | null
    )
}

function effectiveTargetFor(item: SingleLessonTransferHistoryItem) {
    return effectiveTargets.value.find(target => target.transfer_id === item.id && target.is_effective_target)
}

function isMissingTargetReport(item: SingleLessonTransferHistoryItem) {
    return effectiveTargetFor(item)?.target_report_id === null
}

async function repairTargetReport(item: SingleLessonTransferHistoryItem) {
    const target = effectiveTargetFor(item)
    if (!props.enrollmentId || !target || target.target_report_id || repairingTransferId.value) return
    repairingTransferId.value = item.id
    try {
        await EnrollmentTransferQueryService.repairSingleLessonTransferReport(props.enrollmentId, target.target_occurrence_id)
        await loadHistory()
    } catch (cause) {
        error.value = describeError(cause, 'student.transfer_history.repair_error')
    } finally {
        repairingTransferId.value = null
    }
}

function requestCancel(item: SingleLessonTransferHistoryItem) {
    error.value = null
    notice.value = null
    pendingCancel.value = item
}

async function confirmCancel() {
    const item = pendingCancel.value
    if (!item || isCancelling.value) return
    isCancelling.value = true
    try {
        const result = await EnrollmentCommandService.cancelSingleLessonTransfer(item.id)
        notice.value = t(result.targetReportRetained
            ? 'student.transfer_history.cancelled_target_retained'
            : 'student.transfer_history.cancelled')
        pendingCancel.value = null
        emit('changed')
        await loadHistory()
    } catch (cause) {
        pendingCancel.value = null
        error.value = describeError(cause, 'student.transfer_history.cancel_error')
    } finally {
        isCancelling.value = false
    }
}

async function loadHistory() {
    if (!props.enrollmentId) return
    isLoading.value = true
    error.value = null
    try {
        const [historyItems, targets] = await Promise.all([
            EnrollmentTransferQueryService.getSingleLessonTransferHistory(props.enrollmentId),
            EnrollmentTransferQueryService.getEffectiveSingleLessonTransferTargets(props.enrollmentId)
        ])
        history.value = historyItems
        effectiveTargets.value = targets
    } catch (cause) {
        error.value = describeError(cause, 'student.transfer_history.load_error')
    } finally {
        isLoading.value = false
    }
}

watch(() => [props.isOpen, props.enrollmentId], ([isOpen]) => {
    if (isOpen) void loadHistory()
}, { immediate: true })
</script>

<template>
    <AppDialog :open="isOpen" :title="$t('student.transfer_history.title')" :description="$t('student.transfer_history.subtitle')"
        size="xl" @close="close">
        <template #icon>
            <div class="shrink-0 rounded-xl bg-warning-soft p-2.5 text-warning-ink">
                <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
            </div>
        </template>

        <div class="py-1">
            <p v-if="notice" role="status" class="mb-4 rounded-xl border border-brand-200 bg-brand-soft px-4 py-3 text-sm font-bold text-brand-ink">{{ notice }}</p>
            <div v-if="isLoading" class="flex flex-col items-center justify-center py-16 text-ink-muted">
                <svg class="mb-3 h-8 w-8 animate-spin text-brand-ink" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                <span class="text-sm font-bold">{{ $t('student.transfer_history.loading') }}</span>
            </div>

            <div v-else-if="error" class="mx-auto max-w-md rounded-2xl border border-danger-ink/30 bg-danger-soft p-6 text-center">
                <p class="font-bold text-danger-ink">{{ $t('student.transfer_history.load_error') }}</p>
                <p class="mt-1 break-words text-sm text-danger-ink">{{ error }}</p>
                <button type="button" class="mt-4 rounded-xl bg-danger-fill px-4 py-2 text-sm font-black text-white hover:bg-danger-fill-hover" @click="loadHistory">{{ $t('student.transfer_history.retry') }}</button>
            </div>

            <div v-else-if="history.length === 0" class="flex flex-col items-center justify-center py-16 text-center text-ink-muted">
                <svg class="mb-3 h-12 w-12 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M12 8v4l3 3m7-3a10 10 0 11-20 0 10 10 0 0120 0z" /></svg>
                <p class="font-bold">{{ $t('student.transfer_history.empty') }}</p>
            </div>

            <div v-else class="space-y-8">
                <section v-if="activeHistory.length" aria-labelledby="active-transfer-history">
                    <h4 id="active-transfer-history" class="mb-3 flex items-center gap-2 text-sm font-black text-brand-ink"><span class="h-2 w-2 animate-pulse rounded-full bg-brand-500" />{{ $t('student.transfer_history.active') }}</h4>
                    <div class="space-y-3">
                        <article v-for="item in activeHistory" :key="item.id" class="relative overflow-hidden rounded-2xl border border-brand-200 bg-surface-raised shadow-sm">
                            <div class="absolute inset-y-0 left-0 w-1 bg-brand-500" />
                            <div class="p-4 pl-5 sm:p-5 sm:pl-6">
                                <div class="mb-4 flex flex-wrap items-center justify-between gap-2"><StatusBadge tone="brand" size="sm">{{ $t('student.transfer_history.active') }}</StatusBadge><span class="text-xs font-semibold text-ink-muted">{{ $t('student.transfer_history.created_at', { date: formatDateTime(item.created_at) }) }}</span></div>
                                <div class="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                                    <div class="rounded-xl bg-surface p-3"><p class="text-[11px] font-black uppercase tracking-wider text-ink-muted">{{ $t('student.transfer_history.source') }}</p><p class="mt-1 font-bold text-ink">{{ occurrenceTitle(item, 'source') }}</p><p class="mt-1 text-sm text-ink-muted">{{ formatDate(occurrenceDate(item, 'source')) }} · {{ occurrenceTime(item, 'source') }}</p></div>
                                    <div class="flex items-center justify-center text-warning-ink"><svg class="h-6 w-6 rotate-90 sm:rotate-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 12h14m-5-5 5 5-5 5" /></svg></div>
                                    <div class="rounded-xl bg-brand-soft/70 p-3"><p class="text-[11px] font-black uppercase tracking-wider text-brand-ink">{{ $t('student.transfer_history.target') }}</p><p class="mt-1 font-bold text-ink">{{ occurrenceTitle(item, 'target') }}</p><p class="mt-1 text-sm text-ink-muted">{{ formatDate(occurrenceDate(item, 'target')) }} · {{ occurrenceTime(item, 'target') }}</p></div>
                                </div>
                                <div class="mt-4 flex flex-wrap items-center justify-end gap-3">
                                    <template v-if="effectiveTargetFor(item)">
                                    <span v-if="!isMissingTargetReport(item)" class="text-xs font-bold text-brand-ink">{{ $t('student.transfer_history.report_exists') }}</span>
                                    <template v-else>
                                        <span class="text-xs font-bold text-warning-ink">{{ $t('student.transfer_history.report_missing') }}</span>
                                        <button type="button" :disabled="repairingTransferId === item.id" @click="repairTargetReport(item)"
                                            class="rounded-xl bg-warning-fill px-3 py-2 text-xs font-black text-white transition hover:bg-warning-fill-hover disabled:cursor-not-allowed disabled:opacity-60">
                                            {{ repairingTransferId === item.id ? $t('student.transfer_history.repairing') : $t('student.transfer_history.repair_report') }}
                                        </button>
                                    </template>
                                    </template>
                                    <button type="button" :disabled="isCancelling" @click="requestCancel(item)"
                                        class="cursor-pointer rounded-xl border border-danger-ink/30 bg-surface-raised px-3 py-2 text-xs font-black text-danger-ink transition-colors hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-ink disabled:cursor-not-allowed disabled:opacity-60">
                                        {{ $t('student.transfer_history.cancel_transfer') }}
                                    </button>
                                </div>
                            </div>
                        </article>
                    </div>
                </section>

                <section v-if="closedHistory.length" aria-labelledby="closed-transfer-history">
                    <h4 id="closed-transfer-history" class="mb-3 flex items-center gap-2 text-sm font-black text-ink-muted"><span class="h-2 w-2 rounded-full bg-line-strong" />{{ $t('student.transfer_history.closed') }}</h4>
                    <div class="space-y-3">
                        <article v-for="item in closedHistory" :key="item.id" class="relative overflow-hidden rounded-2xl border border-line bg-surface-raised shadow-sm opacity-90">
                            <div class="absolute inset-y-0 left-0 w-1 bg-line-strong" />
                            <div class="p-4 pl-5 sm:p-5 sm:pl-6">
                                <div class="mb-4 flex flex-wrap items-center justify-between gap-2"><span class="rounded-full bg-surface-muted px-2.5 py-1 text-xs font-black text-ink-muted">{{ $t('student.transfer_history.closed') }}</span><span class="text-xs font-semibold text-ink-muted">{{ $t('student.transfer_history.closed_at', { date: formatDateTime(item.cancelled_at!) }) }}</span></div>
                                <div class="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-stretch">
                                    <div class="rounded-xl bg-surface p-3"><p class="text-[11px] font-black uppercase tracking-wider text-ink-muted">{{ $t('student.transfer_history.source') }}</p><p class="mt-1 font-bold text-ink">{{ occurrenceTitle(item, 'source') }}</p><p class="mt-1 text-sm text-ink-muted">{{ formatDate(occurrenceDate(item, 'source')) }} · {{ occurrenceTime(item, 'source') }}</p></div>
                                    <div class="flex items-center justify-center text-ink-muted"><svg class="h-6 w-6 rotate-90 sm:rotate-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 12h14m-5-5 5 5-5 5" /></svg></div>
                                    <div class="rounded-xl bg-surface p-3"><p class="text-[11px] font-black uppercase tracking-wider text-ink-muted">{{ $t('student.transfer_history.target') }}</p><p class="mt-1 font-bold text-ink">{{ occurrenceTitle(item, 'target') }}</p><p class="mt-1 text-sm text-ink-muted">{{ formatDate(occurrenceDate(item, 'target')) }} · {{ occurrenceTime(item, 'target') }}</p></div>
                                </div>
                            </div>
                        </article>
                    </div>
                </section>
            </div>
        </div>
    </AppDialog>
    <ConfirmModal
        :is-open="pendingCancel !== null"
        :title="$t('student.transfer_history.cancel_confirm_title')"
        :message="pendingCancel ? $t('student.transfer_history.cancel_confirm_message', {
            source: [DateUtils.displayDateWithWeekday(pendingCancel.source_occurrence_date, preferences.locale), pendingCancel.source_session_name].filter(Boolean).join(' '),
            target: [DateUtils.displayDateWithWeekday(pendingCancel.target_occurrence_date, preferences.locale), pendingCancel.target_session_name].filter(Boolean).join(' ')
        }) : ''"
        :confirm-text="$t('student.transfer_history.cancel_transfer')"
        :cancel-text="$t('student.transfer_history.keep_transfer')"
        :is-dangerous="true"
        :is-loading="isCancelling"
        @confirm="confirmCancel"
        @close="pendingCancel = null"
    />
</template>
