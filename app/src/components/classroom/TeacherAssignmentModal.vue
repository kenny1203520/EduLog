<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/AppDialog.vue'
import { roleDisplayName } from '@/utils/roleDisplay'
import type { SessionTeacherAssignmentDTO } from '@/services/teacher/TeacherService'
import type { TeacherOverviewDTO } from '@/services/api/PageApiService'

defineProps<{
    open: boolean
    sessionId: string
    dateLabel: string
    assignments: SessionTeacherAssignmentDTO[]
    teachers: TeacherOverviewDTO[]
}>()

const emit = defineEmits<{
    close: []
    add: [teacher: TeacherOverviewDTO]
    remove: [teacherId: string, effectiveFrom: string]
}>()

const searchQuery = defineModel<string>('searchQuery', { required: true })

const { t } = useI18n()
</script>

<template>
    <AppDialog :open="open" :title="$t('classroom.manage_teachers')" :description="dateLabel" size="lg" @close="emit('close')">
        <div class="space-y-6 py-1">
            <!-- Current schedule -->
            <section class="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4" aria-labelledby="teacher-schedule-heading">
                <div class="mb-3 flex items-center justify-between gap-3">
                    <h3 id="teacher-schedule-heading" class="text-xs font-black uppercase tracking-widest text-emerald-800">
                        {{ $t('classroom.teaching_schedule') }}
                    </h3>
                    <router-link :to="{ name: 'classrooms', query: { edit: sessionId } }"
                        class="inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-bold text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                        {{ $t('classroom.master_schedule_link') }}
                    </router-link>
                </div>
                <ul class="space-y-2">
                    <li v-for="st in assignments" :key="st.id + st.effective_from"
                        class="flex items-center justify-between gap-3 rounded-xl border border-emerald-100 bg-white p-3 shadow-sm">
                        <div class="flex min-w-0 items-center gap-3">
                            <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-xs font-black text-emerald-800" aria-hidden="true">
                                {{ st.name.charAt(0) }}
                            </div>
                            <div class="min-w-0">
                                <div class="text-sm font-black text-gray-900">{{ st.name }}</div>
                                <div v-if="st.role?.name" class="mt-0.5 text-xs font-black tracking-wide text-emerald-800">{{ roleDisplayName(st.role, t) }}</div>
                                <div class="text-xs font-bold text-gray-600">
                                    {{ st.effective_to ? `${st.effective_from} ~ ${st.effective_to}` :
                                        `${st.effective_from} ~ ${$t('classroom.default_teacher')}` }}
                                </div>
                            </div>
                        </div>
                        <div class="flex shrink-0 items-center gap-1">
                            <router-link to="/dashboard/teachers" :aria-label="$t('classroom.manage_teachers')"
                                class="flex h-11 w-11 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                                </svg>
                            </router-link>
                            <button type="button" :aria-label="`${$t('common.delete')} ${st.name}`"
                                @click="st.id && emit('remove', st.id, st.effective_from)"
                                class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                            </button>
                        </div>
                    </li>
                </ul>
                <p v-if="assignments.length === 0" class="py-4 text-center text-xs font-bold italic text-gray-600">
                    {{ $t('classroom.no_teachers_assigned') }}
                </p>
            </section>

            <!-- One-day assignment -->
            <section aria-labelledby="teacher-one-day-heading">
                <h3 id="teacher-one-day-heading" class="mb-3 text-xs font-black uppercase tracking-widest text-gray-600">
                    {{ $t('classroom.one_day_assignment') }}
                </h3>
                <div class="flex items-center gap-3 rounded-2xl border border-gray-300 bg-white p-1.5 transition-all focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/30">
                    <svg xmlns="http://www.w3.org/2000/svg" class="ml-3 h-5 w-5 shrink-0 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input v-model="searchQuery" type="search" :placeholder="$t('common.search_teacher')" :aria-label="$t('common.search_teacher')"
                        class="min-h-11 flex-1 border-none bg-transparent py-2 text-sm font-bold text-gray-800 outline-none placeholder:text-gray-500" />
                </div>

                <ul class="mt-4 space-y-3">
                    <li v-for="teacher in teachers" :key="teacher.id">
                        <button type="button" @click="emit('add', teacher)"
                            class="group flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-4 text-left transition-colors hover:border-emerald-200 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                            <span class="flex min-w-0 items-center gap-4">
                                <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gray-100 text-lg font-black text-gray-600 group-hover:bg-emerald-100 group-hover:text-emerald-800" aria-hidden="true">
                                    {{ teacher.name.charAt(0) }}
                                </span>
                                <span class="min-w-0">
                                    <span class="block font-black text-gray-900"><span class="sr-only">{{ $t('common.add') }} </span>{{ teacher.name }}</span>
                                    <span v-if="teacher.email || teacher.phone" class="block truncate text-xs font-bold text-gray-600">{{ teacher.email || teacher.phone }}</span>
                                </span>
                            </span>
                            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-gray-300 text-gray-500 transition-colors group-hover:border-emerald-700 group-hover:bg-emerald-700 group-hover:text-white" aria-hidden="true">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path fill-rule="evenodd" d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" clip-rule="evenodd" />
                                </svg>
                            </span>
                        </button>
                    </li>
                </ul>
                <p v-if="teachers.length === 0" class="py-12 text-center font-bold italic text-gray-600">{{ $t('common.no_results') }}</p>
            </section>
        </div>

        <template #footer>
            <button type="button" @click="emit('close')"
                class="min-h-11 flex-1 cursor-pointer rounded-2xl bg-gray-100 px-6 py-4 text-sm font-black uppercase tracking-widest text-gray-700 transition-colors hover:bg-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700">
                {{ $t('common.close') }}
            </button>
        </template>
    </AppDialog>
</template>

