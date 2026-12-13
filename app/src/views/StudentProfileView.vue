<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useStudentStore } from '@/stores/useStudentStore'
import { STUDENT_SENSITIVE_SECTIONS } from '@/models/Student'
import StudentMainDetails from '@/components/student/StudentMainDetails.vue'
import StudentContacts from '@/components/student/StudentContacts.vue'
import StudentSchools from '@/components/student/StudentSchools.vue'
import StudentEnrollments from '@/components/student/StudentEnrollments.vue'
import StudentCredentials from '@/components/student/StudentCredentials.vue'

const route = useRoute()
const studentStore = useStudentStore()

const studentId = computed(() => route.params.id as string)
const { t } = useI18n()

/** Localized names of the sensitive sections this user cannot read. */
const hiddenSections = computed(() => {
    const capabilities = studentStore.currentStudent?.capabilities
    if (!capabilities) return []
    return STUDENT_SENSITIVE_SECTIONS
        .filter(section => !capabilities[section].read)
        .map(section => t(`student.restricted.sections.${section}`))
})

onMounted(async () => {
    if (studentId.value) {
        await studentStore.loadStudent(studentId.value)
    }
})

async function refreshData() {
    if (studentId.value) {
        await studentStore.loadStudent(studentId.value)
    }
}
</script>

<template>
    <div class="min-h-screen bg-surface-raised">
        <!-- Minimal Navigation Bar -->
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between border-b border-line">
            <router-link to="/dashboard"
                class="inline-flex items-center gap-2 text-ink-muted hover:text-ink font-bold transition-colors cursor-pointer group">
                <div class="p-1.5 bg-surface rounded-lg group-hover:bg-surface-muted transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2.5"
                        stroke="currentColor" class="w-4 h-4">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                    </svg>
                </div>
                <span class="text-sm tracking-tight uppercase">{{ $t('common.back_to_dashboard') }}</span>
            </router-link>

            <button type="button" @click="refreshData" :disabled="studentStore.loading" :aria-label="$t('common.refresh')" :title="$t('common.refresh')"
                class="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-ink-muted hover:text-brand-ink hover:bg-brand-soft transition-all cursor-pointer">
                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2"
                    stroke="currentColor" class="w-5 h-5" :class="{ 'animate-spin': studentStore.loading }">
                    <path stroke-linecap="round" stroke-linejoin="round"
                        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                </svg>
            </button>
        </div>

        <!-- Centered Profile Hero Section -->
        <div v-if="studentStore.currentStudent && !studentStore.loading"
            class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-12 text-center duration-1000">
            <h1 class="break-words text-3xl font-black tracking-tight text-ink sm:text-5xl mb-4">
                {{ studentStore.currentStudent.name }}
            </h1>
            <div class="flex min-w-0 flex-wrap items-center justify-center gap-3 text-sm font-bold uppercase tracking-widest text-ink-muted">
                <span>{{ studentStore.currentStudent.displayGrade || $t('student.management.no_grade') }}</span>
                <span class="text-line-strong">•</span>
                <span class="min-w-0 break-all font-mono tracking-tight text-ink-muted">{{ studentStore.currentStudent.id }}</span>
            </div>
            <hr class="mt-12 border-gray-900 border-[0.5px]">
        </div>

        <main class="mx-auto min-w-0 max-w-7xl overflow-x-clip px-4 py-10 sm:px-6 lg:px-8">
            <Transition name="fade" mode="out-in">
                <div v-if="studentStore.loading" class="flex flex-col items-center justify-center py-32 space-y-4">
                    <div class="relative w-16 h-16">
                        <div class="absolute inset-0 border-4 border-brand-100 rounded-full"></div>
                        <div
                            class="absolute inset-0 border-4 border-brand-600 rounded-full border-t-transparent animate-spin">
                        </div>
                    </div>
                    <p class="text-sm font-bold text-ink-muted uppercase tracking-widest animate-pulse">{{
                        $t('common.loading') }}</p>
                </div>

                <div v-else-if="studentStore.currentStudent"
                    class="duration-700">
                    <div class="grid min-w-0 grid-cols-1 gap-8 xl:grid-cols-12">
                        <!-- Left Column: Main Details & Enrollments -->
                        <div class="min-w-0 space-y-8 xl:col-span-8">
                            <StudentMainDetails :student-id="studentId"
                                :can-read-personal="studentStore.currentStudent.capabilities.personal.read"
                                :can-update-personal="studentStore.currentStudent.capabilities.personal.update" />
                            <StudentEnrollments :student-id="studentId"
                                :enrollments="studentStore.currentStudent.enrollments || []" />
                        </div>

                        <!-- Right Column: Contacts, Schools, Credentials -->
                        <div class="min-w-0 space-y-8 xl:col-span-4">
                            <StudentContacts v-if="studentStore.currentStudent.capabilities.contacts.read"
                                :student-id="studentId"
                                :contacts="studentStore.currentStudent.contacts || []"
                                :can-update="studentStore.currentStudent.capabilities.contacts.update" />
                            <StudentSchools v-if="studentStore.currentStudent.capabilities.schools.read"
                                :student-id="studentId"
                                :schools="studentStore.currentStudent.schools || []"
                                :can-update="studentStore.currentStudent.capabilities.schools.update" />
                            <StudentCredentials v-if="studentStore.currentStudent.capabilities.credentials.read"
                                :student-id="studentId"
                                :credentials="studentStore.currentStudent.credentials || []"
                                :can-update="studentStore.currentStudent.capabilities.credentials.update" />
                            <section v-if="hiddenSections.length" data-testid="student-restricted-sections"
                                class="rounded-2xl border border-warning-ink/30 bg-warning-soft p-5 text-sm text-warning-ink">
                                <h2 class="font-bold">{{ $t('student.restricted.title') }}</h2>
                                <p class="mt-1">{{ $t('student.restricted.description', { sections: hiddenSections.join($t('student.restricted.separator')) }) }}</p>
                                <dl v-if="!studentStore.currentStudent.capabilities.schools.read && studentStore.currentStudent.currentSchoolSummary" class="mt-4 space-y-1">
                                    <div><dt class="inline font-semibold">{{ $t('student.restricted.grade_label') }}</dt><dd class="inline">{{ studentStore.currentStudent.displayGrade || '-' }}</dd></div>
                                </dl>
                            </section>
                        </div>
                    </div>
                </div>

                <div v-else class="text-center py-32 bg-surface-raised rounded-[2.5rem] border border-dashed border-line">
                    <div class="inline-flex p-6 bg-surface rounded-full text-ink-muted mb-6">
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5"
                            stroke="currentColor" class="w-12 h-12">
                            <path stroke-linecap="round" stroke-linejoin="round"
                                d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold text-ink mb-2">{{ $t('student.not_found') }}</h3>
                    <p class="text-ink-muted mb-8">{{ $t('student.not_found_subtitle') }}</p>
                    <router-link to="/dashboard"
                        class="px-8 py-3 bg-gray-900 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-gray-800 transition-all active:scale-95 shadow-xl shadow-gray-200">
                        {{ $t('common.back_to_dashboard') }}
                    </router-link>
                </div>
            </Transition>
        </main>
    </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

/* Custom scrollbar for better look */
.custom-scrollbar::-webkit-scrollbar {
    width: 6px;
}

.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}

.custom-scrollbar::-webkit-scrollbar-thumb {
    background: #e5e7eb;
    border-radius: 10px;
}

.custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: #d1d5db;
}
</style>
