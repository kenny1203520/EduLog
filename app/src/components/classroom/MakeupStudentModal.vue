<script setup lang="ts">
import { ref } from 'vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import type { Enrollment } from '@/models/Enrollment'

type Option = { label: string; value: string | null }

defineProps<{
    submitError: string
    busy: boolean
    studentOptions: Option[]
    enrollmentOptions: Option[]
    selectedEnrollment: Enrollment | null
}>()

const emit = defineEmits<{
    close: []
    submit: []
    'student-change': []
}>()

const search = defineModel<string>('search', { required: true })
const studentId = defineModel<string | null>('studentId', { required: true })
const enrollmentId = defineModel<string | null>('enrollmentId', { required: true })
const joinDate = defineModel<string>('joinDate', { required: true })

const makeupSubmitErrorElement = ref<HTMLElement | null>(null)

defineExpose({
    focusSubmitError: () => makeupSubmitErrorElement.value?.focus()
})
</script>

<template>
    <AppDialog open :title="$t('classroom.add_student_modal_title')" :description="$t('classroom.add_student_modal_hint')"
        size="lg" :dismissible="!busy" @close="emit('close')">
        <div class="space-y-5 py-1">
            <div v-if="submitError" ref="makeupSubmitErrorElement" role="alert" tabindex="-1"
                class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium leading-6 text-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500">
                {{ submitError }}
            </div>

            <div>
                <label class="block text-sm font-bold text-ink-muted mb-2" for="edulog-sessiondetailsview-531-43853">{{ $t('classroom.add_student_search')
                }}</label>
                <input v-model="search" type="text"
                    :placeholder="$t('classroom.add_student_search_placeholder')"
                    class="w-full border-line-strong rounded-xl px-3 py-2 text-sm bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none"  id="edulog-sessiondetailsview-531-43853"/>
            </div>

            <div>
                <label class="block text-sm font-bold text-ink-muted mb-2" for="edulog-sessiondetailsview-539-44367">{{ $t('classroom.add_student_student')
                }}</label>
                <BaseDropdown v-model="studentId" :options="studentOptions"
                    :placeholder="$t('classroom.add_student_select_student_placeholder')" theme="emerald"
                    @change="emit('student-change')" :disabled="busy"  id="edulog-sessiondetailsview-539-44367"/>
            </div>

            <div>
                <label class="block text-sm font-bold text-ink-muted mb-2" for="edulog-sessiondetailsview-547-44890">{{ $t('classroom.add_student_course')
                }}</label>
                <BaseDropdown v-model="enrollmentId" :options="enrollmentOptions"
                    :placeholder="$t('classroom.add_student_select_course_placeholder')" theme="emerald"
                    :disabled="busy || !studentId"  id="edulog-sessiondetailsview-547-44890"/>
            </div>

            <div>
                <label class="block text-sm font-bold text-ink-muted mb-2" for="edulog-sessiondetailsview-555-45409">{{
                    $t('classroom.add_student_join_date') }}</label>
                <input type="date" v-model="joinDate"
                    class="w-full border-line-strong rounded-xl px-3 py-2 text-sm bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none"  id="edulog-sessiondetailsview-555-45409"/>
            </div>

            <div v-if="selectedEnrollment" class="bg-brand-soft border border-brand-100 rounded-xl p-4">
                <p class="text-xs font-bold text-brand-ink uppercase tracking-wider mb-2">{{
                    $t('classroom.add_student_selected_summary') }}</p>
                <p class="text-sm text-brand-ink font-semibold">{{ selectedEnrollment.studentName }}</p>
                <p class="text-xs text-brand-ink mt-1">{{ selectedEnrollment.courseDisplayName ||
                    `${selectedEnrollment.courseSubject} ${selectedEnrollment.courseStage}` }}</p>
                <p class="text-xs text-brand-ink mt-1">{{ selectedEnrollment.classSessionName ||
                    $t('classroom.session') }}</p>
            </div>
        </div>

        <template #footer>
            <button type="button" :disabled="busy" @click="emit('close')"
                class="min-h-11 cursor-pointer rounded-xl px-5 py-2.5 font-bold text-ink-muted transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 disabled:cursor-not-allowed disabled:opacity-50">
                {{ $t('common.cancel') }}
            </button>
            <button type="button" :disabled="busy || !enrollmentId || !joinDate" :aria-busy="busy || undefined" @click="emit('submit')"
                class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-brand-700 px-8 py-2.5 font-bold text-white transition-colors hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
                <svg v-if="busy" class="h-5 w-5 animate-spin text-white" viewBox="0 0 24 24" aria-hidden="true">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                {{ $t('classroom.add_student_submit') }}
            </button>
        </template>
    </AppDialog>
</template>
