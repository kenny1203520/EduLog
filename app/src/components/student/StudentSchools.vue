<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFeedback } from '@/composables/useFeedback'
import type { StudentSchoolDTO } from '@/models/Student'
import { useStudentStore } from '@/stores/useStudentStore'
import { copyToClipboard as copyToClipboardUtil } from '@/utils/clipboard'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import TimeZoneSelect from '@/components/ui/TimeZoneSelect.vue'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { DateUtils } from '@/utils/dateUtils'
import { StudentCommandService } from '@/services/student/StudentCommandService'

const props = withDefaults(defineProps<{
    studentId: string
    schools: StudentSchoolDTO[]
    /** Section update permission; hides add, edit and delete controls when false. */
    canUpdate?: boolean
}>(), { canUpdate: true })

const { t } = useI18n()
const feedback = useFeedback()
const { errorKey, reportError } = feedback
const studentStore = useStudentStore()
const preferences = usePreferencesStore()

const isModifying = ref(false)
const isAddFormOpen = ref(false)
const newSchool = ref({ name: '', status: '', grade: '', class: '', start_date: '', end_date: '', time_zone: preferences.timeZone, school_student_id: '' })
const editingSchoolId = ref<string | null>(null)
const editSchoolForm = ref({ name: '', status: '', grade: '', class: '', start_date: '', end_date: '', time_zone: preferences.timeZone, school_student_id: '' })

// Confirm Modal state for deletion
const showDeleteConfirm = ref(false)
const schoolToDelete = ref<string | null>(null)

const schoolStatusOptions = computed(() => [
    { label: t('student.schools.status_options.enrolled'), value: 'enrolled' },
    { label: t('student.schools.status_options.graduated'), value: 'graduated' },
    { label: t('student.schools.status_options.incomplete'), value: 'incomplete' },
    { label: t('student.schools.status_options.suspended'), value: 'suspended' }
])

function resetNewSchoolForm() {
    newSchool.value = { name: '', status: '', grade: '', class: '', start_date: '', end_date: '', time_zone: preferences.timeZone, school_student_id: '' }
}

function closeAddSchoolForm() {
    isAddFormOpen.value = false
    resetNewSchoolForm()
}

async function addSchool() {
    if (!newSchool.value.status) {
        errorKey('student.schools.status_required')
        return
    }

    if (newSchool.value.status === 'enrolled') {
        if (!newSchool.value.grade) {
            errorKey('student.schools.grade_required')
            return
        }
        if (!newSchool.value.start_date) {
            errorKey('student.schools.start_date_required')
            return
        }
    } else {
        if (!newSchool.value.start_date || !newSchool.value.end_date) {
            errorKey('student.schools.dates_required')
            return
        }
    }

    try {
        isModifying.value = true
        await StudentCommandService.addSchool({ ...newSchool.value, student_id: props.studentId })
        closeAddSchoolForm()
        await studentStore.loadStudent(props.studentId)
        feedback.success('student.schools.added')
    } catch (e: any) {
        console.error(e)
        reportError(e, 'student.schools.add_failed')
    } finally {
        isModifying.value = false
    }
}

function startEditSchool(school: StudentSchoolDTO) {
    if (!school.id) return
    editingSchoolId.value = school.id
    editSchoolForm.value = {
        name: school.name,
        status: school.status ?? '',
        grade: school.grade ?? '',
        class: school.class ?? '',
        start_date: school.start_date ?? '',
        end_date: school.end_date ?? '',
        time_zone: school.time_zone || preferences.timeZone,
        school_student_id: school.school_student_id ?? ''
    }
}

function cancelEditSchool() {
    editingSchoolId.value = null
    editSchoolForm.value = { name: '', status: '', grade: '', class: '', start_date: '', end_date: '', time_zone: preferences.timeZone, school_student_id: '' }
}

async function saveSchool() {
    if (!editingSchoolId.value) return

    if (!editSchoolForm.value.status) {
        errorKey('student.schools.status_required')
        return
    }
    if (editSchoolForm.value.status === 'enrolled') {
        if (!editSchoolForm.value.grade) {
            errorKey('student.schools.grade_required')
            return
        }
        if (!editSchoolForm.value.start_date) {
            errorKey('student.schools.start_date_required')
            return
        }
    } else {
        if (!editSchoolForm.value.start_date || !editSchoolForm.value.end_date) {
            errorKey('student.schools.dates_required')
            return
        }
    }

    try {
        isModifying.value = true
        await StudentCommandService.updateSchool(editingSchoolId.value, editSchoolForm.value)
        cancelEditSchool()
        await studentStore.loadStudent(props.studentId)
        feedback.success('common.save_success')
    } catch (e) {
        console.error(e)
        reportError(e, 'student.schools.update_failed')
    } finally {
        isModifying.value = false
    }
}

function confirmDeleteSchool(id: string) {
    schoolToDelete.value = id
    showDeleteConfirm.value = true
}

async function handleDeleteSchool() {
    if (!schoolToDelete.value) return
    try {
        isModifying.value = true
        await StudentCommandService.deleteSchool(schoolToDelete.value)
        await studentStore.loadStudent(props.studentId)
        feedback.success('common.deleted')
    } catch (e: any) {
        console.error(e)
        reportError(e, 'student.schools.delete_failed')
    } finally {
        isModifying.value = false
        showDeleteConfirm.value = false
        schoolToDelete.value = null
    }
}

async function copyToClipboard(text: string) {
    if (!text) return
    const success = await copyToClipboardUtil(text)
    if (success) {
        feedback.success('common.copy_success')
    } else {
        errorKey('common.copy_error')
    }
}

function formatSchoolDate(date: string | null | undefined, timeZone?: string | null) {
    return date ? DateUtils.displayDate(date, preferences.locale, timeZone || preferences.timeZone) : ''
}
</script>

<template>
    <section class="bg-surface-raised p-6 rounded-2xl shadow-sm border border-line h-fit transition-all hover:shadow-md">
        <h2 class="text-2xl font-bold mb-8 flex items-center gap-3 text-ink">
            <div class="p-2 bg-brand-soft rounded-lg text-brand-ink">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                    stroke="currentColor" class="w-6 h-6">
                    <path stroke-linecap="round" stroke-linejoin="round"
                        d="M4.26 10.147a60.436 60.436 0 0 0-.491 6.347A48.627 48.627 0 0 1 12 20.904a48.627 48.627 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.57 50.57 0 0 0-2.658-.813A59.905 59.905 0 0 1 12 3.493a59.902 59.902 0 0 1 10.499 5.516 50.548 50.548 0 0 0-2.658.813m-15.482 0A50.697 50.697 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5" />
                </svg>
            </div>
            {{ $t('student.sections.schools') }}
        </h2>

        <ul class="space-y-4 mb-8">
            <li v-for="s in schools" :key="s.id"
                class="bg-surface p-4 rounded-xl border border-transparent hover:border-line transition-colors">
                <div v-if="editingSchoolId !== s.id" class="flex justify-between items-start">
                    <div class="space-y-2">
                        <div>
                            <div class="font-bold text-ink text-xl">{{ s.name }}</div>

                            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mt-2">
                                <div v-if="s.school_student_id"
                                    class="flex items-center gap-2 text-base font-bold text-ink group">
                                    <span
                                        class="text-sm font-black text-ink-muted uppercase tracking-widest bg-surface-muted px-2 py-1 rounded border border-line inline-block mb-1">{{
                                            $t('student.schools.school_student_id') }}</span>
                                    <span class="font-mono text-ink font-medium">{{ s.school_student_id
                                    }}</span>
                                    <button @click="copyToClipboard(s.school_student_id)"
                                        class="ml-0.5 inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted transition-all hover:bg-brand-soft hover:text-brand-ink cursor-pointer"
                                        :title="$t('common.copy')">
                                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                                            stroke-width="1.5" stroke="currentColor" class="w-3.5 h-3.5">
                                            <path stroke-linecap="round" stroke-linejoin="round"
                                                d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 0 1 1.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 0 0-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 0 1-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 0 0-3.375-3.375h-1.5a1.125 1.125 0 0 1-1.125-1.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H9.75" />
                                        </svg>
                                    </button>
                                </div>

                                <div v-if="s.status === 'enrolled' && s.grade"
                                    class="flex items-center gap-2 text-base font-bold text-ink">
                                    <span
                                        class="text-sm font-black text-ink-muted uppercase tracking-widest bg-surface-muted px-2 py-1 rounded border border-line inline-block mb-1">{{
                                            $t('student.schools.grade') }}</span>
                                    <span class="font-medium text-ink">{{ s.grade }}</span>
                                </div>

                                <div v-if="s.status === 'enrolled' && s.class"
                                    class="flex items-center gap-2 text-base font-bold text-ink">
                                    <span
                                        class="text-sm font-black text-ink-muted uppercase tracking-widest bg-surface-muted px-2 py-1 rounded border border-line inline-block mb-1">{{
                                            $t('student.schools.class') }}</span>
                                    <span class="font-medium text-ink">{{ s.class }}</span>
                                </div>
                            </div>
                        </div>

                        <div class="flex flex-wrap items-center gap-3 mt-4">
                            <span v-if="s.status"
                                :class="[
                                    'px-3 py-1 rounded-full text-xs font-black uppercase tracking-widest border',
                                    s.status === 'enrolled' ? 'bg-brand-soft text-brand-ink border-brand-100' : 
                                    'bg-surface-muted text-ink-muted border-line'
                                ]">
                                {{ $t(`student.schools.status_options.${s.status}`) }}
                            </span>
                            <span
                                class="bg-surface-raised border border-line text-ink-muted px-3 py-1 rounded-full text-sm font-bold flex items-center gap-2 shadow-sm">
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                                    stroke-width="2" stroke="currentColor" class="w-4 h-4">
                                    <path stroke-linecap="round" stroke-linejoin="round"
                                        d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5" />
                                </svg>
                                {{ formatSchoolDate(s.start_date, s.time_zone) }} - {{ s.end_date ? formatSchoolDate(s.end_date, s.time_zone) : $t('student.schools.present') }}
                                <span class="text-[12px] text-ink-muted font-medium">({{ DateUtils.formatTimeZoneLabel(s.time_zone || preferences.timeZone, preferences.locale) }})</span>
                            </span>
                        </div>
                    </div>
                    <div class="flex space-x-1">
                        <button v-if="canUpdate" @click="startEditSchool(s)"
                            class="p-1.5 text-ink-muted hover:text-brand-ink hover:bg-brand-soft rounded-lg transition-colors cursor-pointer"
                            :title="$t('common.edit')">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                                stroke-width="1.5" stroke="currentColor" class="w-4 h-4">
                                <path stroke-linecap="round" stroke-linejoin="round"
                                    d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
                            </svg>
                        </button>
                        <button v-if="canUpdate" @click="confirmDeleteSchool(s.id!)"
                            class="p-1.5 text-ink-muted hover:text-danger-ink hover:bg-danger-soft rounded-lg transition-colors cursor-pointer"
                            :title="$t('common.delete')">
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                                stroke-width="1.5" stroke="currentColor" class="w-4 h-4">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                <!-- Edit Mode -->
                <div v-else class="space-y-4">
                    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div class="min-w-0 space-y-1">
                            <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-105-8640">{{
                                $t('student.schools.name') }}</label>
                            <input v-model="editSchoolForm.name"
                                class="w-full px-4 py-3 text-base font-bold bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none transition-all shadow-sm rounded-xl border border-line-strong" id="edulog-studentschools-105-8640">
                        </div>
                        <div class="min-w-0 space-y-1">
                            <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-111-9178">{{
                                $t('student.schools.status') }}</label>
                            <BaseDropdown v-model="editSchoolForm.status" :options="schoolStatusOptions"
                                theme="emerald"  id="edulog-studentschools-111-9178"/>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div class="min-w-0 space-y-1">
                            <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-120-9714">{{
                                $t('student.schools.school_student_id') }}</label>
                            <input v-model="editSchoolForm.school_student_id"
                                class="w-full px-4 py-3 text-base font-bold bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none transition-all shadow-sm rounded-xl border border-line-strong" id="edulog-studentschools-120-9714">
                        </div>

                        <div class="grid min-w-0 grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-128-10348">{{
                                    $t('student.schools.grade') }}</label>
                                <input v-model="editSchoolForm.grade"
                                    :disabled="editSchoolForm.status !== 'enrolled'"
                                    :placeholder="editSchoolForm.status !== 'enrolled' ? '-' : ''"
                                    class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised disabled:bg-surface-muted disabled:text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none transition-colors" id="edulog-studentschools-128-10348">
                            </div>
                            <div class="space-y-1">
                                <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-136-11106">{{
                                    $t('student.schools.class') }}</label>
                                <input v-model="editSchoolForm.class"
                                    :disabled="editSchoolForm.status !== 'enrolled'"
                                    :placeholder="editSchoolForm.status !== 'enrolled' ? '-' : ''"
                                    class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised disabled:bg-surface-muted disabled:text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none transition-colors" id="edulog-studentschools-136-11106">
                            </div>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div class="space-y-1">
                            <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-148-11987">{{
                                $t('student.schools.start_date') }}</label>
                            <input type="date" v-model="editSchoolForm.start_date"
                                class="w-full border-line-strong rounded-lg px-3 py-2 text-sm text-ink-muted bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-148-11987">
                            <p v-if="editSchoolForm.status === 'enrolled'"
                                class="text-[10px] text-danger-ink text-right mt-0.5">* {{ $t('student.required')
                                }}</p>
                        </div>

                        <div class="space-y-1">
                            <label class="text-sm font-black text-ink-muted uppercase tracking-widest ml-1 mb-1 block" for="edulog-studentschools-158-12737">{{
                                $t('student.schools.end_date') }}</label>
                            <input type="date" v-model="editSchoolForm.end_date"
                                class="w-full border-line-strong rounded-lg px-3 py-2 text-sm text-ink-muted bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-158-12737">
                            <p class="text-[10px] text-ink-muted text-right mt-0.5">{{
                                $t('student.schools.present') }}</p>
                        </div>
                    </div>

                    <TimeZoneSelect v-model="editSchoolForm.time_zone" :label="$t('common.time_zone')" dense />

                    <div class="flex justify-end space-x-2 pt-2 border-t border-line">
                        <button @click="cancelEditSchool"
                            class="px-3 py-1.5 text-ink-muted text-sm hover:text-ink-muted hover:bg-surface-muted rounded transition-colors cursor-pointer">{{
                                $t('student.cancel') }}</button>
                        <button @click="saveSchool" :disabled="isModifying"
                            class="px-8 py-2.5 bg-brand-700 text-white rounded-xl text-base font-black uppercase tracking-widest hover:bg-brand-800 shadow-lg shadow-brand-50 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                            <svg v-if="isModifying" class="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor"
                                    stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor"
                                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
                                </path>
                            </svg>
                            {{ $t('student.save_details') }}
                        </button>
                    </div>
                </div>
            </li>
        </ul>

        <div class="border-t border-line pt-8 mt-4">
            <button v-if="canUpdate" type="button" data-testid="student-school-add-toggle" @click="isAddFormOpen = !isAddFormOpen"
                class="mb-4 flex w-full items-center justify-between rounded-2xl border border-dashed border-line bg-surface px-4 py-3 text-left text-sm font-black uppercase tracking-widest text-ink-muted transition-colors hover:border-brand-200 hover:bg-brand-soft/50 hover:text-brand-ink">
                <span class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-brand-500"></span>
                    {{ $t('student.schools.add_title') }}
                </span>
                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 transition-transform"
                    :class="{ 'rotate-180': isAddFormOpen }" fill="none" viewBox="0 0 24 24" stroke="currentColor"
                    stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="m19 9-7 7-7-7" />
                </svg>
            </button>

            <div
                v-if="isAddFormOpen" data-testid="student-school-add-form"
                class="bg-surface p-4 rounded-xl border border-dashed border-line hover:border-brand-200 transition-colors">
                <div class="grid grid-cols-2 md:grid-cols-2 gap-4 mb-4">
                    <div class="space-y-1">
                        <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-208-16401">{{
                            $t('student.schools.name') }}</label>
                        <input v-model="newSchool.name"
                            class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-208-16401">
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-214-16843">{{
                            $t('student.schools.status') }}</label>
                        <BaseDropdown v-model="newSchool.status" :options="schoolStatusOptions"
                            theme="emerald"  id="edulog-studentschools-214-16843"/>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-221-17228">{{
                            $t('student.schools.school_student_id') }}</label>
                        <input v-model="newSchool.school_student_id"
                            class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-221-17228">
                    </div>

                    <div class="grid grid-cols-2 gap-4">
                        <div class="space-y-1">
                            <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-229-17762">{{
                                $t('student.schools.grade') }}</label>
                            <input v-model="newSchool.grade" :disabled="newSchool.status !== 'enrolled'"
                                :placeholder="newSchool.status !== 'enrolled' ? '-' : ''"
                                class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised disabled:bg-surface-muted disabled:text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none transition-colors" id="edulog-studentschools-229-17762">
                        </div>
                        <div class="space-y-1">
                            <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-236-18426">{{
                                $t('student.schools.class') }}</label>
                            <input v-model="newSchool.class" :disabled="newSchool.status !== 'enrolled'"
                                :placeholder="newSchool.status !== 'enrolled' ? '-' : ''"
                                class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised disabled:bg-surface-muted disabled:text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none transition-colors" id="edulog-studentschools-236-18426">
                        </div>
                    </div>
                </div>

                <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div class="space-y-1">
                        <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-247-19206">{{
                            $t('student.schools.start_date') }}</label>
                        <input type="date" v-model="newSchool.start_date"
                            class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-247-19206">
                        <p v-if="newSchool.status === 'enrolled'"
                            class="text-[10px] text-danger-ink text-right mt-0.5">* {{ $t('student.required') }}
                        </p>
                    </div>

                    <div class="space-y-1">
                        <label class="text-xs font-semibold text-ink-muted uppercase tracking-wide" for="edulog-studentschools-257-19892">{{
                            $t('student.schools.end_date') }}</label>
                        <input type="date" v-model="newSchool.end_date"
                            class="w-full border-line-strong rounded-lg px-3 py-2 text-sm bg-surface-raised text-ink-muted focus:ring-2 focus:ring-brand-500 outline-none" id="edulog-studentschools-257-19892">
                        <p class="text-[10px] text-ink-muted text-right mt-0.5">{{ $t('student.schools.present')
                        }}</p>
                    </div>
                </div>

                <div class="mb-4">
                    <TimeZoneSelect v-model="newSchool.time_zone" :label="$t('common.time_zone')" dense />
                </div>

                <div class="flex flex-col gap-3 sm:flex-row">
                    <button @click="closeAddSchoolForm" :disabled="isModifying"
                        class="w-full rounded-xl border border-line bg-surface-raised py-4 text-base font-black uppercase tracking-widest text-ink-muted transition-all hover:bg-surface disabled:opacity-50 sm:w-40">
                        {{ $t('common.cancel') }}
                    </button>
                    <button @click="addSchool" :disabled="isModifying"
                        class="w-full bg-brand-700 text-white py-4 rounded-xl hover:bg-brand-800 text-base font-black uppercase tracking-widest transition-all shadow-lg shadow-brand-50 flex items-center justify-center gap-3 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                        <svg v-if="isModifying" class="animate-spin h-4 w-4 text-brand-ink" viewBox="0 0 24 24">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor"
                                stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z">
                            </path>
                        </svg>
                        <svg v-else xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                            stroke-width="2" stroke="currentColor" class="w-4 h-4">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                        </svg>
                        {{ $t('student.schools.add_btn') }}
                    </button>
                </div>
            </div>
        </div>

        <ConfirmModal :is-open="showDeleteConfirm" :title="$t('student.schools.delete')"
            :message="$t('student.schools.confirm_delete')" :confirm-text="$t('common.delete')" :is-dangerous="true"
            :is-loading="isModifying" @close="showDeleteConfirm = false" @confirm="handleDeleteSchool" />
    </section>
</template>
