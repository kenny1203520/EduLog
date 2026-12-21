<script setup lang="ts">
import AppDialog from '@/components/ui/AppDialog.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFeedback } from '@/composables/useFeedback'
import { SessionService } from '@/services/session/SessionService'
import { ClassroomService } from '@/services/classroom/ClassroomService'
import SearchableSelect from '@/components/ui/SearchableSelect.vue'
import TimeZoneSelect from '@/components/ui/TimeZoneSelect.vue'
import { DateUtils } from '@/utils/dateUtils'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { formatClassSessionOption } from '@/utils/sessionSchedule'
import { SessionEligibilityPolicy } from '@/models/SessionEligibilityPolicy'
import { EnrollmentQueryService } from '@/services/enrollment/EnrollmentQueryService'
import { EnrollmentCommandService } from '@/services/enrollment/EnrollmentCommandService'
import { ReportQueryService } from '@/services/report/ReportQueryService'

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
const isLoadingClassrooms = ref(false)
const isLoadingEnrollment = ref(false)
const selectedClassroomId = ref('')
const activateTrialForm = ref({
    class_session_id: '',
    effective_date: DateUtils.todayString(preferences.timeZone),
    regular_reports: 1
})

const classrooms = ref<any[]>([])
const sessions = ref<any[]>([])
const currentEnrollment = ref<any | null>(null)
const attendedTrialCount = ref(0)

const courseLessonCount = computed(() => Math.max(1, currentEnrollment.value?.lessonCount || 1))
// Trial lessons the student attended count toward the course, so the regular
// lessons default to the rest of it.
const defaultReportCount = computed(() => Math.max(1, courseLessonCount.value - attendedTrialCount.value))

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

const sessionOptions = computed(() => eligibleSessions.value.map(session => ({
    value: session.id,
    label: formatSessionOptionLabel(session)
})))

function formatSessionOptionLabel(session: any): string {
    return formatClassSessionOption(session, preferences.locale, t)
}

async function fetchCurrentEnrollment() {
    currentEnrollment.value = null
    attendedTrialCount.value = 0
    if (!props.studentId || !props.fromEnrollmentId) return

    try {
        isLoadingEnrollment.value = true
        const [enrollments, reports] = await Promise.all([
            EnrollmentQueryService.getByStudentId(props.studentId),
            // Without the reports the default falls back to the full course length.
            ReportQueryService.getAllReportsByEnrollment(props.fromEnrollmentId).catch((e) => { console.error(e); return [] })
        ])
        currentEnrollment.value = enrollments.find((enrollment: any) => enrollment.id === props.fromEnrollmentId) || null
        attendedTrialCount.value = reports.filter(report => report.attendanceStatus === 'present').length
        activateTrialForm.value.regular_reports = defaultReportCount.value
    } catch (e) {
        console.error(e)
    } finally {
        isLoadingEnrollment.value = false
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

async function fetchSessions() {
    try {
        const { data } = await SessionService.getAllClassSessions()
        sessions.value = data
    } catch (e) {
        console.error(e)
    }
}

watch(() => props.isOpen, async (val) => {
    if (val) {
        selectedClassroomId.value = ''
        activateTrialForm.value = {
            class_session_id: '',
            effective_date: DateUtils.todayString(preferences.timeZone),
            regular_reports: 1
        }
        await Promise.all([fetchClassrooms(), fetchSessions(), fetchCurrentEnrollment()])
        const originalClassroomId = currentEnrollment.value?.classroomId || ''
        const originalSessionId = currentEnrollment.value?.classSessionId || ''
        selectedClassroomId.value = originalClassroomId
        if (originalSessionId && eligibleSessions.value.some(session => session.id === originalSessionId)) {
            activateTrialForm.value.class_session_id = originalSessionId
        }
    }
})

watch(selectedClassroomId, () => {
    if (
        activateTrialForm.value.class_session_id &&
        !sessionOptions.value.some(option => option.value === activateTrialForm.value.class_session_id)
    ) {
        activateTrialForm.value.class_session_id = ''
    }
})

watch(() => activateTrialForm.value.class_session_id, sessionId => {
    if (!sessionId) return
    const selectedSession = sessions.value.find(session => session.id === sessionId)
    selectedClassroomId.value = selectedSession?.classroom_id || ''
})


async function submitActivateTrial() {
    if (!props.fromEnrollmentId || !activateTrialForm.value.class_session_id || !activateTrialForm.value.effective_date) {
        errorKey('student.management.required_fields')
        return
    }

    try {
        isSubmitting.value = true
        await EnrollmentCommandService.update(props.fromEnrollmentId, {
            status: 'regular',
            class_session_id: activateTrialForm.value.class_session_id || undefined,
            start_date: activateTrialForm.value.effective_date,
            time_zone: preferences.timeZone
        }, {
            targetRegularReports: Math.min(200, Math.max(1, Math.floor(Number(activateTrialForm.value.regular_reports) || 1)))
        })

        feedback.success('common.success')
        emit('success')
        emit('close')
    } catch (e: any) {
        console.error(e)
        if (e.message?.includes('TARGET_SESSION_COURSE_MISMATCH')) errorKey('student.errors.session_course_mismatch')
        else reportError(e, 'student.errors.activate_trial_failed')
    } finally {
        isSubmitting.value = false
    }
}

</script>

<template>
    <AppDialog :open="isOpen" :title="$t('student.activate_trial_modal.title')" :description="$t('student.activate_trial_modal.subtitle')"
        size="lg" :dismissible="!isSubmitting" @close="emit('close')">
        <template #icon>
            <div class="shrink-0 rounded-2xl bg-info-soft p-3 text-info-ink">
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2"
                stroke="currentColor" class="w-6 h-6">
                <path stroke-linecap="round" stroke-linejoin="round"
                d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                </svg>
            </div>
        </template>

        <div class="space-y-6 py-1 sm:space-y-8">
            <div class="space-y-5 sm:space-y-6">
                <TimeZoneSelect :label="$t('common.time_zone')" dense />

                <div class="space-y-2">
                    <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1" for="edulog-activatetrialmodal-39-2516">{{
                        $t('student.activate_trial_modal.classroom_filter') }}</label>
                    <SearchableSelect v-model="selectedClassroomId" :options="classroomOptions"
                        :placeholder="isLoadingClassrooms ? $t('common.loading') : $t('classroom.all_rooms')"
                        :disabled="!currentEnrollment"  id="edulog-activatetrialmodal-39-2516"/>
                </div>

                <div class="space-y-2">
                    <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1" for="edulog-activatetrialmodal-47-3067">{{
                        $t('student.activate_trial_modal.to_classroom') }}</label>
                    <SearchableSelect v-model="activateTrialForm.class_session_id" :options="sessionOptions"
                        :placeholder="$t('common.select_placeholder')" :disabled="!currentEnrollment"  id="edulog-activatetrialmodal-47-3067"/>
                </div>

                <div class="space-y-2">
                    <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1" for="edulog-activatetrialmodal-54-3560">{{
                        $t('student.activate_trial_modal.effective_date') }}</label>
                    <input type="date" v-model="activateTrialForm.effective_date"
                        class="w-full bg-surface border-line-strong rounded-2xl px-5 py-3 focus:ring-4 focus:ring-info-ink/10 focus:border-info-ink transition-all font-bold text-ink-muted shadow-sm" id="edulog-activatetrialmodal-54-3560">
                </div>

                <div class="space-y-2">
                    <label class="block text-sm font-black text-ink-muted uppercase tracking-widest ml-1" for="edulog-activatetrialmodal-61-4132">{{
                        $t('student.activate_trial_modal.regular_reports') }}</label>
                    <input type="number" min="1" max="200" step="1" inputmode="numeric" v-model.number="activateTrialForm.regular_reports"
                        :disabled="isLoadingEnrollment" aria-describedby="edulog-activatetrialmodal-61-4132-hint"
                        class="w-full bg-surface border-line-strong rounded-2xl px-5 py-3 focus:ring-4 focus:ring-info-ink/10 focus:border-info-ink transition-all font-bold text-ink-muted shadow-sm disabled:opacity-60" id="edulog-activatetrialmodal-61-4132">
                    <p id="edulog-activatetrialmodal-61-4132-hint" class="text-xs font-bold text-ink-muted ml-1 leading-relaxed">
                        {{ $t('student.activate_trial_modal.regular_reports_hint', { total: courseLessonCount, attended: attendedTrialCount, count: defaultReportCount }) }}
                    </p>
                </div>
            </div>

            <div class="bg-info-soft rounded-2xl p-4 border border-info-ink/30">
                <p class="text-[10px] font-bold text-info-ink leading-relaxed uppercase tracking-wider">
                    {{ $t('student.activate_trial_modal.note') }}
                </p>
            </div>
        </div>

        <template #footer>
            <button type="button" :disabled="isSubmitting" @click="emit('close')"
                class="min-h-11 flex-1 cursor-pointer rounded-2xl px-4 py-4 text-sm font-black uppercase tracking-widest text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-ink disabled:cursor-not-allowed disabled:opacity-50 sm:px-8 sm:text-base">
                {{ $t('common.cancel') }}
            </button>
            <button type="button" :disabled="isSubmitting" :aria-busy="isSubmitting || undefined" @click="submitActivateTrial()"
                class="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-3 rounded-2xl bg-info-fill px-4 py-4 text-sm font-black uppercase tracking-widest text-white shadow-xl transition-all hover:bg-info-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-ink focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 sm:px-8 sm:text-base">
                <svg v-if="isSubmitting" class="h-5 w-5 animate-spin text-white" viewBox="0 0 24 24" aria-hidden="true">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                {{ $t('common.confirm') }}
            </button>
        </template>
    </AppDialog>
</template>

<style scoped>
.custom-scrollbar {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--color-info-ink) 45%, transparent) transparent;
}

.custom-scrollbar::-webkit-scrollbar {
    width: 8px;
}

.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
    background-color: color-mix(in srgb, var(--color-info-ink) 35%, transparent);
    border-radius: 999px;
    border: 2px solid transparent;
    background-clip: padding-box;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background-color: color-mix(in srgb, var(--color-info-ink) 55%, transparent);
}
</style>
