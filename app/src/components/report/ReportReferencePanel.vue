<template>
    <AppDialog :open="show" variant="drawer" bare :labelledby="headingId" :title="$t('report.reference_panel.title')" @close="$emit('close')">
            <div class="flex h-full min-h-0 w-full flex-col bg-surface">

                <!-- Header Section (Fixed at top) -->
                <div class="shrink-0 bg-surface-raised/80 backdrop-blur-md border-b border-info-ink/30 sticky top-0 z-50">
                    <!-- Title Bar -->
                    <div class="px-4 py-3 sm:px-6 sm:py-5 flex items-center justify-between gap-4">
                        <div class="flex items-center gap-3">
                            <div
                                class="p-2 sm:p-2.5 bg-info-soft rounded-xl sm:rounded-2xl ring-1 ring-info-ink/50 shadow-sm">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 sm:h-6 sm:w-6 text-info-ink"
                                    fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                        d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                </svg>
                            </div>
                            <div>
                                <h2 :id="headingId"
                                    class="font-black text-ink text-lg sm:text-xl tracking-tight leading-none mb-1 sm:mb-1.5">
                                    {{ $t('report.reference_panel.title') }}
                                </h2>
                                <div class="flex items-center gap-1.5">
                                    <span class="w-1 h-1 rounded-full bg-brand-ink animate-pulse"></span>
                                    <p class="text-[9px] font-black text-info-ink uppercase tracking-[0.2em]">{{
                                        activeTab === 'peer' ? $t('report.reference_panel.peer_reports') :
                                            $t('report.reference_panel.student_history') }}</p>
                                </div>
                            </div>
                        </div>
                        <button type="button" data-autofocus @click="$emit('close')"
                            class="p-2 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-full transition-all shrink-0 active:scale-90 group"
                            :aria-label="$t('common.close')">
                            <svg xmlns="http://www.w3.org/2000/svg"
                                class="h-5 w-5 sm:h-6 sm:w-6 group-hover:rotate-90 transition-transform duration-300"
                                fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                    d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    <!-- Tabs Bar -->
                    <div class="flex px-4 sm:px-6 gap-6 sm:gap-8 overflow-x-auto no-scrollbar">
                        <button type="button" :aria-pressed="activeTab === 'peer'" @click="switchTab('peer')"
                            class="relative py-3 sm:py-4 text-xs sm:text-sm font-black transition-all whitespace-nowrap group"
                            :class="activeTab === 'peer' ? 'text-info-ink' : 'text-ink-muted hover:text-ink'">
                            {{ $t('report.reference_panel.peer_reports') }}
                            <div v-if="activeTab === 'peer'"
                                class="absolute bottom-0 left-0 right-0 h-0.5 sm:h-1 bg-brand-700 rounded-t-full">
                            </div>
                        </button>
                        <button type="button" :aria-pressed="activeTab === 'history'" @click="switchTab('history')"
                            class="relative py-3 sm:py-4 text-xs sm:text-sm font-black transition-all whitespace-nowrap group"
                            :class="activeTab === 'history' ? 'text-info-ink' : 'text-ink-muted hover:text-ink'">
                            {{ $t('report.reference_panel.student_history') }}
                            <div v-if="activeTab === 'history'"
                                class="absolute bottom-0 left-0 right-0 h-0.5 sm:h-1 bg-brand-700 rounded-t-full">
                            </div>
                        </button>
                    </div>
                </div>

                <!-- Filters Bar -->
                <div
                    class="px-4 py-3 sm:px-6 sm:py-4 bg-surface-raised/40 border-b border-info-ink/50 space-y-3 sm:space-y-4 backdrop-blur-sm relative z-40">
                    <!-- Search -->
                    <button v-if="activeTab === 'history' && focusedHistoryId" type="button"
                        class="cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold text-info-ink hover:bg-info-soft focus-visible:outline-2"
                        @click="viewAllHistory">{{ $t('report.reference_panel.view_all_history') }}</button>
                    <div v-else class="relative group">
                        <input ref="searchInput" v-model="searchQuery" type="text" maxlength="200"
                            :placeholder="$t('report.reference_panel.search_placeholder')"
                            class="w-full pl-10 pr-4 py-2.5 sm:pl-12 sm:py-3.5 bg-surface-raised border border-line-strong rounded-xl sm:rounded-2xl text-xs sm:text-sm font-medium focus:ring-4 focus:ring-brand-ink/10 focus:border-brand-ink shadow-sm transition-all placeholder:text-ink-muted"
                            @keyup.enter="applyFilters"  :aria-label="$t('report.reference_panel.search_placeholder')"/>
                        <svg xmlns="http://www.w3.org/2000/svg"
                            class="h-4 w-4 sm:h-5 sm:w-5 text-ink-muted absolute left-3.5 sm:left-4.5 top-3 sm:top-4 transition-colors group-focus-within:text-info-ink"
                            fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </div>

                    <div v-if="activeTab === 'peer' && lessonChoices?.length">
                        <label v-if="lessonChoices.length > 1" :for="selectorId" class="mb-1 block text-sm font-medium text-ink-muted">
                            {{ $t('report.reference_panel.lesson_selector') }}
                        </label>
                        <select v-if="lessonChoices.length > 1" :id="selectorId" v-model="selectedEntryId"
                            class="min-h-11 w-full rounded-lg border border-line-strong bg-surface-raised px-3 text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-ink">
                            <option v-for="choice in lessonChoices" :key="choice.entryId" :value="choice.entryId">
                                {{ formatChoice(choice) }}
                            </option>
                        </select>
                        <p v-else class="text-sm font-medium text-ink-muted">{{ formatChoice(lessonChoices[0]!) }}</p>
                    </div>

                    <!-- Contextual Filters & Sort -->
                    <div v-if="activeTab === 'peer' || !focusedHistoryId" class="flex flex-wrap gap-2 sm:gap-3">
                        <template v-if="activeTab === 'peer'">
                            <BaseDropdown v-model="filterClassroom" :options="classroomOptions"
                                :placeholder="$t('report.reference_panel.filter_by_classroom')" theme="indigo"
                                class="flex-1 min-w-[140px]" @change="handleClassroomChange" />

                            <BaseDropdown v-model="filterSession" :options="sessionOptions"
                                :placeholder="$t('report.reference_panel.filter_by_session')" theme="indigo"
                                class="flex-1 min-w-[140px]" @change="applyFilters" />
                        </template>

                        <template v-else>
                            <BaseDropdown v-model="filterCourse" :options="courseOptions"
                                :placeholder="$t('report.reference_panel.filter_by_course')" theme="indigo"
                                class="flex-1 min-w-[140px]" @change="applyFilters" />
                        </template>

                        <BaseDropdown v-model="sortBy" :options="sortOptions" theme="indigo" align="auto"
                            class="flex-1 min-w-[120px]" menuWidthClass="w-48" @change="applyFilters" />
                    </div>
                </div>

                <!-- Content List -->
                <div
                    class="flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6 space-y-6 sm:space-y-8 scroll-smooth no-scrollbar">
                    <div v-if="loading" role="status" class="flex flex-col items-center justify-center py-20 sm:py-32 gap-5">
                        <div class="relative">
                            <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-full border-4 border-info-ink/30 animate-pulse">
                            </div>
                            <div
                                class="absolute inset-0 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-t-4 border-brand-ink animate-spin">
                            </div>
                        </div>
                        <span
                            class="text-[10px] sm:text-xs font-black text-info-ink uppercase tracking-widest animate-pulse">{{
                                $t('common.loading') }}</span>
                    </div>

                    <div v-else-if="loadError" role="alert"
                        class="flex flex-col items-center justify-center py-20 sm:py-32 gap-4 text-center bg-danger-soft/60 rounded-[2rem] sm:rounded-[2.5rem] border-2 border-dashed border-danger-ink/30">
                        <p class="text-xs sm:text-sm font-bold text-danger-ink">{{ loadError }}</p>
                        <button type="button" @click="refreshData"
                            class="px-4 py-2 rounded-md bg-brand-700 text-white text-xs sm:text-sm font-medium hover:bg-brand-800 transition-colors">
                            {{ $t('common.refresh') }}
                        </button>
                    </div>

                    <div v-else-if="reports.length === 0"
                        class="flex flex-col items-center justify-center py-20 sm:py-32 text-ink-muted bg-surface-raised/40 rounded-[2rem] sm:rounded-[2.5rem] border-2 border-dashed border-line/60 shadow-inner">
                        <svg class="w-12 h-12 sm:w-16 sm:h-16 mb-4 sm:mb-6 opacity-20" fill="none" stroke="currentColor"
                            viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                                d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <p class="text-xs sm:text-sm font-bold tracking-tight">{{
                            $t(activeTab === 'peer' && !activeLessonId ? 'report.reference_panel.select_lesson' : 'report.reference_panel.no_results') }}</p>
                    </div>

                    <div v-else v-for="report in reports" :key="report.id"
                        class="group bg-surface-raised rounded-[1.5rem] sm:rounded-[2rem] border border-line shadow-sm hover:shadow-2xl hover:border-info-ink/30 transition-all duration-500 overflow-hidden">
                        <!-- Card Header Section -->
                        <div
                            class="px-5 py-4 sm:px-7 sm:py-6 border-b border-line flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 sm:gap-5 bg-gradient-to-br from-surface-raised to-cat-4-soft/20">
                            <div class="flex-1 min-w-0">
                                <h4
                                    class="text-base sm:text-lg font-black text-ink truncate tracking-tight group-hover:text-info-ink transition-colors duration-300">
                                    {{ formatHeader(report) }}
                                </h4>
                                <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-2 sm:mt-2.5">
                                    <div
                                        class="flex items-center gap-1 sm:gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 bg-surface-raised rounded-full border border-line shadow-sm">
                                        <svg class="w-2.5 h-2.5 sm:w-3 sm:h-3 text-brand-ink" fill="none"
                                            stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2-2v12a2 2 0 002 2z" />
                                        </svg>
                                        <span
                                            class="text-[9px] sm:text-[10px] font-black text-ink-muted uppercase tracking-widest">
                                            {{ formatDate(report) }}
                                        </span>
                                    </div>
                                    <span v-if="activeTab === 'history'" class="rounded-full bg-surface-muted px-2 py-0.5 text-xs text-ink-muted">
                                        {{ $t(report.attendance_status === 'present' ? 'report.editor.present' : report.attendance_status === 'absent' ? 'report.editor.absent' : 'report.editor.pending_attendance') }}
                                    </span>
                                    <span v-else-if="referenceCompleted(report)"
                                        class="text-[9px] sm:text-[10px] font-black uppercase tracking-widest bg-brand-soft text-brand-ink px-2 sm:px-3 py-0.5 sm:py-1 rounded-full ring-1 ring-brand-100/50">
                                        {{ $t('report.completed') }}
                                    </span>
                                    <span v-else
                                        class="text-[9px] sm:text-[10px] font-black uppercase tracking-widest bg-danger-soft text-danger-ink px-2 sm:px-3 py-0.5 sm:py-1 rounded-full ring-1 ring-danger-ink/50">
                                        {{ $t('report.incomplete') }}
                                    </span>
                                    <span v-if="activeTab === 'peer' && getReportProgress(report)"
                                        class="text-[9px] sm:text-[10px] font-black uppercase tracking-widest bg-info-soft text-info-ink px-2 sm:px-3 py-0.5 sm:py-1 rounded-full ring-1 ring-info-ink/50">
                                        {{ getReportProgress(report) }}
                                    </span>
                                </div>
                            </div>
                            <button type="button" :disabled="!report.content?.trim()" @click="copyContent(report.content)"
                                class="shrink-0 enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 w-full sm:w-auto px-5 py-2.5 sm:px-6 sm:py-3 bg-neutral-fill text-white rounded-[1rem] sm:rounded-[1.25rem] text-[10px] sm:text-[11px] font-black shadow-lg sm:shadow-xl hover:bg-brand-800 transition-all active:scale-95 flex items-center justify-center gap-2"
                                :title="$t('report.reference_panel.copy_content')">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" class="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none"
                                    viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                                {{ $t('report.reference_panel.copy_content') }}
                            </button>
                        </div>

                        <ul v-if="activeTab === 'history' && report.lesson_entries?.length"
                            class="divide-y divide-line px-5 sm:px-7">
                            <li v-for="entry in report.lesson_entries" :key="entry.id || entry.lesson_id"
                                class="flex flex-wrap items-baseline gap-x-2 gap-y-1 py-2 text-sm text-ink-muted">
                                <span class="font-medium break-words">{{ entry.course_name }} · {{ $t('report.editor.progress_check.lesson', { sequence: entry.lesson_sequence, title: entry.lesson_title }) }}</span>
                                <span v-if="entry.id && entry.id === report.primary_lesson_entry_id">{{ $t('report.editor.lesson_entries.primary_label') }}</span>
                                <span v-if="entry.progress_letter">{{ formatProgress(entry.progress_letter) }}</span>
                                <span>{{ $t(entry.is_completed ? 'report.completed' : 'report.incomplete') }}</span>
                            </li>
                        </ul>
                        <p v-else-if="activeTab === 'history' && (report.progress_letter || report.is_completed)"
                            class="flex flex-wrap gap-2 px-5 py-2 text-sm text-ink-muted sm:px-7">
                            <span v-if="report.progress_letter">{{ formatProgress(report.progress_letter) }}</span>
                            <span>{{ $t(report.is_completed ? 'report.completed' : 'report.incomplete') }}</span>
                        </p>

                        <!-- Notes Sections (Conditional) -->
                        <div v-if="!report.is_linked_lesson_entry"
                            class="px-5 py-3 sm:px-7 sm:py-5 bg-surface/40 border-b border-line/60 space-y-3 sm:space-y-4">
                            <!-- Contact Notes -->
                            <div v-if="report.contact_notes || report.contact_notes_document"
                                class="flex flex-col gap-1.5 sm:gap-2 relative group/note transition-all duration-300"
                                :class="shouldShowToggle(report.contact_notes, 'notes') ? (isExpanded(report.id, 'contact') ? 'pb-7 sm:pb-8' : 'pb-5 sm:pb-6') : ''">
                                <div class="flex gap-3 sm:gap-4">
                                    <div
                                        class="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-warning-soft flex items-center justify-center border border-warning-ink/50 text-[10px] sm:text-xs">
                                        📞
                                    </div>
                                    <div class="flex-1">
                                        <span
                                            class="text-[12px] sm:text-[13px] font-black text-warning-ink uppercase tracking-widest block mb-0.5 sm:mb-1">
                                            {{ $t('report.reference_panel.contact') }}
                                        </span>
                                        <RichTextViewer class="text-[13px] sm:text-[14px] text-ink-muted font-medium leading-relaxed"
                                            :content="report.contact_notes_document || report.contact_notes"
                                            preset="notes"
                                            :class="(shouldShowToggle(report.contact_notes, 'notes') && !isExpanded(report.id, 'contact')) ? 'line-clamp-2' : ''">
                                        </RichTextViewer>
                                    </div>
                                </div>
                                <!-- Toggle for Contact -->
                                <div v-if="shouldShowToggle(report.contact_notes, 'notes')"
                                    class="absolute bottom-0 right-0">
                                    <button @click="toggleExpanded(report.id, 'contact')"
                                        class="text-[8px] sm:text-[9px] font-black text-warning-ink hover:bg-warning-soft flex items-center gap-1 sm:gap-1.5 bg-surface-raised px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl border border-warning-ink/30 shadow-sm transition-all active:scale-95">
                                        {{ isExpanded(report.id, 'contact') ? $t('common.show_less') :
                                            $t('common.show_more') }}
                                        <svg class="w-2 sm:w-2.5 h-2 sm:h-2.5 transition-transform duration-300"
                                            :class="isExpanded(report.id, 'contact') ? 'rotate-180' : ''" fill="none"
                                            stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                                d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>
                                </div>
                            </div>

                            <!-- Class Notes -->
                            <div v-if="report.class_notes || report.class_notes_document"
                                class="flex flex-col gap-1.5 sm:gap-2 relative group/note transition-all duration-300"
                                :class="shouldShowToggle(report.class_notes, 'notes') ? (isExpanded(report.id, 'class') ? 'pb-7 sm:pb-8' : 'pb-5 sm:pb-6') : ''">
                                <div class="flex gap-3 sm:gap-4">
                                    <div
                                        class="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-info-soft flex items-center justify-center border border-info-ink/50 text-[10px] sm:text-xs">
                                        📝
                                    </div>
                                    <div class="flex-1">
                                        <span
                                            class="text-[12px] sm:text-[13px] font-black text-info-ink uppercase tracking-widest block mb-0.5 sm:mb-1">
                                            {{ $t('report.reference_panel.class_notes') }}
                                        </span>
                                        <RichTextViewer class="text-[13px] sm:text-[14px] text-ink-muted font-medium leading-relaxed"
                                            :content="report.class_notes_document || report.class_notes"
                                            preset="notes"
                                            :class="(shouldShowToggle(report.class_notes, 'notes') && !isExpanded(report.id, 'class')) ? 'line-clamp-2' : ''">
                                        </RichTextViewer>
                                    </div>
                                </div>
                                <!-- Toggle for Class -->
                                <div v-if="shouldShowToggle(report.class_notes, 'notes')"
                                    class="absolute bottom-0 right-0">
                                    <button @click="toggleExpanded(report.id, 'class')"
                                        class="text-[10px] sm:text-[11px] font-black text-info-ink hover:bg-info-soft flex items-center gap-1 sm:gap-1.5 bg-surface-raised px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl border border-info-ink/30 shadow-sm transition-all active:scale-95">
                                        {{ isExpanded(report.id, 'class') ? $t('common.show_less') :
                                            $t('common.show_more') }}
                                        <svg class="w-2 sm:w-2.5 h-2 sm:h-2.5 transition-transform duration-300"
                                            :class="isExpanded(report.id, 'class') ? 'rotate-180' : ''" fill="none"
                                            stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                                d="M19 9l-7 7-7-7" />
                                        </svg>
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- Main Content Section -->
                        <div class="p-5 sm:p-7 bg-surface-raised relative">
                            <RichTextViewer class="text-[14px] sm:text-[15px] text-ink-muted font-medium leading-relaxed transition-all duration-500"
                                :content="report.content_document || report.content" preset="report"
                                :class="shouldShowToggle(report.content, 'content') ? (isExpanded(report.id, 'content') ? 'pb-14 sm:pb-16' : 'line-clamp-[10] sm:line-clamp-[12] max-h-[350px] sm:max-h-[420px] overflow-hidden pb-20 sm:pb-24') : ''">
                            </RichTextViewer>

                            <!-- Toggle for Content -->
                            <div v-if="shouldShowToggle(report.content, 'content')"
                                :class="isExpanded(report.id, 'content') ? 'mt-6 sm:mt-8 flex justify-center' : 'absolute bottom-0 left-0 right-0 p-6 sm:p-8 flex justify-center bg-gradient-to-t from-surface-raised via-surface-raised/98 to-transparent pt-16 sm:pt-24'">
                                <button @click="toggleExpanded(report.id, 'content')"
                                    class="px-6 py-2.5 sm:px-7 sm:py-3 bg-surface border border-line rounded-[1rem] sm:rounded-[1.25rem] shadow-sm text-[10px] sm:text-[11px] font-black text-ink-muted hover:bg-neutral-fill-hover hover:text-white hover:border-neutral-fill transition-all duration-300 active:scale-95 flex items-center gap-2 sm:gap-2.5">
                                    {{ isExpanded(report.id, 'content') ? $t('common.show_less') :
                                        $t('common.show_more') }}
                                    <svg class="w-3.5 h-3.5 sm:w-4 h-4 transition-transform duration-300"
                                        :class="isExpanded(report.id, 'content') ? 'rotate-180' : ''" fill="none"
                                        stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"
                                            d="M19 9l-7 7-7-7" />
                                    </svg>
                                </button>
                            </div>

                            <!-- Micro-ID -->
                            <div
                                class="absolute bottom-2 right-4 text-[9px] sm:text-[10px] font-black text-line opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none tracking-widest select-none">
                                REF#{{ report.id.substring(0, 8).toUpperCase() }}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Footer / Pagination Section -->
                <div
                    class="shrink-0 px-4 py-3 sm:px-6 sm:py-5 border-t border-info-ink/50 bg-surface-raised/90 backdrop-blur-md flex flex-col gap-3 sm:gap-4 shadow-[0_-20px_50px_rgba(0,0,0,0.04)] relative z-40">
                    <div class="flex items-center justify-between gap-3">
                        <div
                            class="bg-surface p-1 rounded-lg sm:rounded-xl border border-line flex-1 min-w-0 flex items-center gap-2">
                            <span
                                class="text-[10px] sm:text-[12px] font-black text-ink-muted uppercase tracking-widest pl-2 truncate">
                                {{ $t('report.reference_panel.items_per_page') }}
                            </span>
                            <BaseDropdown v-model="pageSize" :options="pageSizeOptions" theme="indigo"
                                widthClass="w-16 sm:w-20" menuWidthClass="w-24 sm:w-32"
                                @change="handlePageSizeChange" />
                        </div>
                        <div
                            class="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 sm:py-2 bg-info-soft/50 rounded-lg sm:rounded-xl border border-info-ink/50 shrink-0">
                            <span
                                class="text-[10px] sm:text-[12px] font-black text-info-ink uppercase tracking-widest">{{
                                    $t('report.reference_panel.total') }}</span>
                            <span class="text-info-ink font-black text-[10px] sm:text-xs">{{ totalCount }}</span>
                        </div>
                    </div>

                    <div v-if="totalCount > pageSize"
                        class="flex items-center justify-between bg-surface-raised rounded-xl sm:rounded-[1.5rem] p-1 sm:p-1.5 border border-info-ink/30 shadow-sm">
                        <button type="button" :aria-label="$t('common.previous')" @click="prevPage" :disabled="currentPage === 1 || loading"
                            class="p-2 sm:p-3 text-ink-muted hover:text-info-ink hover:bg-info-soft rounded-lg sm:rounded-2xl disabled:opacity-30 disabled:hover:bg-transparent transition-all active:scale-90">
                            <svg class="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                    d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <div class="text-[10px] sm:text-[12px] font-black text-ink tracking-tighter uppercase">
                            {{ $t('report.reference_panel.page') }} <span
                                class="text-info-ink text-base sm:text-lg mx-0.5 sm:mx-1">{{
                                    currentPage }}</span> <span class="text-ink-muted mx-0.5 sm:mx-1">/</span> {{ totalPages
                                }}
                        </div>
                        <button type="button" :aria-label="$t('common.next')" @click="nextPage" :disabled="currentPage === totalPages || loading"
                            class="p-2 sm:p-3 text-ink-muted hover:text-info-ink hover:bg-info-soft rounded-lg sm:rounded-2xl disabled:opacity-30 disabled:hover:bg-transparent transition-all active:scale-90">
                            <svg class="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                    d="M9 5l7 7-7 7" />
                            </svg>
                        </button>
                    </div>

                    <!-- Secondary Close Button (Mobile Only) -->
                    <button type="button" @click="$emit('close')"
                        class="sm:hidden w-full py-3.5 bg-neutral-fill text-white rounded-xl font-black text-xs hover:bg-brand-800 shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3"
                                d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        {{ $t('common.close') }}
                    </button>
                </div>
            </div>
    </AppDialog>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, useId } from 'vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { ClassroomService } from '@/services/classroom/ClassroomService'
import { AggregateService } from '@/services/api/AggregateService'
import { SessionService } from '@/services/session/SessionService'
import { useI18n } from 'vue-i18n'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import RichTextViewer from '@/components/text-editor/RichTextViewer.vue'
import { useFeedback } from '@/composables/useFeedback'
import { DateUtils } from '@/utils/dateUtils'
import { ReportQueryService } from '@/services/report/ReportQueryService'

const { t, locale } = useI18n()
const { reportError } = useFeedback()

// Computed Options for BaseDropdown
const classroomOptions = computed(() => [
    { label: t('report.reference_panel.filter_by_classroom'), value: '' },
    ...classrooms.value.map(c => ({ label: c.name, value: c.id }))
])

const sessionOptions = computed(() => [
    { label: t('report.reference_panel.filter_by_session'), value: '' },
    ...filteredSessions.value.map(s => ({ label: s.name, value: s.id }))
])

const courseOptions = computed(() => [
    { label: t('report.reference_panel.filter_by_course'), value: '' },
    ...courses.value.map(c => ({ label: c.display_name || c.subject, value: c.id }))
])

const sortOptions = computed(() => [
    { label: t('report.reference_panel.newest'), value: 'desc' },
    { label: t('report.reference_panel.oldest'), value: 'asc' }
])

const pageSizeOptions = [
    { label: '10', value: 10 },
    { label: '20', value: 20 },
    { label: '50', value: 50 }
]

type ReferenceChoice = { entryId: string; lessonId: string; courseName: string; sequence?: number; title?: string }
const props = defineProps<{
    show: boolean
    lessonChoices?: ReferenceChoice[]
    primaryEntryId?: string | null
    studentId?: string
    currentReportId?: string
    focusedReportId?: string
}>()

const emit = defineEmits(['close', 'copy'])

const activeTab = ref<'peer' | 'history'>('peer')
const focusedHistoryId = ref<string>()
const searchInput = ref<HTMLInputElement | null>(null)
const headingId = useId()
const selectorId = useId()
const selectedEntryId = ref('')
const activeLessonId = computed(() => props.lessonChoices?.find(choice => choice.entryId === selectedEntryId.value)?.lessonId)
function defaultEntryId() {
    return props.lessonChoices?.find(choice => choice.entryId === props.primaryEntryId)?.entryId
        ?? props.lessonChoices?.[0]?.entryId ?? ''
}
function formatChoice(choice: ReferenceChoice) {
    const lesson = choice.sequence == null
        ? choice.title || t('report.editor.lesson_label')
        : t('report.editor.progress_check.lesson', { sequence: choice.sequence, title: choice.title || '' })
    const label = `${choice.courseName || t('common.unknown_course')} · ${lesson}`
    return choice.entryId === props.primaryEntryId ? `${label} · ${t('report.editor.lesson_entries.primary_label')}` : label
}
const searchQuery = ref('')
const loading = ref(false)
const loadError = ref<string | null>(null)

// Data State
const reports = ref<any[]>([])
const totalCount = ref(0)
const currentPage = ref(1)
const pageSize = ref(10)

// Filters State
const filterClassroom = ref('')
const filterSession = ref('')
const filterCourse = ref('')
const sortBy = ref<'asc' | 'desc'>('desc')

// Expansion State
const expandedStates = ref<Record<string, boolean>>({})

function toggleExpanded(reportId: string, field: string = 'all') {
    const key = `${reportId}-${field}`
    expandedStates.value[key] = !expandedStates.value[key]
}

function isExpanded(reportId: string, field: string = 'all') {
    return expandedStates.value[`${reportId}-${field}`] || false
}

function shouldShowToggle(content: string | null | undefined, type: 'notes' | 'content'): boolean {
    if (!content) return false
    const lines = content.split('\n').length
    if (type === 'notes' && lines > 3) return true
    if (type === 'content' && lines > 12) return true
    if (type === 'notes' && content.length > 100) return true
    if (type === 'content' && content.length > 400) return true
    return false
}

// Lookups
const classrooms = ref<any[]>([])
const allSessions = ref<any[]>([])
const courses = ref<any[]>([])

const totalPages = computed(() => Math.max(1, Math.ceil(totalCount.value / pageSize.value)))

const filteredSessions = computed(() => {
    if (!filterClassroom.value) return allSessions.value
    return allSessions.value.filter(s => s.classroom_id === filterClassroom.value)
})

// Lifecycle
let filterOptions: Promise<void> | null = null
/** Loads the filter options the first time the panel is shown; a failure is retried the next time. */
function ensureFilterOptions() {
    filterOptions ??= loadFilterOptions().catch(e => {
        filterOptions = null
        console.error('Failed to load filters:', e)
        reportError(e)
    })
}
watch(() => props.show, isOpen => {
    if (isOpen) ensureFilterOptions()
}, { immediate: true })

let refreshRequestId = 0
watch(() => [props.show, props.focusedReportId] as const, ([isOpen, reportId]) => {
    if (!isOpen) {
        refreshRequestId++
        return
    }
    focusedHistoryId.value = reportId
    activeTab.value = reportId ? 'history' : 'peer'
    selectedEntryId.value = defaultEntryId()
    currentPage.value = 1
}, { immediate: true })

watch(() => props.lessonChoices, () => {
    if (!props.lessonChoices?.some(choice => choice.entryId === selectedEntryId.value)) selectedEntryId.value = defaultEntryId()
})

watch(() => [props.show, activeTab.value, activeLessonId.value, focusedHistoryId.value, props.studentId, props.currentReportId] as const, ([open]) => {
    if (!open) return
    currentPage.value = 1
    void refreshData()
}, { immediate: true, flush: 'post' })

// Tab handling
function switchTab(tab: 'peer' | 'history') {
    if (activeTab.value === tab) return
    activeTab.value = tab
    currentPage.value = 1
}

async function viewAllHistory() {
    focusedHistoryId.value = undefined
    await nextTick()
    searchInput.value?.focus()
}

async function loadFilterOptions() {
    const crsP = CourseCatalogService.getCourseOptions(1, 1000)
    const sessionsP = SessionService.getAllClassSessionOptions()

    // Try aggregate for classrooms first
    try {
        const [crs, agg, sessions] = await Promise.all([crsP, AggregateService.getAllClassroomsOverview(''), sessionsP])
        courses.value = crs.data
        classrooms.value = (agg.classrooms || []).map((d: any) => d)
        allSessions.value = sessions.data
    } catch (e) {
        const [crs, cls, sessions] = await Promise.all([crsP, ClassroomService.getAllClassrooms(), sessionsP])
        courses.value = crs.data
        classrooms.value = cls.data
        allSessions.value = sessions.data
    }
}

async function refreshData() {
    if (!props.show) return
    const requestId = ++refreshRequestId

    loading.value = true
    loadError.value = null
    reports.value = []
    totalCount.value = 0
    try {
        const commonParams = {
            excludeReportId: props.currentReportId,
            page: currentPage.value,
            pageSize: pageSize.value,
            sortBy: sortBy.value,
            search: searchQuery.value.trim() || undefined,
        }
        const res = activeTab.value === 'peer'
            ? (activeLessonId.value && await ReportQueryService.getReportsByLesson(activeLessonId.value, {
                ...commonParams, classroomId: filterClassroom.value, sessionId: filterSession.value,
            }))
            : (props.studentId && await ReportQueryService.getStudentReferenceHistory(props.studentId, {
                ...commonParams,
                ...(focusedHistoryId.value
                    ? { reportId: focusedHistoryId.value, search: undefined }
                    : { courseId: filterCourse.value || undefined }),
            }))
        if (requestId === refreshRequestId && res) {
            reports.value = res.data
            totalCount.value = res.count
        }
    } catch (e) {
        if (requestId !== refreshRequestId) return
        console.error('Failed to load reports:', e)
        reports.value = []
        totalCount.value = 0
        loadError.value = t('report.reference_panel.load_error')
        reportError(e)
    } finally {
        if (requestId === refreshRequestId) loading.value = false
    }
}

function handleClassroomChange() {
    filterSession.value = ''
    applyFilters()
}

function applyFilters() {
    currentPage.value = 1
    void refreshData()
}

function handlePageSizeChange() {
    currentPage.value = 1
    void refreshData()
}

function prevPage() {
    if (currentPage.value > 1) {
        currentPage.value--
        void refreshData()
    }
}

function nextPage() {
    if (currentPage.value < totalPages.value) {
        currentPage.value++
        void refreshData()
    }
}

function formatDate(report: any) {
    const occurrence = Array.isArray(report.class_occurrences) ? report.class_occurrences[0] : report.class_occurrences
    // occurrence_date is a calendar day; new Date('YYYY-MM-DD') would parse it as UTC midnight.
    const date = occurrence?.occurrence_date
        ? DateUtils.parseLocalDate(occurrence.occurrence_date)
        : report.occurrence_date ? DateUtils.parseLocalDate(report.occurrence_date)
            : report.updated_at ? new Date(report.updated_at) : undefined
    return date ? date.toLocaleDateString(locale.value) : '-'
}

function formatProgress(value: string | null | undefined) {
    return value?.startsWith('-') ? t('report.editor.progress_to', { end: value.slice(1) }) : value || ''
}

function getReportProgress(report: any) {
    if (activeTab.value === 'peer' && report.lesson_entries?.length) {
        return [...new Set<string>(report.lesson_entries.map((entry: { progress_letter?: string }) => formatProgress(entry.progress_letter)).filter(Boolean))].join(' · ')
    }
    if (report.progress_letter) return formatProgress(report.progress_letter)
    if (report.progress_start && report.progress_end) {
        return `${report.progress_start}-${report.progress_end}`
    }
    return report.progress_start || report.progress_end || ''
}

function referenceCompleted(report: any) {
    if (activeTab.value === 'peer' && report.lesson_entries?.length) {
        return report.lesson_entries.every((entry: { is_completed: boolean }) => entry.is_completed)
    }
    return report.is_completed
}

function formatHeader(report: any) {
    if (activeTab.value === 'peer') {
        const s = report.enrollments?.students
        return s?.name || t('common.unknown_student')
    } else {
        if (report.lesson_entries?.length) return report.course_name || report.lesson_entries[0].course_name
        const course = report.enrollments?.courses
        const lesson = report.lessons

        let courseName = t('common.unknown_course')
        if (course) {
            courseName = course.display_name || course.subject || report.course_name || courseName
        } else if (report.course_name) {
            courseName = report.course_name
        }

        const lessonInfo = lesson
            ? `#${lesson.sequence} ${lesson.title}`
            : report.lesson_title ? `#${report.lesson_sequence} ${report.lesson_title}` : ''
        return `${courseName} ${lessonInfo}`.trim()
    }
}

function copyContent(content: string) {
    emit('copy', content)
}
</script>
