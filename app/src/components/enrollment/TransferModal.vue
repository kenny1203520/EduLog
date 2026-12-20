<script setup lang="ts">
import AppDialog from '@/components/ui/AppDialog.vue'
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFeedback } from '@/composables/useFeedback'
import { domainErrorCode, hasDomainErrorCode } from '@/services/errors/mapDomainError'
import { SessionService } from '@/services/session/SessionService'
import { ClassroomService } from '@/services/classroom/ClassroomService'
import SearchableSelect from '@/components/ui/SearchableSelect.vue'
import { useCapacityCheck } from '@/composables/useCapacityCheck'
import CapacityProgressBar from '@/components/ui/CapacityProgressBar.vue'
import BaseDatePicker from '@/components/ui/BaseDatePicker.vue'
import TimeZoneSelect from '@/components/ui/TimeZoneSelect.vue'
import { DateUtils } from '@/utils/dateUtils'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { formatClassSessionOption } from '@/utils/sessionSchedule'
import { SessionEligibilityPolicy } from '@/models/SessionEligibilityPolicy'
import TransferReportConflictModal from '@/components/enrollment/TransferReportConflictModal.vue'
import type { SingleLessonTransferConflict, SingleLessonTransferResult } from '@/services/enrollment/SingleLessonTransferConflictService'
import type { TransferReportFieldSelections } from '@/services/report/ReportFieldConflictService'
import type { ClassTransferResult } from '@/services/enrollment/EnrollmentTransferService'
import { EnrollmentQueryService } from '@/services/enrollment/EnrollmentQueryService'
import { EnrollmentCommandService } from '@/services/enrollment/EnrollmentCommandService'
import { ReportQueryService } from '@/services/report/ReportQueryService'

const NOTE_MAX_LENGTH = 200

const props = defineProps<{
    isOpen: boolean
    studentId: string
    fromEnrollmentId: string | null
}>()

const emit = defineEmits(['close', 'success'])

const { t } = useI18n()
const feedback = useFeedback()
const { errorKey, reportError } = feedback
const preferences = usePreferencesStore()

const isSubmitting = ref(false)
const isResolvingConflict = ref(false)
const transferConflict = ref<SingleLessonTransferConflict | null>(null)
const isLoadingReports = ref(false)
const isLoadingClassrooms = ref(false)
const isLoadingEnrollment = ref(false)
const selectedClassroomId = ref('')
const transferForm = ref({
    mode: 'class' as 'class' | 'single',
    single_source_mode: 'report' as 'report' | 'date',
    to_session_id: '',
    effective_date: DateUtils.todayString(preferences.timeZone),
    selected_report_id: '',
    original_date: DateUtils.todayString(preferences.timeZone),
    target_date: DateUtils.todayString(preferences.timeZone),
    note: ''
})

const classrooms = ref<any[]>([])
const sessions = ref<any[]>([])
const reportOptions = ref<any[]>([])
const currentEnrollment = ref<any | null>(null)
const transferDateForCapacity = computed(() => (
    transferForm.value.mode === 'single'
        ? transferForm.value.target_date
        : transferForm.value.effective_date
))

const eligibleSessions = computed(() => {
    if (!currentEnrollment.value?.courseId) return []
    return SessionEligibilityPolicy.filter(sessions.value, {
        courseId: currentEnrollment.value.courseId,
        classroomId: selectedClassroomId.value || null
    })
})

const classroomOptions = computed(() => {
    const eligibleIds = SessionEligibilityPolicy.classroomIds(
        sessions.value,
        currentEnrollment.value?.courseId || ''
    )
    return [
        { value: '', label: t('classroom.all_rooms') },
        ...classrooms.value
            .filter(classroom => classroom.id && eligibleIds.has(classroom.id))
            .map(classroom => ({ value: classroom.id, label: classroom.name }))
    ]
})

const sessionOptions = computed(() => eligibleSessions.value.map((session: any) => ({
    value: session.id,
    label: formatSessionOptionLabel(session)
})))

// Capacity Check (Assuming 1 lesson for simple capacity check on transfer effective date)
// Or we could pass a larger count if we want to check long-term capacity
const { maxEnrollment, capacity, isChecking, isFull } = useCapacityCheck(
    computed(() => transferForm.value.to_session_id),
    transferDateForCapacity,
    ref(1)
)

function formatTime(time: string | undefined | null): string {
    return time ? time.slice(0, 5) : ''
}

function formatTimeRange(start?: string | null, end?: string | null): string {
    const startText = formatTime(start)
    if (!startText) return ''

    const endText = formatTime(end)
    return endText ? `${startText}-${endText}` : startText
}

function formatWeekdayFromIndex(dayOfWeek: number | undefined | null): string {
    if (dayOfWeek === undefined || dayOfWeek === null) return ''

    const anchor = new Date(2023, 0, 1 + dayOfWeek)
    return anchor.toLocaleDateString(preferences.locale, { weekday: 'short' })
}

function formatWeekdayFromDate(dateValue: string | Date | undefined): string {
    if (!dateValue) return ''

    const date = typeof dateValue === 'string'
        ? DateUtils.parseLocalDate(dateValue)
        : dateValue

    return date?.toLocaleDateString(preferences.locale, { weekday: 'short' }) || ''
}

function formatSessionOptionLabel(session: any): string {
    return formatClassSessionOption(session, preferences.locale, t)
}

const currentEnrollmentDetails = computed(() => {
    const enrollment = currentEnrollment.value
    if (!enrollment) return null

    const scheduleParts = [
        formatWeekdayFromIndex(enrollment.classSessionDayOfWeek),
        formatTimeRange(enrollment.classSessionStartTime, enrollment.classSessionEndTime)
    ].filter(Boolean)

    return {
        className: [
            enrollment.classSessionName,
            scheduleParts.join(' ')
        ].filter(Boolean).join(' · '),
        courseName: enrollment.displayName,
        classroomName: enrollment.classroomName
    }
})

async function fetchCurrentEnrollment() {
    currentEnrollment.value = null

    if (!props.studentId || !props.fromEnrollmentId) return

    try {
        isLoadingEnrollment.value = true
        const enrollments = await EnrollmentQueryService.getByStudentId(props.studentId)
        currentEnrollment.value = enrollments.find((enrollment: any) => enrollment.id === props.fromEnrollmentId) || null
    } catch (e) {
        console.error(e)
    } finally {
        isLoadingEnrollment.value = false
    }
}

async function fetchSessions() {
    try {
        const { data } = await SessionService.getAllClassSessions()
        sessions.value = data
    } catch (e) {
        console.error(e)
    }
}

async function fetchClassrooms() {
    try {
        isLoadingClassrooms.value = true
        const { data } = await ClassroomService.getAllClassrooms()
        classrooms.value = data
    } catch (e) {
        console.error(e)
    } finally {
        isLoadingClassrooms.value = false
    }
}

function getOccurrenceData(report: any): any {
    return Array.isArray(report?.class_occurrence) ? report.class_occurrence[0] : report?.class_occurrence
}

async function fetchReports() {
    reportOptions.value = []

    if (!props.fromEnrollmentId) return

    try {
        isLoadingReports.value = true
        const reports = await ReportQueryService.getReportsWithDetails(props.fromEnrollmentId)
        reportOptions.value = reports
            .map((report: any) => {
                const occurrence = getOccurrenceData(report)
                if (!report.id || !occurrence?.occurrence_date) return null

                const sessionName = occurrence.class_session?.name || ''
                const lessonTitle = report.lesson?.title || ''
                const date = DateUtils.displayDate(occurrence.occurrence_date, preferences.locale, preferences.timeZone)
                const weekday = formatWeekdayFromDate(occurrence.occurrence_date)
                const time = formatTimeRange(
                    occurrence.actual_start_time ||
                    occurrence.original_start_time ||
                    occurrence.class_session?.start_time,
                    occurrence.actual_end_time ||
                    occurrence.original_end_time ||
                    occurrence.class_session?.end_time
                )
                const dateParts = [
                    date,
                    weekday ? `(${weekday})` : '',
                    time
                ].filter(Boolean).join(' ')
                const contextParts = [
                    sessionName,
                    lessonTitle
                ].filter(Boolean)

                return {
                    value: report.id,
                    label: contextParts.length > 0
                        ? `${dateParts} · ${contextParts.join(' · ')}`
                        : dateParts
                }
            })
            .filter(Boolean)

        if (reportOptions.value.length === 0 && transferForm.value.mode === 'single') {
            transferForm.value.single_source_mode = 'date'
        }
    } catch (e) {
        console.error(e)
        reportError(e, 'student.transfer_modal.load_reports_failed')
    } finally {
        isLoadingReports.value = false
    }
}

const classSummary = ref<ClassTransferResult | null>(null)

function closeModal() {
    classSummary.value = null
    emit('close')
}

watch(() => props.isOpen, (val) => {
    if (val) {
        selectedClassroomId.value = ''
        transferConflict.value = null
        classSummary.value = null
        void fetchClassrooms()
        void fetchSessions()
        void fetchReports()
        transferForm.value = {
            mode: 'class',
            single_source_mode: 'report',
            to_session_id: '',
            effective_date: DateUtils.todayString(preferences.timeZone),
            selected_report_id: '',
            original_date: DateUtils.todayString(preferences.timeZone),
            target_date: DateUtils.todayString(preferences.timeZone),
            note: ''
        }
        void fetchCurrentEnrollment()
    }
})

watch(selectedClassroomId, () => {
    if (
        transferForm.value.to_session_id &&
        !sessionOptions.value.some(option => option.value === transferForm.value.to_session_id)
    ) {
        transferForm.value.to_session_id = ''
    }
})

watch(() => transferForm.value.to_session_id, sessionId => {
    if (!sessionId) return
    const selectedSession = sessions.value.find(session => session.id === sessionId)
    selectedClassroomId.value = selectedSession?.classroom_id || ''
})

watch(() => transferForm.value.mode, (mode) => {
    if (mode === 'single' && reportOptions.value.length === 0) {
        transferForm.value.single_source_mode = 'date'
    }
})

async function submitTransfer() {
    if (!props.fromEnrollmentId || !transferForm.value.to_session_id) {
        errorKey('student.management.required_fields')
        return
    }

    if (transferForm.value.mode === 'class' && !transferForm.value.effective_date) {
        errorKey('student.management.required_fields')
        return
    }

    if (
        transferForm.value.mode === 'single' &&
        (
            !transferForm.value.target_date ||
            (
                transferForm.value.single_source_mode === 'report' &&
                !transferForm.value.selected_report_id
            ) ||
            (
                transferForm.value.single_source_mode === 'date' &&
                !transferForm.value.original_date
            )
        )
    ) {
        errorKey('student.management.required_fields')
        return
    }

    if (isFull.value) {
        errorKey('student.errors.session_full')
        return
    }

    try {
        isSubmitting.value = true

        let singleResult: SingleLessonTransferResult | null = null
        if (transferForm.value.mode === 'single') {
            if (transferForm.value.single_source_mode === 'date') {
                singleResult = await EnrollmentCommandService.transferSingleLessonFromDate(
                    props.fromEnrollmentId,
                    transferForm.value.original_date,
                    transferForm.value.to_session_id,
                    transferForm.value.target_date,
                    { createIfMissing: true }
                )
            } else {
                singleResult = await EnrollmentCommandService.transferSingleLessonReport(
                    transferForm.value.selected_report_id,
                    transferForm.value.to_session_id,
                    transferForm.value.target_date
                )
            }
        } else {
            const classResult = await EnrollmentCommandService.transferClass(
                props.fromEnrollmentId,
                transferForm.value.to_session_id,
                transferForm.value.effective_date,
                transferForm.value.note
            )
            // Keep the dialog open on the summary so the moves can be reviewed.
            feedback.success('common.success')
            emit('success')
            classSummary.value = classResult
            return
        }

        if (singleResult?.status === 'conflict') {
            transferConflict.value = singleResult.conflict
            return
        }

        feedback.success('common.success')
        emit('success')
        emit('close')
    } catch (e: any) {
        console.error(e)
        const message = domainErrorCode(e) || ''

        // Codes with friendlier, context-specific wording than the generic
        // errors.domain.* mapper keep it; everything else -- including codes
        // that used to fall through to a raw/English message -- now routes
        // through reportError so nothing untranslated reaches the user.
        // (ORIGINAL_REPORT_NOT_FOUND was a dead branch: nothing ever threw it.)
        if (message.includes('TARGET_DATE_NOT_CLASS_DAY')) {
            errorKey('student.transfer_modal.target_date_not_class_day')
        } else if (message.includes('TARGET_REPORT_ALREADY_EXISTS')) {
            errorKey('student.transfer_modal.target_report_exists')
        } else if (message.includes('TARGET_SESSION_SAME_AS_CURRENT')) {
            errorKey('student.transfer_modal.same_session_error')
        } else if (message.includes('TARGET_SESSION_COURSE_MISMATCH')) {
            errorKey('student.errors.session_course_mismatch')
        } else if (message.includes('ORIGINAL_REPORT_AMBIGUOUS')) {
            errorKey('student.transfer_modal.original_report_ambiguous')
        } else if (message.includes('ORIGINAL_DATE_NOT_CLASS_DAY')) {
            errorKey('student.transfer_modal.original_date_not_class_day')
        } else {
            reportError(e)
        }
    } finally {
        isSubmitting.value = false
    }
}

async function resolveTransferConflict(selections: TransferReportFieldSelections) {
    const conflict = transferConflict.value
    if (!conflict) return

    try {
        isResolvingConflict.value = true
        const result = await EnrollmentCommandService.resolveSingleLessonTransferConflict(
            conflict,
            selections
        )
        if (result.status === 'completed') {
            transferConflict.value = null
            feedback.success('common.success')
            emit('success')
            emit('close')
        }
    } catch (e: any) {
        console.error(e)
        if (hasDomainErrorCode(e, 'TRANSFER_CONFLICT_STALE')) {
            errorKey('student.transfer_conflict.stale')
        } else {
            reportError(e)
        }
    } finally {
        isResolvingConflict.value = false
    }
}

</script>

<template>
    <AppDialog :open="isOpen" :title="$t('student.transfer_modal.title')" :description="$t('student.transfer_modal.subtitle')"
        size="lg" :dismissible="!isSubmitting" @close="closeModal">
        <template #icon>
            <div class="shrink-0 rounded-2xl bg-warning-soft p-3 text-warning-ink">
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2"
                stroke="currentColor" class="w-6 h-6">
                <path stroke-linecap="round" stroke-linejoin="round"
                d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
                </svg>
            </div>
        </template>

        <!-- Result: what the class transfer did to the reports -->
        <div v-if="classSummary" class="space-y-4 py-1" role="status">
            <h3 class="text-lg font-black text-ink">{{ $t('student.transfer_modal.summary_title') }}</h3>
            <p class="text-sm font-medium text-ink-muted leading-relaxed">
                {{ $t('student.transfer_modal.summary_effective', { date: DateUtils.displayDateWithWeekday(classSummary.effectiveDate, preferences.locale) }) }}
            </p>
            <dl class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div class="rounded-2xl border border-line bg-surface px-3 py-3">
                    <dt class="text-xs font-bold text-ink-muted">{{ $t('student.transfer_modal.summary_moved') }}</dt>
                    <dd class="text-xl font-black text-ink tabular-nums">{{ classSummary.movedReports }}</dd>
                </div>
                <div class="rounded-2xl border border-line bg-surface px-3 py-3">
                    <dt class="text-xs font-bold text-ink-muted">{{ $t('student.transfer_modal.summary_created') }}</dt>
                    <dd class="text-xl font-black text-ink tabular-nums">{{ classSummary.createdReports }}</dd>
                </div>
                <div class="rounded-2xl border border-line bg-surface px-3 py-3">
                    <dt class="text-xs font-bold text-ink-muted">{{ $t('student.transfer_modal.summary_retained') }}</dt>
                    <dd class="text-xl font-black text-ink tabular-nums">{{ classSummary.retainedReports.length }}</dd>
                </div>
                <div class="rounded-2xl border border-line bg-surface px-3 py-3">
                    <dt class="text-xs font-bold text-ink-muted">{{ $t('student.transfer_modal.summary_removed') }}</dt>
                    <dd class="text-xl font-black text-ink tabular-nums">{{ classSummary.removedPlaceholders }}</dd>
                </div>
            </dl>
            <p v-if="classSummary.missingCount > 0"
                class="flex items-start gap-2 text-sm font-bold text-danger-ink bg-danger-soft border border-danger-ink/30 rounded-xl px-4 py-3">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-5 h-5 shrink-0" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
                </svg>
                <span>{{ $t('student.transfer_modal.summary_missing', { count: classSummary.missingCount }) }}</span>
            </p>
            <template v-if="classSummary.retainedReports.length">
                <p class="text-sm font-medium text-ink-muted leading-relaxed">{{ $t('student.transfer_modal.retained_body', { count: classSummary.retainedReports.length }) }}</p>
            </template>
            <ul v-if="classSummary.retainedReports.length" class="space-y-2">
                <li v-for="report in classSummary.retainedReports" :key="report.reportId"
                    class="flex items-center justify-between gap-3 rounded-2xl border border-warning-ink/30 bg-warning-soft/60 px-4 py-3">
                    <span class="font-bold text-ink">{{ DateUtils.displayDateWithWeekday(report.occurrenceDate, preferences.locale) }}</span>
                    <router-link v-if="fromEnrollmentId" :to="{ name: 'lesson-reports', params: { enrollmentId: fromEnrollmentId } }"
                        class="min-h-[44px] inline-flex items-center rounded-xl px-3 text-xs font-black text-warning-ink transition-colors hover:bg-warning-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink"
                        @click="closeModal">
                        {{ $t('student.transfer_modal.retained_open') }}
                    </router-link>
                </li>
            </ul>
        </div>

        <div v-else class="space-y-6 py-1 sm:space-y-8">
            <div class="space-y-5 sm:space-y-6">
                <TimeZoneSelect :label="$t('common.time_zone')" dense />

                <div class="grid grid-cols-2 gap-2 rounded-2xl bg-surface-muted p-1">
                    <button type="button" @click="transferForm.mode = 'class'"
                        :class="[
                            'rounded-xl px-4 py-3 text-sm font-black uppercase tracking-widest transition-all',
                            transferForm.mode === 'class'
                                ? 'bg-surface-raised text-warning-ink shadow-sm'
                                : 'text-ink-muted hover:text-ink-muted'
                        ]">
                        {{ $t('student.transfer_modal.mode_class') }}
                    </button>
                    <button type="button" @click="transferForm.mode = 'single'"
                        :class="[
                            'rounded-xl px-4 py-3 text-sm font-black uppercase tracking-widest transition-all',
                            transferForm.mode === 'single'
                                ? 'bg-surface-raised text-warning-ink shadow-sm'
                                : 'text-ink-muted hover:text-ink-muted'
                        ]">
                        {{ $t('student.transfer_modal.mode_single') }}
                    </button>
                </div>

                <div v-if="transferForm.mode === 'class'" class="bg-surface rounded-2xl p-4 sm:p-5 border border-line">
                    <p class="text-xs font-black text-ink-muted uppercase tracking-widest mb-2">
                        {{ $t('student.transfer_modal.current_class') }}
                    </p>
                    <p v-if="isLoadingEnrollment" class="text-sm font-black text-ink leading-relaxed">
                        {{ $t('common.loading') }}
                    </p>
                    <div v-else-if="currentEnrollmentDetails" class="space-y-3">
                        <div class="grid grid-cols-[4rem_1fr] gap-3">
                            <span class="text-xs font-black text-ink-muted uppercase tracking-widest pt-0.5">
                                {{ $t('student.transfer_modal.class_label') }}
                            </span>
                            <span class="min-w-0 text-sm font-black text-ink leading-relaxed break-words">
                                {{ currentEnrollmentDetails.className || '-' }}
                            </span>
                        </div>
                        <div class="grid grid-cols-[4rem_1fr] gap-3">
                            <span class="text-xs font-black text-ink-muted uppercase tracking-widest pt-0.5">
                                {{ $t('student.transfer_modal.course_label') }}
                            </span>
                            <span class="min-w-0 text-sm font-bold text-ink-muted leading-relaxed break-words">
                                {{ currentEnrollmentDetails.courseName || '-' }}
                            </span>
                        </div>
                        <div class="grid grid-cols-[4rem_1fr] gap-3">
                            <span class="text-xs font-black text-ink-muted uppercase tracking-widest pt-0.5">
                                {{ $t('student.transfer_modal.classroom_label') }}
                            </span>
                            <span class="min-w-0 text-sm font-bold text-ink-muted leading-relaxed break-words">
                                {{ currentEnrollmentDetails.classroomName || '-' }}
                            </span>
                        </div>
                    </div>
                    <p v-else class="text-sm font-black text-ink leading-relaxed">
                        {{ $t('student.transfer_modal.current_class_unavailable') }}
                    </p>
                </div>

                <div v-if="transferForm.mode === 'single'" class="space-y-4">
                    <div class="grid grid-cols-2 gap-2 rounded-2xl bg-surface-muted p-1">
                        <button type="button" @click="transferForm.single_source_mode = 'report'"
                            :class="[
                                'rounded-xl px-4 py-3 text-sm font-black uppercase tracking-widest transition-all',
                                transferForm.single_source_mode === 'report'
                                    ? 'bg-surface-raised text-warning-ink shadow-sm'
                                    : 'text-ink-muted hover:text-ink-muted'
                            ]">
                            {{ $t('student.transfer_modal.source_report') }}
                        </button>
                        <button type="button" @click="transferForm.single_source_mode = 'date'"
                            :class="[
                                'rounded-xl px-4 py-3 text-sm font-black uppercase tracking-widest transition-all',
                                transferForm.single_source_mode === 'date'
                                    ? 'bg-surface-raised text-warning-ink shadow-sm'
                                    : 'text-ink-muted hover:text-ink-muted'
                            ]">
                            {{ $t('student.transfer_modal.source_date') }}
                        </button>
                    </div>

                    <div v-if="transferForm.single_source_mode === 'report'" class="space-y-2">
                        <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-transfermodal-168-12251">{{
                            $t('student.transfer_modal.original_report') }}</label>
                        <SearchableSelect v-model="transferForm.selected_report_id" :options="reportOptions"
                            :placeholder="isLoadingReports ? $t('common.loading') : $t('student.transfer_modal.original_report_placeholder')"  id="edulog-transfermodal-168-12251"/>
                    </div>

                    <div v-else class="space-y-2">
                        <label for="transfer-original-date" class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block">{{
                            $t('student.transfer_modal.original_date') }}</label>
                        <BaseDatePicker v-model="transferForm.original_date"
                            id="transfer-original-date" theme="amber" :placeholder="$t('student.transfer_modal.original_date')" />
                    </div>

                    <p v-if="!isLoadingReports && reportOptions.length === 0 && transferForm.single_source_mode === 'report'"
                        class="text-sm font-bold text-warning-ink bg-warning-soft border border-warning-ink/30 rounded-xl px-4 py-3">
                        {{ $t('student.transfer_modal.no_reports') }}
                    </p>
                    <p v-if="transferForm.single_source_mode === 'date'"
                        class="text-sm font-bold text-warning-ink bg-warning-soft border border-warning-ink/30 rounded-xl px-4 py-3">
                        {{ $t('student.transfer_modal.source_date_hint') }}
                    </p>
                </div>

                <div class="space-y-4">
                    <div class="space-y-2">
                        <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-transfermodal-193-14041">{{
                            $t('student.transfer_modal.classroom_filter') }}</label>
                        <SearchableSelect v-model="selectedClassroomId" :options="classroomOptions"
                            :placeholder="isLoadingClassrooms ? $t('common.loading') : $t('classroom.all_rooms')"
                            :disabled="!currentEnrollment"  id="edulog-transfermodal-193-14041"/>
                    </div>

                    <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-transfermodal-200-14573">{{
                        $t('student.transfer_modal.to_classroom') }}</label>
                    <SearchableSelect v-model="transferForm.to_session_id" :options="sessionOptions"
                        :placeholder="$t('common.select_placeholder')" :disabled="!currentEnrollment"  id="edulog-transfermodal-200-14573"/>

                    <!-- Modular Capacity Progress Bar -->
                    <div v-if="transferForm.to_session_id" class="mt-4 p-4 bg-surface rounded-2xl border border-line duration-500">
                        <CapacityProgressBar 
                            :current="maxEnrollment" 
                            :capacity="capacity" 
                            :is-loading="isChecking"
                        />
                    </div>
                </div>

                <div class="space-y-2">
                    <label for="transfer-target-date" class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block">{{
                        transferForm.mode === 'single'
                            ? $t('student.transfer_modal.target_date')
                            : $t('student.transfer_modal.effective_date') }}</label>
                    <BaseDatePicker v-if="transferForm.mode === 'single'" v-model="transferForm.target_date"
                        id="transfer-target-date" theme="amber" :placeholder="$t('student.transfer_modal.target_date')" />
                    <BaseDatePicker v-else v-model="transferForm.effective_date"
                        id="transfer-target-date" theme="amber" :placeholder="$t('student.transfer_modal.effective_date')" />
                </div>

                <div v-if="transferForm.mode === 'class'" class="space-y-2">
                    <label for="transfer-note" class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1">
                        {{ $t('student.transfer_modal.note_label') }}
                    </label>
                    <textarea id="transfer-note" v-model="transferForm.note" rows="2" :maxlength="NOTE_MAX_LENGTH"
                        :placeholder="$t('student.transfer_modal.note_placeholder')"
                        aria-describedby="transfer-note-count"
                        class="w-full rounded-2xl border border-line-strong bg-surface-raised px-4 py-3 text-base text-ink placeholder:text-ink-muted focus:border-warning-ink focus:outline-none focus:ring-2 focus:ring-warning-ink/30"></textarea>
                    <p id="transfer-note-count" class="text-right text-xs font-bold text-ink-muted tabular-nums">
                        {{ transferForm.note.length }} / {{ NOTE_MAX_LENGTH }}
                    </p>
                </div>
            </div>

            <div class="bg-warning-soft rounded-2xl p-4 border border-warning-ink/30">
                <p class="text-sm font-bold text-warning-ink leading-relaxed uppercase tracking-wider">
                    {{ transferForm.mode === 'single'
                        ? $t('student.transfer_modal.single_note')
                        : $t('student.transfer_modal.note') }}
                </p>
            </div>
        </div>

        <template #footer>
            <button v-if="classSummary" type="button" @click="closeModal"
                class="min-h-11 flex-1 cursor-pointer rounded-2xl bg-warning-fill px-4 py-4 text-sm font-black uppercase tracking-widest text-white transition-colors hover:bg-warning-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink focus-visible:ring-offset-2 sm:px-8 sm:text-base">
                {{ $t('student.transfer_modal.retained_done') }}
            </button>
            <template v-else>
                <button type="button" :disabled="isSubmitting" @click="closeModal"
                    class="min-h-11 flex-1 cursor-pointer rounded-2xl px-4 py-4 text-sm font-black uppercase tracking-widest text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink disabled:cursor-not-allowed disabled:opacity-50 sm:px-8 sm:text-base">
                    {{ $t('common.cancel') }}
                </button>
                <button type="button" :disabled="isSubmitting" :aria-busy="isSubmitting || undefined" @click="submitTransfer()"
                    class="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-3 rounded-2xl bg-warning-fill px-4 py-4 text-sm font-black uppercase tracking-widest text-white shadow-xl transition-all hover:bg-warning-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning-ink focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-8 sm:text-base">
                    <svg v-if="isSubmitting" class="h-5 w-5 animate-spin text-white" viewBox="0 0 24 24" aria-hidden="true">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    {{ $t('common.confirm') }}
                </button>
            </template>
        </template>
    </AppDialog>

    <!-- A second modal opened above the transfer dialog in the top layer. -->
    <TransferReportConflictModal v-if="transferConflict" :conflict="transferConflict"
        :is-resolving="isResolvingConflict"
        @cancel="transferConflict = null"
        @resolve="resolveTransferConflict" />
</template>

<style scoped>
.custom-scrollbar {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--color-warning-ink) 45%, transparent) transparent;
}

.custom-scrollbar::-webkit-scrollbar {
    width: 8px;
}

.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--color-warning-ink) 35%, transparent);
    border-radius: 999px;
    border: 2px solid transparent;
    background-clip: padding-box;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background-color: color-mix(in srgb, var(--color-warning-ink) 55%, transparent);
}
</style>
