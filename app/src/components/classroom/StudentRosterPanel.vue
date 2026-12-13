<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { QuickAttendanceStatus } from './QuickAttendancePanel.vue'
import CourseProgressGapHint, { type ProgressGapHintLesson } from './CourseProgressGapHint.vue'

export type RosterProgressTone = 'completed' | 'incomplete' | 'empty'

export interface StudentRosterItem {
    id: string
    studentId: string
    reportHref: string
    profileHref: string | null
    name: string
    initials: string
    currentCourse: string
    enrollmentStatus: string
    enrollmentTone: 'regular' | 'trial' | 'inactive'
    isGuest: boolean
    /** Set when this student was moved into this lesson by a single-lesson transfer. */
    transferInLabel?: string | null
    /** Set on the date a class transfer into this class takes effect. */
    classTransferInLabel?: string | null
    attendanceStatus: QuickAttendanceStatus
    attendanceLabel: string
    absenceReason?: string | null
    absenceReasonLabel?: string | null
    isSavingAttendance: boolean
    todayTitle: string
    todayProgress: string
    todayCompletion: string
    todayTone: RosterProgressTone
    highestTitle: string
    highestStatus: string
    highestTone: RosterProgressTone
    latestTitle: string
    latestStatus: string
    latestTone: RosterProgressTone
    isEditing: boolean
    reportAvailable?: boolean
    progressGaps?: ProgressGapHintLesson[]
}

const props = withDefaults(defineProps<{
    items: StudentRosterItem[]
    resultCount: number
    hasOccurrence?: boolean
    attendanceDisabled?: boolean
    highlightedEnrollmentId?: string | null
    emptyMessage: string
    showClearFilters?: boolean
}>(), {
    hasOccurrence: false,
    attendanceDisabled: false,
    highlightedEnrollmentId: null,
    showClearFilters: false
})

const emit = defineEmits<{
    'set-attendance': [studentId: string, status: QuickAttendanceStatus]
    'quick-edit': [studentId: string]
    'koding-check': [studentId: string]
    'clear-filters': []
}>()

const { t } = useI18n()
const hasItems = computed(() => props.items.length > 0)

function progressToneClasses(tone: RosterProgressTone): string {
    if (tone === 'completed') return 'border-brand-100 bg-brand-soft text-brand-ink'
    if (tone === 'incomplete') return 'border-danger-ink/30 bg-danger-soft text-danger-ink'
    return 'border-line bg-surface text-ink-muted'
}

function enrollmentToneClasses(tone: StudentRosterItem['enrollmentTone']): string {
    if (tone === 'regular') return 'border-brand-100 bg-brand-soft text-brand-ink'
    if (tone === 'trial') return 'border-warning-ink/30 bg-warning-soft text-warning-ink'
    return 'border-line bg-surface text-ink-muted'
}

function attendanceToneClasses(status: QuickAttendanceStatus): string {
    if (status === 'present') return 'border-brand-200 bg-brand-soft text-brand-ink hover:bg-brand-muted'
    if (status === 'absent') return 'border-danger-ink/30 bg-danger-soft text-danger-ink hover:bg-danger-soft'
    return 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
}

function nextAttendance(status: QuickAttendanceStatus): QuickAttendanceStatus {
    if (status === 'pending') return 'present'
    if (status === 'present') return 'absent'
    return 'pending'
}

function requestAttendance(item: StudentRosterItem) {
    if (props.attendanceDisabled || item.isSavingAttendance || item.reportAvailable === false) return
    emit('set-attendance', item.id, nextAttendance(item.attendanceStatus))
}
</script>

<template>
    <section class="roster-container overflow-hidden rounded-[2.5rem] border border-line/80 bg-surface-raised shadow-sm">
        <header class="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6 lg:px-8">
            <div class="min-w-0">
                <div class="flex items-center gap-3">
                    <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
                        <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                        </svg>
                    </span>
                    <div class="min-w-0">
                        <h3 class="text-lg font-black text-ink sm:text-xl">{{ t('classroom.student_roster_title') }}</h3>
                        <p class="mt-0.5 text-xs font-bold leading-5 text-ink-muted">{{ t('classroom.student_roster_subtitle') }}</p>
                    </div>
                </div>
            </div>
            <div class="rounded-2xl border border-line bg-surface px-4 py-2 text-right">
                <p class="text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.student_filter_result') }}</p>
                <p class="text-lg font-black text-ink">{{ resultCount }}</p>
            </div>
        </header>

        <div v-if="!hasItems" class="px-5 py-16 text-center sm:px-8">
            <span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface text-line-strong">
                <svg class="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
            </span>
            <p class="mt-4 font-black text-ink-muted">{{ emptyMessage }}</p>
            <button v-if="showClearFilters" type="button" class="mt-4 rounded-xl bg-brand-soft px-4 py-2 text-xs font-black text-brand-ink transition hover:bg-brand-muted"
                @click="emit('clear-filters')">
                {{ t('classroom.clear_student_filters') }}
            </button>
        </div>

        <div v-else class="roster-cards p-4 sm:p-5">
            <article v-for="item in items" :key="item.id" :data-enrollment-id="item.id"
                class="group flex min-w-0 flex-col rounded-3xl border border-line bg-surface-raised p-4 transition hover:border-brand-200 hover:shadow-lg hover:shadow-brand-100/40 sm:p-5"
                :class="item.id === highlightedEnrollmentId ? 'ring-4 ring-brand-300 ring-offset-2' : ''">
                <div class="flex min-w-0 items-start gap-3">
                    <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-lg font-black text-brand-ink">
                        {{ item.initials }}
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex flex-wrap items-center gap-2">
                            <h4 class="break-words text-base font-black text-ink sm:text-lg">{{ item.name }}</h4>
                            <span class="rounded-full border px-2 py-0.5 text-[10px] font-black" :class="enrollmentToneClasses(item.enrollmentTone)">
                                {{ item.enrollmentStatus }}
                            </span>
                            <span v-if="item.transferInLabel" class="rounded-full border border-info-ink/30 bg-info-soft px-2 py-0.5 text-[10px] font-black text-info-ink">
                                {{ item.transferInLabel }}
                            </span>
                            <span v-if="item.classTransferInLabel" class="rounded-full border border-info-ink/30 bg-info-soft px-2 py-0.5 text-[10px] font-black text-info-ink">
                                {{ item.classTransferInLabel }}
                            </span>
                            <span v-else-if="item.isGuest" class="rounded-full border border-info-ink/30 bg-info-soft px-2 py-0.5 text-[10px] font-black text-info-ink">
                                {{ t('common.rescheduled') }}
                            </span>
                    </div>
                    <p class="mt-1 line-clamp-2 text-xs font-bold leading-5 text-ink-muted">{{ item.currentCourse }}</p>
                    </div>
                    <button v-if="hasOccurrence" type="button"
                        class="shrink-0 rounded-xl border px-2.5 py-2 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50"
                        :class="attendanceToneClasses(item.attendanceStatus)" :disabled="attendanceDisabled || item.isSavingAttendance || item.reportAvailable === false"
                        :title="item.reportAvailable === false ? t('classroom.trial_report_unavailable') : undefined"
                        :aria-label="`${item.name}: ${item.attendanceLabel}`" @click="requestAttendance(item)">
                        <span class="inline-flex items-center gap-1.5">
                            <span class="h-2 w-2 rounded-full" :class="item.attendanceStatus === 'present' ? 'bg-brand-500' : item.attendanceStatus === 'absent' ? 'bg-red-500' : 'bg-line-strong'"></span>
                            {{ item.isSavingAttendance ? t('common.saving') : item.attendanceLabel }}
                        </span>
                    </button>
                    <span v-if="item.attendanceStatus === 'absent' && item.absenceReasonLabel"
                        class="mt-2 inline-flex rounded-full border border-danger-ink/30 bg-danger-soft px-2 py-0.5 text-[10px] font-black text-danger-ink">
                        {{ item.absenceReasonLabel }}
                    </span>
                </div>

                <CourseProgressGapHint :lessons="item.progressGaps || []" />

                <div class="mt-4 rounded-2xl border border-line bg-surface/70 p-3.5">
                    <div class="flex flex-wrap items-start justify-between gap-2">
                        <div class="min-w-0 flex-1">
                            <p class="text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.today_course_summary') }}</p>
                            <p class="mt-1 break-words text-sm font-black leading-5 text-ink">{{ item.todayTitle }}</p>
                        </div>
                        <span class="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-black" :class="progressToneClasses(item.todayTone)">
                            {{ item.todayCompletion }}
                        </span>
                    </div>
                    <div class="mt-3 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
                        <span class="text-xs font-bold text-ink-muted">{{ t('classroom.chapter_progress') }}</span>
                        <span class="text-xs font-black text-ink">{{ item.todayProgress }}</span>
                    </div>
                </div>

                <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div class="min-w-0 rounded-2xl border border-line px-3 py-2.5">
                        <p class="text-[10px] font-black uppercase tracking-wide text-ink-muted">{{ t('classroom.highest_progress') }}</p>
                        <p class="mt-1 line-clamp-2 text-xs font-black leading-5 text-ink">{{ item.highestTitle }}</p>
                        <span class="mt-1 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-black" :class="progressToneClasses(item.highestTone)">{{ item.highestStatus }}</span>
                    </div>
                    <div class="min-w-0 rounded-2xl border border-line px-3 py-2.5">
                        <p class="text-[10px] font-black uppercase tracking-wide text-ink-muted">{{ t('classroom.latest_progress') }}</p>
                        <p class="mt-1 line-clamp-2 text-xs font-black leading-5 text-ink">{{ item.latestTitle }}</p>
                        <span class="mt-1 inline-flex rounded-full border px-2 py-0.5 text-[9px] font-black" :class="progressToneClasses(item.latestTone)">{{ item.latestStatus }}</span>
                    </div>
                </div>

                <div class="mt-auto grid grid-cols-2 gap-2 pt-4 sm:grid-cols-4">
                    <a v-if="item.reportAvailable !== false" :href="item.reportHref"
                        class="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2.5 text-xs font-black text-white transition hover:bg-brand-800"
                        :aria-label="`${t('classroom.view_reports')}: ${item.name}`">
                        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
                        <span>{{ t('classroom.view_reports') }}</span>
                    </a>
                    <span v-else class="inline-flex cursor-not-allowed items-center justify-center rounded-xl bg-surface-muted px-3 py-2.5 text-xs font-black text-ink-muted" :title="t('classroom.trial_report_unavailable')" aria-disabled="true">{{ t('classroom.view_reports') }}</span>
                    <button type="button" class="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 enabled:cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-50"
                        :class="item.isEditing ? 'border-blue-600 bg-blue-600 text-white' : 'border-info-ink/30 bg-info-soft text-info-ink hover:bg-info-soft'"
                        :disabled="item.reportAvailable === false" :title="item.reportAvailable === false ? t('classroom.trial_report_unavailable') : undefined"
                        @click="emit('quick-edit', item.id)">
                        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M4 20h3.5L19.268 8.232a2.5 2.5 0 10-3.536-3.536L4 16.428V20z" /></svg>
                        <span>{{ t('classroom.quick_edit') }}</span>
                    </button>
                    <button type="button" class="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 enabled:cursor-pointer inline-flex items-center justify-center gap-1.5 rounded-xl border border-warning-ink/30 bg-warning-soft px-3 py-2.5 text-xs font-black text-warning-ink transition hover:bg-warning-soft"
                        @click="emit('koding-check', item.id)">
                        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 9l-3 3 3 3m8-6l3 3-3 3m-3.5-9L11.5 18" /></svg>
                        <span>{{ t('classroom.koding_check') }}</span>
                    </button>
                    <a v-if="item.profileHref" :href="item.profileHref"
                        class="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-surface-raised px-3 py-2.5 text-xs font-black text-ink-muted transition hover:bg-surface">
                        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 0116 0" /></svg>
                        <span>{{ t('common.profile') }}</span>
                        <svg class="h-3.5 w-3.5 shrink-0 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
                    </a>
                    <span v-else class="inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-black text-ink-muted" aria-disabled="true">
                        <svg class="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 0116 0" /></svg>
                        <span>{{ t('common.profile') }}</span>
                    </span>
                </div>
            </article>
        </div>

        <div v-if="hasItems" class="roster-table overflow-x-auto">
            <table class="w-full min-w-[1040px] table-fixed text-left">
                <thead class="border-b border-line bg-surface/80">
                    <tr>
                        <th class="w-[24%] px-6 py-4 text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.student_name') }}</th>
                        <th class="w-[14%] px-4 py-4 text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('attendance.status') }}</th>
                        <th class="w-[22%] px-4 py-4 text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.today_course_summary') }}</th>
                        <th class="w-[24%] px-4 py-4 text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.learning_snapshot') }}</th>
                        <th class="w-[16%] px-6 py-4 text-right text-[10px] font-black uppercase tracking-widest text-ink-muted">{{ t('classroom.actions') }}</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-line">
                    <tr v-for="item in items" :key="item.id" :data-enrollment-id="item.id" class="align-top transition hover:bg-brand-soft/20"
                        :class="item.id === highlightedEnrollmentId ? 'bg-brand-soft ring-2 ring-inset ring-brand-300' : ''">
                        <td class="px-6 py-5">
                            <div class="flex min-w-0 gap-3">
                                <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft font-black text-brand-ink">{{ item.initials }}</div>
                                <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                        <p class="break-words font-black text-ink">{{ item.name }}</p>
                                        <span class="rounded-full border px-2 py-0.5 text-[9px] font-black" :class="enrollmentToneClasses(item.enrollmentTone)">{{ item.enrollmentStatus }}</span>
                                        <span v-if="item.transferInLabel" class="rounded-full border border-info-ink/30 bg-info-soft px-2 py-0.5 text-[9px] font-black text-info-ink">{{ item.transferInLabel }}</span>
                                        <span v-if="item.classTransferInLabel" class="rounded-full border border-info-ink/30 bg-info-soft px-2 py-0.5 text-[9px] font-black text-info-ink">{{ item.classTransferInLabel }}</span>
                                    </div>
                                    <p class="mt-1 line-clamp-2 text-xs font-bold leading-5 text-ink-muted">{{ item.currentCourse }}</p>
                                </div>
                            </div>
                            <CourseProgressGapHint :lessons="item.progressGaps || []" />
                        </td>
                            <td class="px-4 py-5">
                            <button v-if="hasOccurrence" type="button" class="rounded-xl border px-3 py-2 text-xs font-black transition disabled:opacity-50"
                                :class="attendanceToneClasses(item.attendanceStatus)" :disabled="attendanceDisabled || item.isSavingAttendance || item.reportAvailable === false"
                                :title="item.reportAvailable === false ? t('classroom.trial_report_unavailable') : undefined" @click="requestAttendance(item)">
                                {{ item.isSavingAttendance ? t('common.saving') : item.attendanceLabel }}
                            </button>
                            <span v-if="item.attendanceStatus === 'absent' && item.absenceReasonLabel"
                                class="mt-2 inline-flex rounded-full border border-danger-ink/30 bg-danger-soft px-2 py-0.5 text-[10px] font-black text-danger-ink">
                                {{ item.absenceReasonLabel }}
                            </span>
                            <p class="mt-2 text-[10px] font-bold text-ink-muted">{{ item.isGuest ? t('common.rescheduled') : item.enrollmentStatus }}</p>
                        </td>
                        <td class="px-4 py-5">
                            <p class="line-clamp-2 text-sm font-black leading-5 text-ink">{{ item.todayTitle }}</p>
                            <div class="mt-2 flex flex-wrap items-center gap-2">
                                <span class="text-xs font-bold text-ink-muted">{{ item.todayProgress }}</span>
                                <span class="rounded-full border px-2 py-0.5 text-[9px] font-black" :class="progressToneClasses(item.todayTone)">{{ item.todayCompletion }}</span>
                            </div>
                        </td>
                        <td class="px-4 py-5">
                            <div class="space-y-2">
                                <div class="flex min-w-0 items-start justify-between gap-2">
                                    <div class="min-w-0"><p class="text-[10px] font-bold text-ink-muted">{{ t('classroom.highest_progress') }}</p><p class="line-clamp-1 text-xs font-black text-ink">{{ item.highestTitle }}</p></div>
                                    <span class="shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black" :class="progressToneClasses(item.highestTone)">{{ item.highestStatus }}</span>
                                </div>
                                <div class="flex min-w-0 items-start justify-between gap-2">
                                    <div class="min-w-0"><p class="text-[10px] font-bold text-ink-muted">{{ t('classroom.latest_progress') }}</p><p class="line-clamp-1 text-xs font-black text-ink">{{ item.latestTitle }}</p></div>
                                    <span class="shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-black" :class="progressToneClasses(item.latestTone)">{{ item.latestStatus }}</span>
                                </div>
                            </div>
                        </td>
                        <td class="px-6 py-5">
                            <div class="grid grid-cols-2 gap-2">
                                <a v-if="item.reportAvailable !== false" :href="item.reportHref" class="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-700 px-2 py-2 text-[10px] font-black text-white hover:bg-brand-800">
                                    <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
                                    <span>{{ t('classroom.view_reports') }}</span>
                                </a>
                                <span v-else class="inline-flex cursor-not-allowed items-center justify-center rounded-xl bg-surface-muted px-2 py-2 text-[10px] font-black text-ink-muted" :title="t('classroom.trial_report_unavailable')" aria-disabled="true">{{ t('classroom.view_reports') }}</span>
                                <button type="button" class="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 enabled:cursor-pointer inline-flex items-center justify-center gap-1 rounded-xl border border-info-ink/30 disabled:cursor-not-allowed disabled:opacity-50 bg-info-soft px-2 py-2 text-[10px] font-black text-info-ink hover:bg-info-soft" :disabled="item.reportAvailable === false" :title="item.reportAvailable === false ? t('classroom.trial_report_unavailable') : undefined" @click="emit('quick-edit', item.id)"><svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M4 20h3.5L19.268 8.232a2.5 2.5 0 10-3.536-3.536L4 16.428V20z" /></svg><span>{{ t('classroom.quick_edit') }}</span></button>
                                <button type="button" class="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 enabled:cursor-pointer inline-flex items-center justify-center gap-1 rounded-xl border border-warning-ink/30 bg-warning-soft px-2 py-2 text-[10px] font-black text-warning-ink hover:bg-warning-soft" @click="emit('koding-check', item.id)"><svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 9l-3 3 3 3m8-6l3 3-3 3m-3.5-9L11.5 18" /></svg><span>{{ t('classroom.koding_check') }}</span></button>
                                <a v-if="item.profileHref" :href="item.profileHref" class="inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-surface-raised px-2 py-2 text-[10px] font-black text-ink-muted hover:bg-surface"><svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 0116 0" /></svg><span>{{ t('common.profile') }}</span><svg class="h-3 w-3 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg></a><span v-else class="inline-flex cursor-not-allowed items-center justify-center gap-1 rounded-xl border border-line bg-surface px-2 py-2 text-[10px] font-black text-ink-muted" aria-disabled="true">{{ t('common.profile') }}</span>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
    </section>
</template>

<style scoped>
.roster-container {
    container-name: student-roster;
    container-type: inline-size;
}

.roster-cards {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
}

.roster-table {
    display: none;
}

@container student-roster (min-width: 46rem) {
    .roster-cards {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 1rem;
    }
}

@container student-roster (min-width: 68rem) {
    .roster-cards {
        display: none;
    }

    .roster-table {
        display: block;
    }
}
</style>
