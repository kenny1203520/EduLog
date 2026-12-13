<script setup lang="ts">
import AppDialog from '@/components/ui/AppDialog.vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFeedback } from '@/composables/useFeedback'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { KodingComparisonService, type KodingComparisonStudentDTO } from '@/services/koding/KodingComparisonService'
import { TeacherService } from '@/services/teacher/TeacherService'
import { useAuthStore } from '@/stores/useAuthStore'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { buildKodingCodeCheckUrl, getKodingCredentials } from '@/utils/koding'
import { buildComparisonGroups, toStudentCandidate, type KodingComparisonCandidate } from '@/utils/kodingComparison'

interface KodingTarget {
    enrollmentId?: string
    id?: string
    studentName?: string
    courseDisplayName?: string
    displayName?: string
    courseId?: string
    kodingAdmissionId?: string
}

const props = defineProps<{
    isOpen: boolean
    target: KodingTarget | null
    initialLessonId?: string | null
    initialLessonSequence?: string | number | null
}>()

const emit = defineEmits<{
    (e: 'close'): void
}>()

const { t, locale } = useI18n()
const { errorKey, reportError } = useFeedback()
const authStore = useAuthStore()
const preferences = usePreferencesStore()

const isLoadingCandidates = ref(false)
const isLoadingLessons = ref(false)
const loadCandidatesFailed = ref(false)
const searchQuery = ref('')
const students = ref<KodingComparisonStudentDTO[]>([])
const teachers = ref<KodingComparisonCandidate[]>([])
const lessonOptions = ref<Array<{ label: string; value: string }>>([])
const form = ref({
    lesson: '',
    candidateKey: '',
    credentialId: ''
})

const targetTitle = computed(() => props.target?.courseDisplayName || props.target?.displayName || '')

const activeLocale = computed(() => typeof locale.value === 'string' ? locale.value : preferences.locale)

const comparisonGroups = computed(() => buildComparisonGroups({
    students: students.value,
    teachers: teachers.value,
    courseId: props.target?.courseId,
    search: searchQuery.value,
    locale: activeLocale.value
}))

const visibleCandidateCount = computed(() => new Set(
    comparisonGroups.value.flatMap(group => group.candidates.map(candidate => candidate.key))
).size)

// Selection survives searches that hide the chosen candidate.
const candidatesByKey = computed(() => new Map(
    [...students.value.map(toStudentCandidate), ...teachers.value].map(candidate => [candidate.key, candidate])
))

const selectedCandidate = computed(() => candidatesByKey.value.get(form.value.candidateKey) || null)

const selectedCandidateCredentials = computed(() => selectedCandidate.value?.credentials || [])

const credentialOptions = computed(() => [
    { label: t('classroom.koding_select_account'), value: '' },
    ...selectedCandidateCredentials.value.map(credential => ({
        label: credential.username || t('classroom.koding_unnamed_account'),
        value: credential.id || credential.username || ''
    }))
])

watch(() => props.isOpen, async (isOpen) => {
    if (isOpen) {
        await initialize()
    }
})

async function initialize() {
    searchQuery.value = ''
    form.value = {
        lesson: props.initialLessonSequence ? String(props.initialLessonSequence) : '',
        candidateKey: '',
        credentialId: ''
    }
    lessonOptions.value = [{ label: t('classroom.koding_select_lesson'), value: '' }]

    await Promise.all([
        loadLessons(),
        loadCandidates()
    ])
}

async function loadLessons() {
    const courseId = props.target?.courseId
    if (!courseId) return

    isLoadingLessons.value = true
    try {
        const lessons = await CourseCatalogService.getLessonsByCourse(courseId)
        lessonOptions.value = [
            { label: t('classroom.koding_select_lesson'), value: '' },
            ...lessons
                .filter(lesson => lesson.sequence !== undefined && lesson.sequence !== null)
                .sort((left, right) => Number(left.sequence) - Number(right.sequence))
                .map(lesson => ({
                    label: `L${lesson.sequence} ${lesson.title}`,
                    value: String(lesson.sequence)
                }))
        ]

        if (props.initialLessonId) {
            const matchedLesson = lessons.find(lesson => lesson.id === props.initialLessonId)
            if (matchedLesson?.sequence !== undefined && matchedLesson.sequence !== null) {
                form.value.lesson = String(matchedLesson.sequence)
            }
        }
    } catch (error) {
        console.error(error)
        lessonOptions.value = [{ label: t('classroom.koding_select_lesson'), value: '' }]
    } finally {
        isLoadingLessons.value = false
    }
}

async function loadCandidates() {
    isLoadingCandidates.value = true
    loadCandidatesFailed.value = false
    students.value = []
    teachers.value = []
    try {
        // Show whichever list loaded; a failure in either is still reported.
        const [studentsResult, teachersResult] = await Promise.allSettled([
            KodingComparisonService.getStudentCandidates(),
            TeacherService.getAllTeachersWithCredentials()
        ])

        if (studentsResult.status === 'fulfilled') students.value = studentsResult.value
        if (teachersResult.status === 'fulfilled') {
            teachers.value = teachersResult.value.map(teacher => ({
                key: `teacher:${teacher.id}`,
                type: 'teacher' as const,
                label: teacher.name,
                userId: teacher.user_id,
                credentials: getKodingCredentials(teacher.teacher_credentials)
            }))
        }
        selectCurrentUserTeacher()

        const failure = [studentsResult, teachersResult].find(result => result.status === 'rejected')
        if (failure) {
            loadCandidatesFailed.value = true
            console.error(failure.reason)
            reportError(failure.reason, 'classroom.koding_load_candidates_failed')
        }
    } finally {
        isLoadingCandidates.value = false
    }
}

function selectCurrentUserTeacher() {
    const userId = authStore.user?.id
    if (!userId) return

    const teacherCandidate = teachers.value.find(candidate =>
        candidate.type === 'teacher' &&
        candidate.userId === userId &&
        candidate.credentials.length > 0
    )

    if (!teacherCandidate) return

    form.value.candidateKey = teacherCandidate.key
    handleCandidateChange(teacherCandidate.key)
}

function hasAccount(candidate: KodingComparisonCandidate): boolean {
    return candidate.credentials.length > 0
}

function radioId(groupKey: string, candidateKey: string): string {
    return `koding-comparison-${groupKey}-${candidateKey}`.replace(/[^\w-]/g, '-')
}

function handleCandidateChange(candidateKey?: string) {
    const key = candidateKey ?? form.value.candidateKey
    const candidate = candidatesByKey.value.get(key)
    const credentials = candidate?.credentials || []
    form.value.credentialId = credentials.length === 1
        ? (credentials[0].id || credentials[0].username || '')
        : ''
}

function getSelectedUsername(): string {
    const credential = selectedCandidateCredentials.value.find(item =>
        (item.id || item.username || '') === form.value.credentialId
    )

    return credential?.username?.trim() || ''
}

function close() {
    emit('close')
}

function launchKodingCheck() {
    const admissionId = props.target?.kodingAdmissionId?.trim() || ''
    const lesson = form.value.lesson.trim()
    const userName = getSelectedUsername()

    if (!admissionId) {
        errorKey('classroom.koding_missing_admission_id')
        return
    }

    if (!lesson) {
        errorKey('classroom.koding_missing_lesson')
        return
    }

    if (!selectedCandidate.value) {
        errorKey('classroom.koding_missing_comparison')
        return
    }

    if (selectedCandidateCredentials.value.length === 0) {
        errorKey('classroom.koding_no_account')
        return
    }

    if (!userName) {
        errorKey('classroom.koding_missing_account')
        return
    }

    const url = buildKodingCodeCheckUrl({ admissionId, userName, lesson })
    window.open(url, '_blank', 'noopener,noreferrer')
    close()
}
</script>

<template>
    <AppDialog :open="isOpen" :title="$t('classroom.koding_check_title')"
        :description="[target?.studentName, targetTitle].filter(Boolean).join(' · ') || undefined" size="lg" @close="close">
        <div class="space-y-5 py-1">
            <div class="rounded-2xl border p-4"
                :class="target?.kodingAdmissionId ? 'border-brand-100 bg-brand-soft text-brand-ink' : 'border-danger-ink/30 bg-danger-soft text-danger-ink'">
                <div class="text-xs font-black uppercase tracking-widest opacity-70">
                    {{ $t('student.internal_courses.koding_admission_id') }}
                </div>
                <div class="mt-1 break-all font-mono text-sm font-bold">
                    {{ target?.kodingAdmissionId || $t('classroom.koding_missing_admission_id') }}
                </div>
            </div>

            <div>
                <label class="mb-2 block text-sm font-bold text-ink-muted" for="edulog-kodingcodecheckmodal-38-2384">
                    {{ $t('classroom.koding_lesson') }}
                </label>
                <BaseDropdown v-model="form.lesson" :options="lessonOptions" theme="amber"
                    :disabled="isLoadingLessons"  id="edulog-kodingcodecheckmodal-38-2384"/>
            </div>

            <section aria-labelledby="koding-comparison-heading">
                <h3 id="koding-comparison-heading" class="mb-2 text-sm font-bold text-ink-muted">
                    {{ $t('classroom.koding_comparison') }}
                </h3>
                <label class="sr-only" for="koding-comparison-search">{{ $t('classroom.koding_search_comparison') }}</label>
                <input id="koding-comparison-search" v-model="searchQuery" type="search" autocomplete="off"
                    :placeholder="$t('classroom.koding_search_comparison')" aria-controls="koding-comparison-list"
                    class="min-h-11 w-full rounded-xl border border-line-strong px-3 py-2 text-sm font-semibold text-ink focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400" />

                <p v-if="selectedCandidate" class="mt-2 text-sm font-semibold text-ink-muted">
                    {{ $t('classroom.koding_selected_comparison', { name: selectedCandidate.label }) }}
                </p>
                <p class="sr-only" role="status" aria-live="polite">
                    {{ isLoadingCandidates ? '' : $t('classroom.koding_comparison_count', { count: visibleCandidateCount }) }}
                </p>

                <div id="koding-comparison-list" role="radiogroup" aria-labelledby="koding-comparison-heading"
                    class="mt-3 max-h-80 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface/60 p-2">
                    <fieldset v-for="group in comparisonGroups" :key="group.key" class="mb-2 last:mb-0">
                        <legend class="flex w-full items-center gap-2 px-2 pb-1 pt-2 text-xs font-black uppercase tracking-widest text-ink-muted">
                            <span>{{ group.kind === 'teachers' ? $t('classroom.koding_candidate_teacher')
                                : group.kind === 'unassigned' ? $t('classroom.koding_group_unassigned')
                                : group.label }}</span>
                            <span v-if="group.sameCourse"
                                class="rounded-full border border-warning-ink/30 bg-warning-soft px-2 py-0.5 text-[11px] font-bold normal-case tracking-normal text-warning-ink">
                                {{ $t('classroom.koding_same_course') }}
                            </span>
                        </legend>
                        <label v-for="candidate in group.candidates" :key="candidate.key"
                            :for="radioId(group.key, candidate.key)"
                            class="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-amber-400"
                            :class="hasAccount(candidate)
                                ? 'cursor-pointer text-ink hover:bg-warning-soft'
                                : 'cursor-not-allowed text-ink-muted'">
                            <input :id="radioId(group.key, candidate.key)" v-model="form.candidateKey" type="radio"
                                name="koding-comparison" :value="candidate.key" :disabled="!hasAccount(candidate)"
                                class="h-5 w-5 shrink-0 border-line-strong text-amber-500 focus:ring-amber-500"
                                @change="handleCandidateChange(candidate.key)" />
                            <span class="min-w-0 flex-1 break-words">{{ candidate.label }}</span>
                            <span v-if="!hasAccount(candidate)"
                                class="shrink-0 rounded-full border border-line-strong bg-surface-raised px-2 py-0.5 text-xs font-bold text-ink-muted">
                                {{ $t('classroom.koding_no_account_note') }}
                            </span>
                        </label>
                    </fieldset>
                    <p v-if="!isLoadingCandidates && comparisonGroups.length === 0"
                        class="px-3 py-4 text-sm font-semibold text-ink-muted">
                        {{ loadCandidatesFailed ? $t('classroom.koding_load_candidates_failed') : $t('classroom.koding_no_comparison_matches') }}
                    </p>
                </div>
            </section>

            <div v-if="isLoadingCandidates"
                class="rounded-2xl border border-warning-ink/30 bg-warning-soft px-4 py-3 text-sm font-semibold text-warning-ink">
                {{ $t('classroom.koding_loading_candidates') }}
            </div>

            <div v-if="loadCandidatesFailed" role="alert"
                class="rounded-2xl border border-danger-ink/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
                {{ $t('classroom.koding_load_candidates_failed') }}
            </div>

            <div v-if="selectedCandidate && selectedCandidateCredentials.length === 0"
                class="rounded-2xl border border-danger-ink/30 bg-danger-soft px-4 py-3 text-sm font-semibold text-danger-ink">
                {{ $t('classroom.koding_no_account') }}
            </div>

            <div v-if="selectedCandidateCredentials.length > 1"
                class="rounded-2xl border border-warning-ink/30 bg-warning-soft px-4 py-3 text-sm font-semibold text-warning-ink">
                {{ $t('classroom.koding_multiple_accounts_warning') }}
            </div>

            <div v-if="selectedCandidateCredentials.length > 0">
                <label class="mb-2 block text-sm font-bold text-ink-muted" for="edulog-kodingcodecheckmodal-82-5046">
                    {{ $t('classroom.koding_account') }}
                </label>
                <BaseDropdown v-model="form.credentialId" :options="credentialOptions" theme="amber"  id="edulog-kodingcodecheckmodal-82-5046"/>
            </div>
        </div>

        <template #footer>
            <div class="flex w-full flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button type="button" @click="close"
                    class="min-h-11 cursor-pointer rounded-2xl border border-line bg-surface-raised px-5 py-3 text-sm font-bold text-ink-muted transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                    {{ $t('common.cancel') }}
                </button>
                <button type="button" @click="launchKodingCheck"
                    class="min-h-11 cursor-pointer rounded-2xl bg-amber-700 px-6 py-3 text-sm font-black text-white shadow-lg shadow-amber-100 transition hover:bg-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-2">
                    {{ $t('classroom.koding_open_check') }}
                </button>
            </div>
        </template>
    </AppDialog>
</template>
