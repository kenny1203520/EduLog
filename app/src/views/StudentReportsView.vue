<template>
    <div class="student-reports-view max-w-7xl mx-auto" :class="panel ? 'p-3' : 'p-6'">
        <!-- In the extension side panel only the lesson switcher and the editor are shown. -->
        <!-- Header with Back Button and Actions -->
        <div v-if="!panel" class="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
                <button @click="router.back()"
                    class="mb-4 text-ink-muted hover:text-brand-ink font-medium flex items-center gap-2 transition cursor-pointer">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                    </svg>
                    {{ $t('common.back') }}
                </button>
                <h1 class="text-2xl font-bold text-ink">
                    <span v-if="enrollmentInfo">{{ enrollmentInfo.studentName }} - {{ enrollmentInfo.courseDisplay }}</span>
                    <span v-else>{{ $t('report.list_title') }}</span>
                </h1>
            </div>

            <div v-if="safeExternalHref(enrollmentInfo?.externalLink)" class="flex items-center">
                <a :href="safeExternalHref(enrollmentInfo?.externalLink) || undefined"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-2 px-4 py-2.5 bg-surface-raised border border-info-ink/30 text-info-ink text-sm font-black uppercase tracking-widest rounded-xl hover:bg-info-soft hover:border-info-ink/30 transition-all shadow-sm cursor-pointer active:scale-95">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-4 h-4">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
                    </svg>
                    {{ $t("student.internal_courses.external_overview") }}
                </a>
            </div>
        </div>

        <!-- Incomplete Reports Module -->
        <div v-if="incompleteReports.length > 0 && !loading && !panel"
            class="mb-6 bg-warning-soft border border-warning-ink/30 rounded-2xl overflow-hidden shadow-sm duration-500">
            <button @click="showIncompleteModule = !showIncompleteModule"
                class="w-full flex items-center justify-between p-4 bg-warning-soft/50 hover:bg-warning-soft transition cursor-pointer">
                <div class="flex items-center gap-4">
                    <div
                        class="w-10 h-10 rounded-full bg-warning-soft text-warning-ink flex items-center justify-center shadow-inner">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <div class="text-left">
                        <h3 class="font-bold text-warning-ink text-lg">{{ $t('report.incomplete_reports_title') }}</h3>
                        <p class="text-sm text-warning-ink font-medium">
                            {{ $t('report.incomplete_reports_desc', { count: incompleteReports.length }) }}
                        </p>
                    </div>
                </div>
                <div class="bg-surface-raised/50 p-2 rounded-full text-warning-ink transition-transform duration-300"
                    :class="{ 'rotate-180': showIncompleteModule }">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fill-rule="evenodd"
                            d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                            clip-rule="evenodd" />
                    </svg>
                </div>
            </button>

            <div v-if="showIncompleteModule" class="divide-y divide-warning-ink/30 bg-surface-raised/50 backdrop-blur-sm">
                <button type="button" v-for="item in incompleteReports" :key="item.id" @click="handleIncompleteClick(item)"
                    class="w-full text-left p-4 hover:bg-warning-soft focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-700 transition cursor-pointer flex items-center justify-between group">
                    <span class="flex items-center gap-6">
                        <!-- Date Box -->
                        <span
                            class="flex flex-col items-center w-16 shrink-0 bg-surface-raised rounded-lg p-2 border border-warning-ink/30 shadow-sm">
                            <span class="block text-xs font-bold text-ink-muted uppercase">{{ formatWeekday(item.date)
                            }}</span>
                            <span class="block text-lg font-black text-ink">{{ formatDayOfMonth(item.date) }}</span>
                            <span class="block text-[10px] font-bold text-brand-ink truncate w-full text-center"
                                v-if="item.startTime">{{ item.startTime.slice(0, 5) }}</span>
                        </span>

                        <span>
                            <span class="block text-xs text-ink-muted font-bold mb-1">{{ $t('common.version') }}: {{
                                item.version }}</span>
                            <span class="flex flex-wrap gap-2">
                                <span v-if="item.missingContent"
                                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-danger-soft text-danger-ink border border-danger-ink/30">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20"
                                        fill="currentColor">
                                        <path fill-rule="evenodd"
                                            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                                            clip-rule="evenodd" />
                                    </svg>
                                    {{ $t('report.missing_content') }}
                                </span>
                                <span v-if="item.missingLesson"
                                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-warning-soft text-warning-ink border border-warning-ink/30">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 20 20"
                                        fill="currentColor">
                                        <path
                                            d="M9 4.804A7.968 7.968 0 005.5 4c-1.255 0-2.443.29-3.5.804v10A7.969 7.969 0 015.5 14c1.669 0 3.218.51 4.5 1.385A7.962 7.962 0 0114.5 14c1.255 0 2.443.29 3.5.804v-10A7.968 7.968 0 0014.5 4c-1.255 0-2.443.29-3.5.804V12a1 1 0 11-2 0V4.804z" />
                                    </svg>
                                    {{ $t('report.missing_unit') }}
                                </span>
                            </span>
                        </span>
                    </span>

                    <!-- Action Arrow -->
                    <span
                        class="w-10 h-10 rounded-full bg-surface-raised border border-warning-ink/30 flex items-center justify-center text-warning-ink group-hover:bg-warning-fill-hover group-hover:text-white group-hover:border-warning-fill transition-all shadow-sm">
                        <svg xmlns="http://www.w3.org/2000/svg"
                            class="h-5 w-5 transform group-hover:translate-x-0.5 transition-transform" fill="none"
                            viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
                        </svg>
                    </span>
                </button>
            </div>
        </div>
        <div v-if="!panel" class="flex justify-between items-end mb-4">
            <!-- Sort Control (List View Only) -->
            <div v-if="viewMode === 'list'" class="mb-1 flex flex-wrap items-center gap-2">
                <button @click="toggleSort"
                    class="flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-ink-muted bg-surface-raised border border-line rounded-lg hover:bg-surface transition shadow-sm">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 text-ink-muted" fill="none"
                        viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                    </svg>
                    <span>{{ sortOrder === 'asc' ? $t('common.sort_asc') || 'Oldest First' : $t('common.sort_desc') ||
                        'Newest First' }}</span>
                </button>
                <button @click="hideScheduledReports = !hideScheduledReports"
                    type="button"
                    :aria-pressed="hideScheduledReports"
                    class="flex items-center gap-2 px-3 py-1.5 text-sm font-medium border rounded-lg transition shadow-sm"
                    :class="hideScheduledReports
                        ? 'bg-brand-soft text-brand-ink border-brand-200 hover:bg-brand-muted'
                        : 'bg-surface-raised text-ink-muted border-line hover:bg-surface'">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M3 4a1 1 0 011-1h16a1 1 0 01.8 1.6L15 12.333V19a1 1 0 01-.553.894l-4 2A1 1 0 019 21v-8.667L3.2 4.6A1 1 0 013 4z" />
                    </svg>
                    <span>{{ $t('report.hide_scheduled_reports') }}</span>
                </button>
                <button type="button" data-testid="report-list-select-toggle"
                    @click="selection.active.value ? selection.exit() : selection.start()"
                    :aria-pressed="selection.active.value"
                    :disabled="!selection.active.value && selection.deletableIds.value.length === 0"
                    class="flex items-center gap-2 px-3 py-1.5 text-sm font-medium border rounded-lg transition shadow-sm cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                    :class="selection.active.value
                        ? 'bg-brand-soft text-brand-ink border-brand-200 hover:bg-brand-muted'
                        : 'bg-surface-raised text-ink-muted border-line hover:bg-surface'">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                        stroke="currentColor" aria-hidden="true">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M9 12l2 2 4-4M7 3h10a4 4 0 014 4v10a4 4 0 01-4 4H7a4 4 0 01-4-4V7a4 4 0 014-4z" />
                    </svg>
                    <span>{{ selection.active.value ? $t('report.list_selection.done') : $t('report.list_selection.select') }}</span>
                </button>
            </div>
            <div v-else></div>

            <!-- View Toggle -->
            <div class="bg-surface-muted p-1 rounded-lg inline-flex">
                <button @click="viewMode = 'calendar'"
                    class="px-4 py-2 rounded-md text-sm font-medium transition-colors"
                    :class="viewMode === 'calendar' ? 'bg-surface-raised text-brand-ink shadow-sm' : 'text-ink-muted hover:text-ink-muted'">
                    <div class="flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {{ $t('common.calendar') || 'Calendar' }}
                    </div>
                </button>
                <button @click="switchToListView" class="px-4 py-2 rounded-md text-sm font-medium transition-colors"
                    :class="viewMode === 'list' ? 'bg-surface-raised text-brand-ink shadow-sm' : 'text-ink-muted hover:text-ink-muted'">
                    <div class="flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                            stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                        </svg>
                        {{ $t('common.list') || 'List' }}
                    </div>
                </button>
            </div>
        </div>

        <div v-if="loading"
            class="flex flex-col items-center justify-center py-20 text-ink-muted bg-surface-raised rounded-2xl shadow-sm border border-line">
            <svg class="animate-spin h-10 w-10 mb-4 text-brand-ink" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <p class="font-medium">{{ $t('report.loading_full') }}</p>
        </div>

        <div v-else-if="loadError"
            class="flex flex-col items-center justify-center py-20 text-center bg-surface-raised rounded-2xl shadow-sm border border-danger-ink/30">
            <p class="font-black text-danger-ink mb-4">{{ loadError }}</p>
            <button type="button" @click="loadOccurrences"
                class="px-4 py-2 rounded-md bg-brand-700 text-white text-sm font-medium hover:bg-brand-800 transition-colors">
                {{ $t('common.refresh') }}
            </button>
        </div>

        <!-- LIST VIEW -->
        <div v-else-if="viewMode === 'list' && !panel"
            class="bg-surface-raised rounded-2xl shadow-sm border border-line overflow-clip">
            <div v-if="listLoading" class="p-12 flex justify-center">
                <svg class="animate-spin h-8 w-8 text-brand-ink" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
            </div>
            <div v-else-if="allReportDisplay.length === 0" class="p-12 text-center text-ink-muted">
                {{ hideScheduledReports
                    ? $t('report.no_reports_match_filter')
                    : $t('report.no_reports_available') }}
            </div>
            <div v-else class="divide-y divide-line">
                <div v-for="displayReport in allReportDisplay" :key="displayReport.id ?? `occurrence:${displayReport.occurrenceId}`"
                    class="p-6 flex flex-col md:flex-row gap-4 md:gap-6 group relative transition-colors"
                    :class="{
                        'bg-surface/50 opacity-80': !displayReport.id,
                        'bg-brand-soft hover:bg-brand-soft': selection.active.value && displayReport.id && selection.isSelected(displayReport.id),
                        'hover:bg-surface cursor-pointer': !selection.active.value || selection.isDeletable(displayReport),
                        'cursor-default': selection.active.value && !selection.isDeletable(displayReport)
                    }"
                    :data-testid="displayReport.unscheduledId ? 'unscheduled-report-row' : 'report-row'"
                    @click="handleListRowClick(displayReport)">

                    <!-- Selection checkbox (selection mode, existing reports only) -->
                    <div v-if="selection.active.value" class="shrink-0 flex md:self-center">
                        <input v-if="selection.isDeletable(displayReport)" type="checkbox"
                            data-testid="report-select-checkbox"
                            :checked="selection.isSelected(displayReport.id)"
                            :aria-label="$t('report.list_selection.checkbox_label', { date: formatDate(displayReport.date), lesson: displayReport.lessonTitle || '-' })"
                            @click.stop
                            @change="selection.toggle(displayReport.id)"
                            class="h-5 w-5 cursor-pointer rounded border-line accent-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" />
                        <span v-else class="h-5 w-5" aria-hidden="true"></span>
                    </div>

                    <!-- Placeholder Indicator -->
                    <div v-if="!displayReport.id"
                        class="absolute top-2 right-2 text-[10px] font-bold text-ink-muted border border-line px-1 rounded uppercase tracking-tighter">
                        {{ $t('attendance.scheduled') }}
                    </div>

                    <!-- Left: Date -->
                    <div
                        class="w-full md:w-24 shrink-0 flex flex-row md:flex-col items-center md:items-center justify-between md:justify-start gap-2">
                        <div class="flex items-center gap-2 md:flex-col md:gap-0">
                            <div class="text-sm font-bold text-ink">{{ formatDate(displayReport.date) }}</div>
                            <div class="text-[10px] text-ink-muted uppercase md:mt-1">{{
                                formatWeekday(displayReport.date) }}
                            </div>
                        </div>
                        <div class="flex items-center gap-2 md:flex-col md:gap-0">
                            <div class="text-xs font-bold text-brand-ink md:mt-0.5">{{
                                displayReport.startTime.slice(0, 5) }}
                            </div>
                            <div class="px-2 py-1 rounded text-xs font-medium md:mt-2"
                                :class="getStatusColor(displayReport.status)">
                                {{ $t(`attendance.${displayReport.status}`) }}
                            </div>
                        </div>
                    </div>

                    <!-- Middle: Content -->
                    <div class="flex-1 space-y-3">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-2">
                                <h3 class="font-bold text-ink flex items-center gap-2">
                                    {{ $t('report.lesson_label') }}: {{ displayReport.lessonTitle || '-' }}
                                    <span v-if="displayReport.isCompleted" class="text-brand-ink"
                                        :title="$t('report.completed')">
                                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20"
                                            fill="currentColor">
                                            <path fill-rule="evenodd"
                                                d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                                                clip-rule="evenodd" />
                                        </svg>
                                    </span>
                                </h3>
                                <span v-if="displayReport.progressDisplay"
                                    class="text-xs font-mono bg-surface-muted px-2 py-0.5 rounded text-ink-muted">
                                    {{ displayReport.progressDisplay }}
                                </span>
                                <span v-if="displayReport.unscheduledId" :title="$t('report.unscheduled.badge_hint')"
                                    class="inline-flex items-center rounded-md border border-info-ink/30 bg-info-soft px-2 py-0.5 text-xs font-bold text-info-ink">
                                    {{ $t('report.unscheduled.badge') }}
                                    <span class="sr-only">{{ $t('report.unscheduled.badge_hint') }}</span>
                                </span>
                                <PlacementBadge v-if="displayReport.id && reportPlacements.get(displayReport.id)"
                                    :placement="reportPlacements.get(displayReport.id)!.placement"
                                    :class-name="reportPlacements.get(displayReport.id)!.class_session_name" />
                            </div>
                            <div class="flex shrink-0 items-center gap-2">
                                <div class="text-xs text-ink-muted font-mono">{{ $t('common.version') }}: {{ displayReport.version }}</div>
                                <button v-if="!selection.active.value && selection.isDeletable(displayReport)" type="button"
                                    data-testid="report-row-delete"
                                    :aria-label="$t('report.list_selection.delete_one_label', { date: formatDate(displayReport.date) })"
                                    :title="$t('report.list_selection.delete_one')"
                                    @click.stop="requestDelete([displayReport.id])"
                                    class="-my-2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-ink">
                                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                                        stroke="currentColor" aria-hidden="true">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <!-- Main Content Summary -->
                        <div class="text-sm text-ink-muted line-clamp-3">
                            <span class="font-semibold text-ink-muted">{{ $t('report.learning_content') }}:</span>
                            {{ displayReport.content || $t('common.none') }}
                        </div>

                        <a v-if="safeExternalHref(displayReport.externalLink)" :href="safeExternalHref(displayReport.externalLink) || undefined" target="_blank" rel="noopener noreferrer" @click.stop
                            class="inline-flex w-fit items-center gap-2 rounded-lg border border-info-ink/30 bg-info-soft px-3 py-2 text-xs font-bold text-info-ink hover:bg-info-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-info-ink">
                            {{ $t('report.editor.view_report_link') }}
                        </a>
                        <SourceReportLink :identity="displayReport.sourceIdentity" />

                        <!-- Notes Summary -->
                        <div v-if="displayReport.classNotes"
                            class="text-xs text-ink-muted italic bg-warning-soft p-2 rounded border border-warning-ink/30">
                            <span class="font-bold text-warning-ink not-italic">{{ $t('student.notes') }}:</span> {{
                                displayReport.classNotes }}
                        </div>

                        <!-- Contact Notes Summary -->
                        <div v-if="displayReport.contactNotes"
                            class="text-xs text-ink-muted italic bg-info-soft p-2 rounded border border-info-ink/30">
                            <span class="font-bold text-info-ink not-italic">{{ $t('report.contact_notes') ||
                                $t('report.contact_book') || 'Contact' }}:</span> {{
                                    displayReport.contactNotes }}
                        </div>
                    </div>

                    <!-- Right: Ratings -->
                    <div
                        class="w-full md:w-48 shrink-0 border-l-0 md:border-l pl-0 md:pl-6 pt-4 md:pt-0 border-t md:border-t-0 border-line space-y-4 flex flex-col justify-center">
                        <div>
                            <div class="text-xs text-ink-muted mb-1 flex justify-between">
                                <span>{{ $t('report.participation') }}</span>
                                <span class="font-bold text-ink">{{ displayReport.classParticipation && displayReport.classParticipation > 0 ? displayReport.classParticipation : $t('report.editor.unrated') }}</span>
                            </div>
                            <div v-if="displayReport.classParticipation && displayReport.classParticipation > 0" class="h-1.5 bg-surface-muted rounded-full overflow-hidden">
                                <div class="h-full bg-brand-500"
                                    :style="{ width: (displayReport.classParticipation * 20) + '%' }"></div>
                            </div>
                        </div>
                        <div>
                            <div class="text-xs text-ink-muted mb-1 flex justify-between">
                                <span>{{ $t('report.behavior') }}</span>
                                <span class="font-bold text-ink">{{ displayReport.classroomBehavior && displayReport.classroomBehavior > 0 ? displayReport.classroomBehavior : $t('report.editor.unrated') }}</span>
                            </div>
                            <div v-if="displayReport.classroomBehavior && displayReport.classroomBehavior > 0" class="h-1.5 bg-surface-muted rounded-full overflow-hidden">
                                <div class="h-full bg-brand-ink"
                                    :style="{ width: (displayReport.classroomBehavior * 20) + '%' }"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Selection action bar -->
            <div v-if="selection.active.value" role="toolbar" data-testid="report-selection-bar"
                :aria-label="$t('report.list_selection.toolbar_label')"
                class="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-line bg-surface-raised/95 px-4 py-3 shadow-[0_-4px_12px_rgba(15,23,42,0.08)] backdrop-blur sm:px-6">
                <p class="mr-auto text-sm font-bold text-ink" aria-live="polite">
                    {{ $t('report.list_selection.selected_count', { count: selection.selected.value.size }) }}
                </p>
                <button type="button" data-testid="report-select-all" @click="selection.toggleAll()"
                    :disabled="selection.deletableIds.value.length === 0"
                    class="min-h-11 cursor-pointer rounded-lg border border-line bg-surface-raised px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-50">
                    {{ selection.allSelected.value ? $t('report.list_selection.deselect_all') : $t('report.list_selection.select_all') }}
                </button>
                <button type="button" data-testid="report-delete-selected"
                    @click="requestDelete([...selection.selected.value])"
                    :disabled="selection.selected.value.size === 0 || selection.deleting.value"
                    class="min-h-11 cursor-pointer rounded-lg border border-danger-ink/40 bg-danger-soft px-4 py-2 text-sm font-semibold text-danger-ink transition-colors hover:border-danger-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger-ink disabled:cursor-not-allowed disabled:opacity-50">
                    {{ $t('report.list_selection.delete_selected', { count: selection.selected.value.size }) }}
                </button>
                <button type="button" @click="selection.exit()"
                    class="min-h-11 cursor-pointer rounded-lg px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:bg-surface hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
                    {{ $t('report.list_selection.done') }}
                </button>
            </div>
        </div>

        <div v-else-if="viewMode === 'calendar' || panel" class="grid grid-cols-1 gap-6" :class="{ 'lg:grid-cols-2': !panel }">
            <!-- Calendar Section -->
            <div v-if="!panel" class="lg:col-span-1">
                <div data-tour="reports.calendar">
                    <OccurrenceCalendar :occurrences="occurrences" :existing-report-ids="existingReportIds"
                        :occurrence-statuses="occurrenceStatuses"
                        :model-value="selectedOccurrence?.occurrenceDate || null" @select-occurrence="selectOccurrence" />
                </div>

                <!-- Class Context Info (Bottom Left) -->
                <div v-if="enrollmentInfo" class="mt-6 p-4 bg-surface-raised rounded-2xl border border-line shadow-sm">
                    <h3 class="text-xs font-bold text-ink-muted uppercase tracking-widest mb-3">{{
                        $t('classroom.class_info', 'CLASS INFO') }}</h3>
                    <div class="space-y-3">
                        <div class="flex items-center gap-3">
                            <div
                                class="w-8 h-8 rounded-lg bg-brand-soft flex items-center justify-center text-brand-ink">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                                    stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                            </div>
                            <div>
                                <p class="text-xs text-ink-muted">{{ $t('classroom.room_name') }}</p>
                                <p class="text-sm font-bold text-ink">{{ enrollmentInfo.classroomName || '-' }}</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-lg bg-info-soft flex items-center justify-center text-info-ink">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                                    stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                            <div>
                                <p class="text-xs text-ink-muted">{{ $t('classroom.session') }}</p>
                                <p class="break-words text-sm font-bold text-ink">{{ enrollmentInfo.sessionName || '-' }}</p>
                            </div>
                        </div>
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-lg bg-warning-soft flex items-center justify-center text-warning-ink">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24"
                                    stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                            <div>
                                <p class="text-xs text-ink-muted">{{ $t('student.internal_courses.status') }}</p>
                                <p class="text-sm font-bold text-ink">{{ $t('student.internal_courses.status_' +
                                    (enrollmentInfo.status || 'regular')) }}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <div v-if="occurrences.length === 0"
                    class="mt-4 p-4 bg-warning-soft rounded-xl text-warning-ink text-xs border border-warning-ink/30 shadow-sm">
                    {{ $t('report.no_occurrences') }}
                </div>

                <section v-if="unscheduledReports.rows.value.length" class="mt-6 rounded-2xl border border-info-ink/30 bg-surface-raised p-4 shadow-sm"
                    data-testid="unscheduled-report-list">
                    <h3 class="mb-1 text-sm font-black text-ink">{{ $t('report.unscheduled.badge') }}</h3>
                    <p class="mb-3 text-xs text-ink-muted">{{ $t('report.unscheduled.badge_hint') }}</p>
                    <ul class="space-y-2">
                        <li v-for="row in unscheduledReports.rows.value" :key="row.id">
                            <button type="button" @click="openUnscheduled(row.id)"
                                class="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-line px-3 py-2 text-left text-sm hover:border-info-ink/30 hover:bg-info-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink">
                                <span class="font-bold text-ink">{{ formatDate(row.report_date) }}</span>
                                <span class="min-w-0 truncate text-ink-muted">{{ row.lesson_name || row.content || $t('common.none') }}</span>
                            </button>
                        </li>
                    </ul>
                </section>
                <p v-if="unscheduledReports.loadError.value" role="alert" class="mt-4 text-sm text-danger-ink">{{ $t('report.unscheduled.load_failed') }}</p>
            </div>

            <!-- Editor Section -->
            <div :class="{ 'lg:col-span-1': !panel }">
                <PanelOccurrenceBar v-if="panel" :occurrences="occurrences" :selected="selectedOccurrence"
                    v-model:calendar-open="panelUi.calendarOpen" :existing-report-ids="existingReportIds"
                    :occurrence-statuses="occurrenceStatuses" @select-occurrence="selectOccurrence"
                    @koding-check="showKodingCheckModal = true" />
                <p v-if="requestedDateMissing" role="status" data-testid="requested-date-missing"
                    class="mb-4 rounded-xl border border-warning-ink/30 bg-warning-soft p-4 text-sm text-warning-ink">
                    {{ $t('report.source_fill.date_missing', { date: requestedDate }) }}
                </p>
                <div v-if="selectedOccurrence && selectedReport" ref="editorAnchor" class="scroll-mt-3">
                    <!-- Occurrence Info Card -->
                    <div v-if="!panel"
                        class="bg-gradient-to-r from-brand-soft to-brand-soft rounded-2xl p-5 mb-6 border border-brand-100 shadow-sm">
                        <div class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <h2 class="font-bold text-ink text-lg flex items-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0 text-brand-ink"
                                    fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <span>{{ formatOccurrenceDateTime(selectedOccurrence) }}</span>
                            </h2>
                            <button type="button" @click="showKodingCheckModal = true"
                                class="inline-flex items-center justify-center gap-2 rounded-xl border border-warning-ink/30 bg-surface-raised px-4 py-2 text-xs font-black uppercase tracking-widest text-warning-ink shadow-sm transition hover:border-warning-ink/30 hover:bg-warning-soft active:scale-95">
                                <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none"
                                    viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                        d="M9.75 17L8.25 12l1.5-5M14.25 7l1.5 5-1.5 5M4.5 12h15" />
                                </svg>
                                {{ $t('classroom.koding_check') }}
                            </button>
                        </div>
                        <div class="grid min-w-0 grid-cols-1 gap-4 text-sm text-ink-muted sm:grid-cols-2">
                            <div v-if="selectedOccurrence.classroomName" class="bg-surface-raised/50 p-2 rounded-lg">
                                <span class="font-semibold block text-ink-muted text-[10px] uppercase tracking-wider">{{
                                    $t('classroom.title') }}</span>
                                <span class="text-ink font-medium">{{ selectedOccurrence.classroomName }}</span>
                            </div>
                            <div v-if="selectedOccurrence.sessionName" class="bg-surface-raised/50 p-2 rounded-lg">
                                <span class="font-semibold block text-ink-muted text-[10px] uppercase tracking-wider">{{
                                    $t('classroom.session') }}</span>
                                <span class="break-words whitespace-normal font-medium text-ink"
                                    :title="selectedOccurrence.sessionName">{{
                                        selectedOccurrence.sessionName }}</span>
                            </div>
                            <div class="bg-surface-raised/50 p-2 rounded-lg">
                                <span class="font-semibold block text-ink-muted text-[10px] uppercase tracking-wider">{{
                                    $t('report.status') }}</span>
                                <span class="text-ink font-medium">{{ $t('attendance.' +
                                    selectedOccurrence.status) }}</span>
                            </div>
                            <div v-if="selectedOccurrence.effectiveStartTime" class="bg-surface-raised/50 p-2 rounded-lg">
                                <span class="font-semibold block text-ink-muted text-[10px] uppercase tracking-wider">{{
                                    $t('report.time') }}</span>
                                <span class="break-words whitespace-normal font-medium text-ink">{{ selectedOccurrence.effectiveStartTime }} - {{
                                    selectedOccurrence.effectiveEndTime }}</span>
                            </div>
                            <div v-if="selectedReport.updatedAt || selectedReport.lastEditedAt"
                                class="col-span-2 bg-surface-raised/50 p-2 rounded-lg flex items-center justify-between">
                                <div>
                                    <span
                                        class="font-semibold block text-ink-muted text-[10px] uppercase tracking-wider">{{
                                            $t('report.last_updated') }}</span>
                                    <span class="text-ink font-medium">{{ formatInstant(selectedReport.updatedAt || selectedReport.lastEditedAt) }}</span>
                                </div>
                                <span v-if="selectedReport.lastEditedBy"
                                    class="text-[10px] text-ink-muted font-bold italic">{{ $t('common.edited_by') }}: {{
                                        selectedReport.lastEditedBy }}</span>
                            </div>
                        </div>
                    </div>

                    <!-- 回填: opened beside a teaching-site report form by the EduLog extension -->
                    <div v-if="sourceFillAvailable && !panel" data-testid="source-fill"
                        class="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-brand-200 bg-surface-raised p-4 shadow-sm">
                        <div class="min-w-0 flex-1">
                            <p class="text-sm font-semibold text-ink">{{ $t('report.source_fill.title') }}</p>
                            <p class="text-xs text-ink-muted" role="status" aria-live="polite">{{ sourceFillStatus('hint') }}</p>
                        </div>
                        <button type="button" @click="fillSource" :disabled="sourceFill.state.value === 'sending'"
                            class="min-h-[44px] cursor-pointer rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
                            {{ $t('report.source_fill.action') }}
                        </button>
                    </div>
                    <!-- Report Editor -->
                    <ReportEditor ref="reportEditorRef" :key="selectedReport.id" :report-id="selectedReport.id"
                        :initial-version="selectedReport.version" :loading="reportLoading" :show-manual-save="!panel" :compact="panel"
                        :enrollment-id="selectedReport.enrollmentId" :class-occurrence-id="selectedReport.classOccurrenceId"
                        :title="$t('report.report_for_date', { date: formatOccurrenceDateTime(selectedOccurrence) })"
                        :course-name="enrollmentInfo?.courseName || undefined"
                        :course-stage="enrollmentInfo?.courseStage || undefined"
                        :course-display-name="enrollmentInfo?.courseDisplay || undefined"
                        :initial-student-name="enrollmentInfo?.studentName"
                        :initial-student-id="enrollmentInfo?.studentId" :initial-lesson-id="selectedReport.lessonId"
                        :initial-lesson-entries="selectedReport.lessonEntries"
                        :initial-primary-lesson-entry-id="selectedReport.primaryLessonEntryId"
                        :available-lessons="courseLessons" :initial-report-external-link="selectedReport.externalLink"
                        :source-identity="selectedReport"
                        :initial-is-completed="selectedReport.isCompleted"
                        :initial-progress-start="selectedReport.progressStart"
                        :initial-progress-end="selectedReport.progressEnd"
                        :initial-attendance-status="selectedReport.attendanceStatus"
                        :initial-absence-reason="selectedReport.absenceReason"
                        :initial-class-participation="selectedReport.classParticipation"
                        :initial-classroom-behavior="selectedReport.classroomBehavior"
                        :initial-contact-notes="selectedReport.contactNotes"
                        :initial-contact-notes-document="selectedReport.contactNotesDocument"
                        :initial-class-notes="selectedReport.classNotes"
                        :initial-class-notes-document="selectedReport.classNotesDocument"
                        :initial-content="selectedReport.content"
                        :initial-content-document="selectedReport.contentDocument"
                        :initial-enrollment-external-link="enrollmentInfo?.externalLink"
                        @save-success="handleSaveSuccess" @save-error="handleSaveError" @conflict="handleConflict"
                        @restored="handleReportRestored" @deleted="handleDeleted" />
                    <!-- Side panel: 回填 stays reachable at the bottom while the report scrolls. -->
                    <div v-if="sourceFillAvailable && panel" data-testid="source-fill"
                        class="sticky bottom-0 z-10 -mx-3 mt-3 flex items-center gap-3 border-t border-brand-200 bg-surface-raised/95 px-3 py-2 shadow-[0_-4px_12px_rgba(15,23,42,0.06)] backdrop-blur">
                        <p class="min-w-0 flex-1 text-xs leading-snug text-ink-muted" role="status" aria-live="polite">{{ sourceFillStatus('hint_short') }}</p>
                        <button type="button" @click="fillSource" :disabled="sourceFill.state.value === 'sending'"
                            class="min-h-[44px] shrink-0 cursor-pointer rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:bg-brand-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
                            {{ $t('report.source_fill.action') }}
                        </button>
                    </div>
                </div>

                <div v-else-if="selectedOccurrence && isMissingTransferredOccurrence(selectedOccurrence.id)"
                    class="flex min-h-[400px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-warning-ink/30 bg-warning-soft p-8 text-center">
                    <div class="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-surface-raised text-warning-ink shadow-sm">
                        <svg class="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v4m0 4h.01M7.5 3h9l3 3v15H4.5V6l3-3Z" /></svg>
                    </div>
                    <h3 class="text-xl font-black text-warning-ink">{{ $t('report.transferred_report_missing') }}</h3>
                    <p class="mt-2 max-w-md text-sm leading-relaxed text-warning-ink">{{ $t('report.transferred_report_missing_hint') }}</p>
                    <button type="button" :disabled="isCreatingReport" @click="repairMissingTransferredReport"
                        class="mt-6 inline-flex items-center gap-2 rounded-xl bg-warning-fill px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-warning-fill-hover disabled:cursor-not-allowed disabled:opacity-60">
                        <svg v-if="isCreatingReport" class="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" /><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                        {{ $t('report.repair_transferred_report') }}
                    </button>
                </div>

                <!-- Empty State -->
                <div v-else
                    class="bg-surface rounded-2xl border-2 border-dashed border-line p-12 text-center h-full flex flex-col items-center justify-center min-h-[400px]">
                    <div
                        class="w-20 h-20 bg-surface-raised rounded-full flex items-center justify-center mb-6 shadow-sm ring-1 ring-line">
                        <svg class="w-10 h-10 text-brand-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold text-ink mb-3">
                        {{ occurrences.length > 0 ? $t('report.no_occurrence_selected') :
                            $t('report.no_reports_available') }}
                    </h3>
                    <p class="text-ink-muted max-w-sm mx-auto leading-relaxed">
                        {{ occurrences.length > 0 ? $t('report.no_occurrence_selected_desc') :
                            $t('report.no_reports_available_desc') }}
                    </p>
                </div>
            </div>
        </div>

        <!-- Conflict Resolution Modal -->
        <ConflictModal :is-open="showConflictModal" :server-report="conflictServerReport!"
            :local-report="conflictLocalReport!" :available-lessons="courseLessons" @close="closeConflictModal"
            @resolve="resolveConflict" />

        <ConfirmModal :is-open="showCreateConfirm"
            :title="$t('report.editor.confirm_create_report_title', 'Create New Report?')"
            :message="$t('report.editor.confirm_create_report', 'This class has no report yet. A new one will be created.')"
            :confirm-text="$t('common.continue')" :is-loading="isCreatingReport" @confirm="handleConfirmCreate"
            @close="handleCancelCreate" />

        <ConfirmModal :is-open="pendingDeleteIds !== null" is-dangerous
            :title="$t('report.list_selection.confirm_title', { count: pendingDeleteIds?.length ?? 0 })"
            :message="$t('report.list_selection.confirm_message', { count: pendingDeleteIds?.length ?? 0 })"
            :confirm-text="$t('report.list_selection.confirm_action')" :is-loading="selection.deleting.value"
            @confirm="confirmDelete" @close="cancelDelete" />

        <UnscheduledReportDialog :report="openUnscheduledReport" :reports="unscheduledReports" :lessons="courseLessons"
            @close="openUnscheduledId = null" @assigned="onUnscheduledAssigned" />

        <KodingCodeCheckModal :is-open="showKodingCheckModal" :target="kodingCheckTarget"
            :initial-lesson-id="selectedReport?.lessonId || null" @close="showKodingCheckModal = false" />

    </div>
</template>

<script setup lang="ts">
import { pickOccurrenceForDate } from '@/utils/pickOccurrenceForDate'
import UnscheduledReportDialog from '@/components/report/UnscheduledReportDialog.vue'
import { useUnscheduledReports } from '@/composables/useUnscheduledReports'
import { useReportListSelection } from '@/composables/report/useReportListSelection'
import { computed, ref, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import OccurrenceCalendar from '@/components/occurrence/OccurrenceCalendar.vue'
import ReportEditor from '@/components/report/ReportEditor.vue'
import ConflictModal from '@/components/report/ConflictModal.vue'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import KodingCodeCheckModal from '@/components/enrollment/KodingCodeCheckModal.vue'
import { CourseCatalogService } from '@/services/course/CourseCatalogService'
import { CourseService } from '@/services/course/CourseService'
import { ClassOccurrence } from '@/models/ClassOccurrence'
import { OccurrenceReport } from '@/models/OccurrenceReport'
import { SuspensionService } from '@/services/suspension/SuspensionService'
import { Suspension } from '@/models/Suspension'
import type { OccurrenceReportDTO } from '@/models/OccurrenceReport'
import { useFeedback } from '@/composables/useFeedback'
import { useDateFormat } from '@/composables/useDateFormat'
import { DateUtils } from '@/utils/dateUtils'
import { isAttendanceReportStatus } from '@/utils/reportListFilter'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import { safeExternalHref } from '@/utils/safeExternalHref'
import { sourceIdentityFromRow } from '@/utils/sourceReportLink'
import SourceReportLink from '@/components/report/SourceReportLink.vue'
import PlacementBadge from '@/components/enrollment/PlacementBadge.vue'
import type { ClassTimelineReport } from '@/models/ClassTimeline'
import { sourceFillChannel, useSourceFill } from '@/composables/useSourceFill'
import { inExtensionPanel } from '@/composables/useExtensionPanel'
import { usePanelUiState } from '@/composables/usePanelUiState'
import PanelOccurrenceBar from '@/components/report/PanelOccurrenceBar.vue'
import { EnrollmentTransferQueryService } from '@/services/enrollment/EnrollmentTransferQueryService'
import { OccurrenceQueryService } from '@/services/occurrence/OccurrenceQueryService'
import { OccurrenceCommandService } from '@/services/occurrence/OccurrenceCommandService'
import { ReportCommandService } from '@/services/report/ReportCommandService'
import { ReportQueryService } from '@/services/report/ReportQueryService'

type ReportEditorExpose = {
    saveNow: (options?: { reason?: 'manual' | 'switch' }) => Promise<boolean>
    replaceWithCanonicalReport: (report: OccurrenceReportDTO) => void
}

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const authStore = useAuthStore()
const feedback = useFeedback()
const { errorKey, reportError } = feedback
const preferences = usePreferencesStore()
const { formatInstant } = useDateFormat()

const loading = ref(true)
const loadError = ref<string | null>(null)
const occurrences = ref<ClassOccurrence[]>([])
const selectedOccurrence = ref<ClassOccurrence | null>(null)
const selectedReport = ref<OccurrenceReport | null>(null)
const reportEditorRef = ref<ReportEditorExpose | null>(null)
const reportLoading = ref(false)
const showConflictModal = ref(false)
const conflictServerVersion = ref(0)
const conflictLocalVersion = ref(0)
const conflictReportId = ref<string | null>(null)
const conflictServerReport = ref<OccurrenceReportDTO | null>(null)
const conflictLocalReport = ref<OccurrenceReportDTO | null>(null)
const enrollmentInfo = ref<{
    id: string,
    courseId?: string,
    studentName: string,
    courseName: string,
    courseStage?: string,
    courseDisplay?: string,
    classroomName?: string,
    sessionName?: string,
    status?: string,
    externalLink?: string,
    studentId?: string,
    kodingAdmissionId?: string
} | null>(null)
const isEnrollmentActive = ref(false)
// Opened from the teaching site by the extension: ?date= picks that lesson, ?source_fill= enables 回填.
const requestedDate = computed(() => {
    const value = Array.isArray(route.query.date) ? route.query.date[0] : route.query.date
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null
})
const requestedDateMissing = ref(false)
// Which of the day's lessons the source form is (a student can have two on one day).
const queryText = (key: string, pattern: RegExp) => {
    const value = Array.isArray(route.query[key]) ? route.query[key][0] : route.query[key]
    return typeof value === 'string' && pattern.test(value) ? value : null
}
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const requestedReportId = computed(() => queryText('report', UUID_PATTERN))
const requestedSessionId = computed(() => queryText('session', UUID_PATTERN))
const requestedStartTime = computed(() => queryText('start', /^\d{2}:\d{2}$/))
const sourceFill = useSourceFill(computed(() => sourceFillChannel(route.query.source_fill)))
const sourceFillAvailable = computed(() => Boolean(sourceFillChannel(route.query.source_fill)) && sourceFill.bridgeReady.value)
// In the extension side panel the page shows only the lesson switcher and the editor, and opens
// scrolled to the editor; what the panel keeps open is remembered in this browser.
const panel = inExtensionPanel()
const panelUi = usePanelUiState()
const editorAnchor = ref<HTMLElement | null>(null)
watch(() => [loading.value, selectedReport.value?.id] as const, async ([isLoading, reportId]) => {
    if (!panel || isLoading || !reportId) return
    await nextTick()
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    editorAnchor.value?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
})
// The 回填 bar's status line: what was filled into the teaching-site form, or the idle hint.
function sourceFillStatus(hintKey: 'hint' | 'hint_short') {
    const state = sourceFill.state.value, result = sourceFill.result.value
    if (state === 'sending') return t('report.source_fill.sending')
    if (state === 'failed') return t('report.source_fill.failed')
    if (state !== 'sent') return t(`report.source_fill.${hintKey}`)
    if (result?.review) return t('report.source_fill.sent_review')
    if (!result?.applied && !result?.skipped) return t('report.source_fill.sent_same')
    return result.skipped
        ? t('report.source_fill.sent_skipped', { count: result.applied, skipped: result.skipped })
        : t('report.source_fill.sent', { count: result.applied })
}
async function fillSource() {
    const reportId = selectedReport.value?.id
    if (!reportId) return
    sourceFill.reset()
    const saved = await reportEditorRef.value?.saveNow({ reason: 'manual' })
    if (saved === false) return
    sourceFill.send(reportId)
}
const effectiveTransferTargets = ref<Array<{
    transfer_id: string
    source_occurrence_id: string
    target_occurrence_id: string
    is_effective_target: boolean
    target_report_id: string | null
}>>([])
const courseLessons = ref<any[]>([])

// Confirm Modal State
const showCreateConfirm = ref(false)
const isCreatingReport = ref(false)
const pendingOccurrence = ref<ClassOccurrence | null>(null)
const showKodingCheckModal = ref(false)
let reportSelectionRequest = 0

const missingTransferredOccurrenceIds = computed(() => new Set(
    effectiveTransferTargets.value
        .filter(target => target.is_effective_target && !target.target_report_id)
        .map(target => target.target_occurrence_id)
))

function isMissingTransferredOccurrence(occurrenceId: string | undefined): boolean {
    return !!occurrenceId && missingTransferredOccurrenceIds.value.has(occurrenceId)
}

function clearReportSubscription() {}

// Collaboration updates are delivered by the authenticated /api/realtime provider.
function subscribeToReport(_reportId: string | null) {
    clearReportSubscription()
}
function handleCancelCreate() {
    pendingOccurrence.value = null
    showCreateConfirm.value = false
}

async function handleConfirmCreate() {
    const occurrence = pendingOccurrence.value
    if (!occurrence?.id || isCreatingReport.value) return

    // Resume creation flow
    const enrollmentId = route.params.enrollmentId as string
    if (!enrollmentId) return

    try {
        isCreatingReport.value = true
        const report = await ReportCommandService.createReport(enrollmentId, occurrence.id)
        if (pendingOccurrence.value?.id !== occurrence.id || route.params.enrollmentId !== enrollmentId) return
        if (report.enrollmentId !== enrollmentId || report.classOccurrenceId !== occurrence.id) throw new Error('Report selection mismatch')
        selectedOccurrence.value = occurrence
        selectedReport.value = report

        if (report) {
            const newReportDetail = {
                ...report,
                class_occurrence_id: occurrence.id,
                class_occurrence: {
                    ...occurrence
                }
            }
            allReports.value.push(newReportDetail as any)
        }
        pendingOccurrence.value = null
        showCreateConfirm.value = false
        subscribeToReport(report.id ?? null)
    } catch (e) {
        console.error('Failed to create report', e)
        reportError(e, 'report.create_error')
    } finally {
        isCreatingReport.value = false
    }
}

async function repairMissingTransferredReport() {
    const enrollmentId = route.params.enrollmentId as string
    const occurrenceId = selectedOccurrence.value?.id
    if (!enrollmentId || !occurrenceId || !isMissingTransferredOccurrence(occurrenceId)) return

    try {
        isCreatingReport.value = true
        await EnrollmentTransferQueryService.repairSingleLessonTransferReport(enrollmentId, occurrenceId)
        await loadOccurrences()
        const repairedOccurrence = occurrences.value.find(occurrence => occurrence.id === occurrenceId)
        if (repairedOccurrence) {
            await selectOccurrence(repairedOccurrence, { allowCreatePrompt: false })
        }
        feedback.success('report.repair_success')
    } catch (error) {
        const message = error instanceof Error ? error.message : ''
        if (message.includes('REPORT_ALREADY_EXISTS')) {
            await loadOccurrences()
            const existingOccurrence = occurrences.value.find(occurrence => occurrence.id === occurrenceId)
            if (existingOccurrence) await selectOccurrence(existingOccurrence, { allowCreatePrompt: false })
            return
        }
        console.error('Failed to repair transferred report:', error)
        errorKey('report.repair_error')
    } finally {
        isCreatingReport.value = false
    }
}

// Unscheduled reports: source reports that matched no lesson of this enrollment.
const unscheduledReports = useUnscheduledReports(computed(() =>
    panel || !route.params.enrollmentId ? undefined : String(route.params.enrollmentId)))
const openUnscheduledId = ref<string | null>(null)
const openUnscheduledReport = computed(() =>
    unscheduledReports.rows.value.find(row => row.id === openUnscheduledId.value) ?? null)
function openUnscheduled(id: string) {
    openUnscheduledId.value = id
}
async function onUnscheduledAssigned() {
    // The report now belongs to a lesson: refresh the scheduled reports.
    await loadOccurrences()
    if (viewMode.value === 'list') await switchToListView()
}

// List View State
const viewMode = ref<'calendar' | 'list'>('calendar')
const listLoading = ref(false)
const allReports = ref<any[]>([])
const suspensions = ref<Suspension[]>([])
const sortOrder = ref<'asc' | 'desc'>('asc')
const hideScheduledReports = ref(true)
const showIncompleteModule = ref(false)

const incompleteReports = computed(() => {
    const now = new Date()
    return allReports.value
        .filter(r => {
            // Must be 'present'
            if (r.attendance_status !== 'present') return false

            // Check content completeness
            const hasContent = r.content && r.content.trim().length > 0
            const hasLesson = !!r.lesson_id
            if (hasContent && hasLesson) return false

            // Date Check: Must be today or in the past
            // occurrence_date is typically YYYY-MM-DD string or Date object.
            // If string YYYY-MM-DD, new Date() treats it as UTC or Local midnight depending on browser parsing? 
            // Better to be safe: create date object.
            const occ = r.class_occurrence
            if (!occ || !occ.occurrence_date) return false

            const occDate = new Date(occ.occurrence_date)
            // Reset "now" to end of today to ensure we catch everything from today? 
            // Actually user wants "today included". 
            // If occDate is T00:00:00 today. Now is T13:00:00 today. occDate < Now. Correct.
            // If occDate is T00:00:00 tomorrow. Now is T13:00:00 today. occDate > Now. Correct.
            return occDate <= now
        })
        .map(r => {
            const occ = r.class_occurrence
            let startTime = ''
            if (occ) {
                startTime = occ.actual_start_time || occ.original_start_time || ''
            }
            return {
                id: r.id,
                occurrenceId: r.class_occurrence_id,
                date: occ?.occurrence_date,
                startTime: startTime,
                missingContent: !r.content || r.content.trim().length === 0,
                missingLesson: !r.lesson_id,
                version: r.version
            }
        })
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
})

function toggleSort() {
    sortOrder.value = sortOrder.value === 'asc' ? 'desc' : 'asc'
}

const allReportDisplay = computed(() => {
    // Base list on ALL occurrences (Calendar/Schedule based) to ensure no gaps
    const mergedList = occurrences.value.map(occ => {
        // Find existing detailed report
        // Note: occurrences.value is populated via loadOccurrences (Historical + Future)
        // allReports.value is populated via switchToListView -> getReportsWithDetails (Historical with Lesson info)

        // We need lookup map for performance if list is long, but N=50 is fine.
        const r = allReports.value.find(rep => rep.class_occurrence_id === occ.id)

        if (r) {
            const lesson = r.lesson
            return {
                id: r.id,
                occurrenceId: r.class_occurrence_id,
                date: occ.occurrenceDate, // Use occurrence date as truth
                startTime: occ.effectiveStartTime || '',
                status: r.attendance_status || (occ.status === 'completed' ? 'present' : 'scheduled'),
                content: r.content,
                classNotes: r.class_notes,
                version: r.version,
                lessonTitle: lesson ? `${lesson.sequence ? `Lesson ${lesson.sequence}` : ''} ${lesson.title || ''}` : '',
                classParticipation: r.class_participation,
                classroomBehavior: r.classroom_behavior,
                externalLink: r.external_link,
                sourceIdentity: sourceIdentityFromRow(r),
                isCompleted: r.is_completed,
                contactNotes: r.contact_notes,
                progressDisplay: r.progress_letter
                    ? `Progress: ${r.progress_letter}`
                    : (r.progress_start ? `Progress: ${r.progress_start}${r.progress_end ? `-${r.progress_end}` : ''}` : ''),
                absenceReason: r.absence_reason,
                unscheduledId: null as string | null
            }
        } else {
            // Check suspension status
            // Use formatDate to ensure we use the local date string (YYYY-MM-DD) and avoid UTC shift issues
            // Placeholder for missing report
            const status = occurrenceStatuses.value[occ.id!] || 'scheduled'

            return {
                id: null,
                occurrenceId: occ.id,
                date: occ.occurrenceDate,
                startTime: occ.effectiveStartTime || '',
                status: status,
                content: '',
                classNotes: '',
                version: 0,
                lessonTitle: '-',
                classParticipation: null,
                classroomBehavior: null,
                externalLink: null,
                sourceIdentity: null,
                isCompleted: false,
                contactNotes: '',
                progressDisplay: '',
                absenceReason: null,
                unscheduledId: null as string | null
            }
        }
    })

    // Defensive union: occurrences.value can be legitimately incomplete (a single
    // failed enrichment call, a schedule gap that hasn't been backfilled yet, ...).
    // Any report that already exists in allReports.value must still be shown even
    // when its occurrence didn't make it into the merged schedule above, so the
    // list can never render empty while reports actually exist.
    const mergedOccurrenceIds = new Set(occurrences.value.map(occ => occ.id))
    const orphanReports = allReports.value
        .filter(r => r.class_occurrence_id && !mergedOccurrenceIds.has(r.class_occurrence_id))
        .map(r => {
            const occData = r.class_occurrence
            const lesson = r.lesson
            return {
                id: r.id,
                occurrenceId: r.class_occurrence_id,
                date: occData?.occurrence_date,
                startTime: occData?.actual_start_time || occData?.original_start_time || '',
                status: r.attendance_status || 'present',
                content: r.content,
                classNotes: r.class_notes,
                version: r.version,
                lessonTitle: lesson ? `${lesson.sequence ? `Lesson ${lesson.sequence}` : ''} ${lesson.title || ''}` : '',
                classParticipation: r.class_participation,
                classroomBehavior: r.classroom_behavior,
                externalLink: r.external_link,
                sourceIdentity: sourceIdentityFromRow(r),
                isCompleted: r.is_completed,
                contactNotes: r.contact_notes,
                progressDisplay: r.progress_letter
                    ? `Progress: ${r.progress_letter}`
                    : (r.progress_start ? `Progress: ${r.progress_start}${r.progress_end ? `-${r.progress_end}` : ''}` : ''),
                absenceReason: r.absence_reason,
                unscheduledId: null as string | null
            }
        })

    // Source reports without a matching lesson are listed with the rest, tagged
    // "unscheduled"; they never count toward attendance or missing reports.
    const unscheduledRows = unscheduledReports.rows.value.map(row => ({
        id: `unscheduled:${row.id}`,
        unscheduledId: row.id,
        occurrenceId: null,
        date: row.report_date,
        startTime: '',
        status: row.attendance_status || 'pending',
        content: row.content,
        classNotes: row.class_notes,
        version: row.version,
        lessonTitle: row.lesson_name || '',
        classParticipation: row.class_participation,
        classroomBehavior: row.classroom_behavior,
        externalLink: row.external_link,
        sourceIdentity: null,
        isCompleted: row.is_completed,
        contactNotes: row.contact_notes,
        progressDisplay: row.progress_letter ? `Progress: ${row.progress_letter}` : '',
        absenceReason: row.absence_reason
    }))

    // Sort based on sortOrder
    return [...mergedList, ...orphanReports, ...unscheduledRows]
        .filter(r => r.status !== 'rescheduled' && r.absenceReason !== 'rescheduled') // Shield against rescheduled stubs
        .filter(r => r.unscheduledId || !hideScheduledReports.value || isAttendanceReportStatus(r.status))
        .sort((a, b) => {
            const timeA = new Date(a.date).getTime()
            const timeB = new Date(b.date).getTime()
            if (timeA !== timeB) {
                return sortOrder.value === 'asc' ? timeA - timeB : timeB - timeA
            }
            // Same date, sort by startTime
            return sortOrder.value === 'asc'
                ? a.startTime.localeCompare(b.startTime)
                : b.startTime.localeCompare(a.startTime)
        })
})

const existingReportIds = computed(() => {
    return new Set(allReports.value.map(r => r.class_occurrence_id))
})

const kodingCheckTarget = computed(() => {
    if (!enrollmentInfo.value) return null
    return {
        id: enrollmentInfo.value.id,
        enrollmentId: enrollmentInfo.value.id,
        studentName: enrollmentInfo.value.studentName,
        courseDisplayName: enrollmentInfo.value.courseDisplay || enrollmentInfo.value.courseName,
        displayName: enrollmentInfo.value.courseDisplay || enrollmentInfo.value.courseName,
        courseId: enrollmentInfo.value.courseId,
        kodingAdmissionId: enrollmentInfo.value.kodingAdmissionId
    }
})

const occurrenceStatuses = computed(() => {
    const statusMap: Record<string, string> = {}

    // Configuration for "Add Scheduled" button range
    const N = 30 // Days buffer
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    // Find first and last occurrence dates in current list (for range restriction)
    let firstOccDate: Date | null = null
    if (occurrences.value.length > 0) {
        firstOccDate = occurrences.value[0].occurrenceDate
    }

    // Range Calculation (User's Final Formula):
    // D_start (Start): Earliest occurrence in enrollment
    // D_end (End): Today's date
    // Range: [D_start - N days, D_end + N days]
    const D_start = firstOccDate ? new Date(firstOccDate) : new Date(today)
    const D_end = new Date(today)

    const rangeStart = new Date(D_start)
    rangeStart.setDate(rangeStart.getDate() - N)

    const rangeEnd = new Date(D_end)
    rangeEnd.setDate(rangeEnd.getDate() + N)

    // 1. Initial base statuses from occurrences
    occurrences.value.forEach(occ => {
        // Check suspension status
        const dateStr = occ.formatDate(occ.occurrenceDate)
        const isSuspended = suspensions.value.some(s => {
            const start = s.startDate
            const end = s.endDate
            if (end) {
                return dateStr >= start && dateStr <= end
            }
            return dateStr >= start
        })

        statusMap[occ.id!] = isSuspended ? 'cancelled' : occ.status
    })

    // 2. Overwrite with granular report-level status
    allReports.value.forEach(r => {
        if (r.attendance_status) {
            statusMap[r.class_occurrence_id] = r.attendance_status
        } else if (r.is_completed) {
            statusMap[r.class_occurrence_id] = 'present'
        } else {
            // Report exists but no specific attendance set yet
            statusMap[r.class_occurrence_id] = 'scheduled'
        }
    })

    // 3. Mark as bookable if no report AND it's scheduled AND within allowed range
    // User logic: enrollment.startDate - N -> today -> lastOccurrence + N
    occurrences.value.forEach(occ => {
        if (!statusMap[occ.id!] || statusMap[occ.id!] === 'scheduled') {
            const hasReport = allReports.value.some(r => r.class_occurrence_id === occ.id)
            if (!hasReport && occ.status === 'scheduled') {
                const occDate = new Date(occ.occurrenceDate)
                occDate.setHours(0, 0, 0, 0)

                let inRange = true
                if (occDate < rangeStart || occDate > rangeEnd) {
                    inRange = false
                }

                if (inRange) {
                    statusMap[occ.id!] = 'bookable'
                }
            }
        }
    })

    return statusMap
})

function formatWeekday(dateVal: string | Date) {
    const date = typeof dateVal === 'string' ? DateUtils.parseLocalDate(dateVal) : dateVal
    return date?.toLocaleDateString(locale.value, { weekday: 'short' }) || ''
}

function formatDayOfMonth(dateVal: string | Date) {
    const date = typeof dateVal === 'string' ? DateUtils.parseLocalDate(dateVal) : dateVal
    return date?.getDate() || ''
}

function formatDate(dateVal: string | Date) {
    return DateUtils.displayDate(dateVal, locale.value, preferences.timeZone)
}

function formatOccurrenceDateTime(occ: ClassOccurrence) {
    const date = DateUtils.displayDate(occ.occurrenceDate, locale.value, preferences.timeZone)
    const time = occ.effectiveStartTime ? occ.effectiveStartTime.slice(0, 5) : ''
    return `${date} ${time}`.trim()
}

function getStatusColor(status: string) {
    switch (status) {
        case 'present':
        case 'late': return 'bg-brand-muted text-brand-ink'
        case 'absent':
        case 'excused': return 'bg-danger-soft text-danger-ink'
        case 'cancelled': return 'bg-surface-muted text-ink-muted line-through'
        case 'pending': return 'bg-warning-soft text-warning-ink'
        case 'scheduled': return 'bg-surface-muted text-ink-muted'
        case 'bookable': return 'bg-surface text-ink-muted border border-line'
        default: return 'bg-surface-muted text-ink-muted'
    }
}

// Which class each report was written in (own class, make-up, kept after a transfer).
const reportPlacements = ref<Map<string, ClassTimelineReport>>(new Map())

async function loadReportPlacements(enrollmentId: string) {
    try {
        const timeline = await EnrollmentTransferQueryService.getClassTimeline(enrollmentId)
        reportPlacements.value = new Map(timeline.reports.map(report => [report.id, report]))
    } catch (error) {
        // The placement labels are informational; the list works without them.
        console.error('Failed to load report placements', error)
    }
}

async function switchToListView() {
    viewMode.value = 'list'
    const enrollmentId = route.params.enrollmentId as string
    if (!enrollmentId) return

    listLoading.value = true
    void loadReportPlacements(enrollmentId)
    try {
        // Refresh markers
        allReports.value = await ReportQueryService.getReportsWithDetails(enrollmentId)
        if (occurrences.value.length === 0) {
            await loadOccurrences()
        }
    } catch (e) {
        console.error('Failed to reload reports list', e)
    } finally {
        listLoading.value = false
    }
}

async function handleIncompleteClick(item: any) {
    viewMode.value = 'calendar'
    const targetOcc = occurrences.value.find(o => o.id === item.occurrenceId)
    if (targetOcc) {
        void selectOccurrence(targetOcc)
    }
}

// List selection: pick existing reports and delete one or many.
const selection = useReportListSelection(allReportDisplay)
const pendingDeleteIds = ref<string[] | null>(null)

watch(viewMode, mode => { if (mode !== 'list') selection.exit() })

function onSelectionKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && selection.active.value && pendingDeleteIds.value === null) selection.exit()
}
window.addEventListener('keydown', onSelectionKeydown)
onBeforeUnmount(() => window.removeEventListener('keydown', onSelectionKeydown))

function requestDelete(ids: string[]) {
    if (ids.length > 0) pendingDeleteIds.value = ids
}

function cancelDelete() {
    if (!selection.deleting.value) pendingDeleteIds.value = null
}

async function confirmDelete() {
    const ids = pendingDeleteIds.value
    if (!ids || selection.deleting.value) return
    const { deleted, failed } = await selection.deleteReports(ids)
    pendingDeleteIds.value = null
    if (selectedReport.value?.id && deleted.includes(selectedReport.value.id)) {
        selectedReport.value = null
        selectedOccurrence.value = null
    }
    if (failed.length === 0) {
        feedback.success('report.list_selection.delete_success', { count: deleted.length })
        selection.exit()
    } else {
        errorKey('report.list_selection.delete_partial', { deleted: deleted.length, failed: failed.length })
    }
    if (deleted.length > 0) {
        await loadOccurrences()
        await switchToListView()
    }
}

function handleListRowClick(displayReport: any) {
    if (selection.active.value) {
        if (selection.isDeletable(displayReport)) selection.toggle(displayReport.id)
        return
    }
    if (displayReport.unscheduledId) {
        openUnscheduled(displayReport.unscheduledId)
        return
    }
    viewMode.value = 'calendar'
    const targetOcc = occurrences.value.find(o => o.id === displayReport.occurrenceId)
    if (targetOcc) {
        void selectOccurrence(targetOcc)
    }
}

// Lifecycle
onMounted(async () => {
    await loadOccurrences()
})

onBeforeUnmount(() => {
    reportSelectionRequest++
    handleCancelCreate()
})

// Methods
async function loadOccurrences() {
    try {
        loading.value = true
        loadError.value = null
        const enrollmentId = route.params.enrollmentId as string
        if (!enrollmentId) return

        // 1. Fetch enrollment to get CURRENT session ID (for future)
        const enrollment = await CourseService.getEnrollmentById(enrollmentId)
        if (!enrollment) {
            console.warn('Enrollment not found')
            loading.value = false
            return
        }

        // Store enrollment info for display
        enrollmentInfo.value = {
            id: enrollment.id || '',
            courseId: enrollment.courseId,
            studentName: enrollment.studentName || 'Student',
            courseName: enrollment.courseSubject || 'Course',
            courseStage: enrollment.courseStage,
            courseDisplay: enrollment.courseDisplayName,
            classroomName: enrollment.classroomName,
            sessionName: enrollment.classSessionName,
            status: enrollment.status,
            externalLink: enrollment.externalLink,
            studentId: enrollment.studentId,
            kodingAdmissionId: enrollment.kodingAdmissionId
        }
        isEnrollmentActive.value = enrollment.status === 'regular'

        // 2. Load lessons for this course (needed for editor)
        if (enrollment.courseId) {
            const lessons = await CourseCatalogService.getLessonsByCourse(enrollment.courseId)
            courseLessons.value = lessons
        }

        // 3. Load HISTORICAL occurrences from existing reports
        // This ensures we see past classes even if the student transferred sessions
        const reportsWithDetails = await ReportQueryService.getReportsWithDetails(enrollmentId)
        allReports.value = reportsWithDetails

        // Active transfer targets must be visible even before they have a report.
        // Their source occurrences are removed later so a one-off move never appears twice.
        // This is enrichment, not required data: a failure here must never blank out
        // the report list, so it is isolated from the main load.
        try {
            effectiveTransferTargets.value = await EnrollmentTransferQueryService.getEffectiveSingleLessonTransferTargets(enrollmentId)
        } catch (transferTargetsError) {
            console.error('Failed to load effective transfer targets:', transferTargetsError)
            effectiveTransferTargets.value = []
        }
        const transferredTargetOccurrences = await OccurrenceQueryService.getOccurrencesByIds(
            effectiveTransferTargets.value
                .filter(target => target.is_effective_target)
                .map(target => target.target_occurrence_id)
        )

        // Map reports to ClassOccurrence objects
        const historicalOccurrences: ClassOccurrence[] = reportsWithDetails.map((r: any) => {
            const occData = r.class_occurrence || {}
            const occ = new ClassOccurrence({
                id: r.class_occurrence_id,
                class_session_id: occData.class_session?.id || occData.class_session_id,
                occurrence_date: occData.occurrence_date || '',
                status: occData.status || 'scheduled',
                original_start_time: occData.original_start_time || null,
                original_end_time: occData.original_end_time || null,
                actual_start_time: occData.actual_start_time || null,
                actual_end_time: occData.actual_end_time || null,
                notes: occData.notes || null,
                created_at: occData.created_at || r.created_at,
                updated_at: occData.updated_at || r.updated_at
            })

            if (occData.class_session) {
                occ.sessionName = occData.class_session.name
                if (occData.class_session.classroom) {
                    occ.classroomName = occData.class_session.classroom.name
                }
            }
            return occ
        })

        // 4. Load FUTURE/CURRENT occurrences for the active session
        // This shows the schedule going forward
        let futureOccurrences: ClassOccurrence[] = []

        if (enrollment.classSessionId) {
            const today = new Date()
            const startDate = new Date(today)
            // Fix: Increase fetch range to 5 years back to ensure the absolute beginning of history is captured
            startDate.setFullYear(startDate.getFullYear() - 5)

            const endDate = new Date(today)
            endDate.setFullYear(endDate.getFullYear() + 1) // 1 year forward

            // Collect all session IDs: Current + Historical
            // This ensures we see schedule gaps for previous classes too (if reports exist)
            const relevantSessionIds = new Set<string>([enrollment.classSessionId])
            if (requestedSessionId.value) relevantSessionIds.add(requestedSessionId.value)
            historicalOccurrences.forEach(occ => {
                if (occ.classSessionId) relevantSessionIds.add(occ.classSessionId)
            })

            futureOccurrences = await OccurrenceQueryService.getOccurrencesByDateRange(
                startDate,
                endDate,
                Array.from(relevantSessionIds)
            )

            // 4a. Auto-Repair Schedule (Gap Filling)
            // If enrollment is active but schedule ran out (e.g. paused for months), generate it now.
            if (enrollment.status === 'regular' && enrollment.classSessionId) {
                const currentSessionOccs = futureOccurrences.filter(o => o.classSessionId === enrollment.classSessionId)

                // Find latest date in the window
                let lastDate = startDate // Default to start of window
                if (currentSessionOccs.length > 0) {
                    const sorted = [...currentSessionOccs].sort((a, b) => b.occurrenceDate.getTime() - a.occurrenceDate.getTime())
                    if (sorted[0]) {
                        lastDate = sorted[0].occurrenceDate
                    }
                }

                // If last scheduled date is "too soon" OR if we have very active occurrences (gap detection)
                // We check if "Last Date" is less than "Today + 90 Days" to provide a larger buffer for booking
                const today = new Date()
                const thresholdDate = new Date(today)
                thresholdDate.setDate(thresholdDate.getDate() + 90)

                // Robustness: If we have very few occurrences in this huge window, strictly backfill.
                // Or if the schedule cuts off early.
                if (lastDate < thresholdDate || currentSessionOccs.length < 12) {
                    console.log('⚡ Schedule sparse, exhausted, or gaps detected. Auto-generating occurrences...')

                    // Generate from the VIEW window start to ensure backfilling gaps
                    // upsert ensures we don't duplicate existing ones
                    const genStart = new Date(startDate)

                    await OccurrenceCommandService.generateOccurrences(
                        enrollment.classSessionId,
                        genStart,
                        thresholdDate
                    )

                    // Re-fetch to populate the view
                    futureOccurrences = await OccurrenceQueryService.getOccurrencesByDateRange(
                        startDate,
                        endDate,
                        Array.from(relevantSessionIds)
                    )
                }
            }

            // Filter by Enrollment Start Date (if exists)
            // But be careful: if the student transferred, startDate might be the transfer date.
            // We should not hide legitimate history (existing reports) that occurred before this date.
            let effectiveStartDate = enrollment.startDate as string

            if (historicalOccurrences.length > 0) {
                // Find the earliest report date
                const sortedHistory = [...historicalOccurrences].sort((a, b) =>
                    new Date(a.occurrenceDate).getTime() - new Date(b.occurrenceDate).getTime()
                )
                if (sortedHistory[0]) {
                    const firstReportDate = sortedHistory[0].formatDate(sortedHistory[0].occurrenceDate)

                    // If we have a report BEFORE the official start date, expand the window
                    if (!effectiveStartDate || firstReportDate < effectiveStartDate) {
                        effectiveStartDate = firstReportDate
                    }
                }
            }

            if (effectiveStartDate) {
                futureOccurrences = futureOccurrences.filter(o => o.formatDate(o.occurrenceDate) >= effectiveStartDate)
            }
        }

        // Load Suspensions
        if (enrollment.id) {
            suspensions.value = await SuspensionService.getSuspensions(enrollment.id)
        }

        // 5. Merge and Sort
        // We prioritize historical (report-based) occurrences because they represent confirmed attendance
        const occurrenceMap = new Map<string, ClassOccurrence>()

        // Add future ones first
        futureOccurrences.forEach(o => {
            if (o.id) occurrenceMap.set(o.id, o)
        })

        // Overwrite/Add historical ones (they are the source of truth for the past)
        historicalOccurrences.forEach(o => {
            if (o.id) occurrenceMap.set(o.id, o)
        })

        transferredTargetOccurrences.forEach(o => {
            if (o.id) occurrenceMap.set(o.id, o)
        })

        // 5a. Filter out "Rescheduled" stubs
        // We look at allReports (the source data for reportsWithDetails)
        // 5a. Filter out "Rescheduled" stubs
        // We look at allReports (the source data for reportsWithDetails)
        const rescheduledOccIds = new Set(
            allReports.value
                .filter(r => r.absence_reason === 'rescheduled' || (r.attendance_status === 'absent' && r.absence_reason === 'rescheduled'))
                .map(r => r.class_occurrence_id)
        )

        // Convert back to array, filter, and sort
        const merged = Array.from(occurrenceMap.values()).filter(occ => {
            // Filter by ID
            if (rescheduledOccIds.has(occ.id)) return false
            if (effectiveTransferTargets.value.some(target => target.is_effective_target && target.source_occurrence_id === occ.id)) return false
            // Check if occ itself has a rescheduled status (though usually it's in the report)
            if (occ.status === 'rescheduled') return false
            return true
        })
        merged.sort((a, b) => {
            const dateA = new Date(a.occurrenceDate).getTime()
            const dateB = new Date(b.occurrenceDate).getTime()
            if (dateA !== dateB) return dateA - dateB

            const timeA = a.effectiveStartTime || ''
            const timeB = b.effectiveStartTime || ''
            return timeA.localeCompare(timeB)
        })

        occurrences.value = merged

        // 6. A lesson date requested by the extension wins; otherwise auto-select the nearest occurrence.
        const requested = requestedDate.value
            ? pickOccurrenceForDate(merged, requestedDate.value, {
                reportOccurrenceIds: new Set(allReports.value.map(r => r.class_occurrence_id).filter(Boolean)),
                transferTargetIds: new Set(effectiveTransferTargets.value.filter(t => t.is_effective_target).map(t => t.target_occurrence_id)),
                currentSessionId: enrollment.classSessionId,
                requestedOccurrenceId: allReports.value.find(r => r.id === requestedReportId.value)?.class_occurrence_id ?? null,
                requestedSessionId: requestedSessionId.value,
                requestedStartTime: requestedStartTime.value,
                formatDate: DateUtils.formatLocalDate,
            })
            : undefined
        requestedDateMissing.value = Boolean(requestedDate.value && !requested)
        if (requested) {
            await selectOccurrence(requested, { allowCreatePrompt: isEnrollmentActive.value })
        } else if (merged.length > 0) {

            // Find the occurrence with the smallest absolute difference from today (Date + Time)
            const now = new Date()
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

            const pastOccurrences = merged.filter(occ => occ.occurrenceDate.getTime() <= todayStart)
            const futureOccurrences = merged.filter(occ => occ.occurrenceDate.getTime() > todayStart)

            if (pastOccurrences.length > 0) {
                // Find the latest occurrence that is today or in the past
                // pastOccurrences is sorted descending (latest first)
                // But verify sorting logic in merged list just in case
                const sortedPast = [...pastOccurrences].sort((a, b) =>
                    new Date(b.occurrenceDate).getTime() - new Date(a.occurrenceDate).getTime()
                )

                // Prefer the one closest to now but ONLY in the past/today
                // Actually usually we just want "Latest Past" which is index 0 of sorted descending
                const latestPast = sortedPast[0]

                if (latestPast) {
                    await selectOccurrence(latestPast, { allowCreatePrompt: isEnrollmentActive.value })
                }
            } else if (futureOccurrences.length > 0) {
                // Only if no past history at all (new student?), revert to earliest upcoming
                const earliestFuture = futureOccurrences[0]
                if (earliestFuture) {
                    await selectOccurrence(earliestFuture, { allowCreatePrompt: isEnrollmentActive.value })
                }
            }
        }

    } catch (error) {
        console.error('Failed to load occurrences:', error)
        loadError.value = t('report.list_load_error')
    } finally {
        loading.value = false
    }
}

async function selectOccurrence(
    occurrence: ClassOccurrence,
    options: { allowCreatePrompt?: boolean } = {}
) {
    const enrollmentId = route.params.enrollmentId
    if (typeof enrollmentId !== 'string' || !occurrence.id) return
    const request = ++reportSelectionRequest
    const isCurrent = () => request === reportSelectionRequest && route.params.enrollmentId === enrollmentId
    try {
        const saveSucceeded = await reportEditorRef.value?.saveNow({ reason: 'switch' })
        if (!isCurrent() || saveSucceeded === false) return
        reportLoading.value = true
        pendingOccurrence.value = null
        showCreateConfirm.value = false
        const allowCreatePrompt = options.allowCreatePrompt ?? true
        // Get or create report for this occurrence
        // Check if report was already there or if it's new (via presence in allReports)
        const hasExistingReport = allReports.value.some(r => r.class_occurrence_id === occurrence.id)

        // Create explicit Create method for manual creation
        if (!hasExistingReport && allowCreatePrompt && isMissingTransferredOccurrence(occurrence.id)) {
            selectedOccurrence.value = occurrence
            selectedReport.value = null
            subscribeToReport(null)
            return
        }

        if (!hasExistingReport && allowCreatePrompt) {
            // Store pending occurrence and show modal
            pendingOccurrence.value = occurrence
            showCreateConfirm.value = true
            return
        } else if (hasExistingReport) {
            // Just fetch existing
            const report = await ReportQueryService.getReport(enrollmentId, occurrence.id)
            if (!isCurrent()) return
            if (report && (report.enrollmentId !== enrollmentId || report.classOccurrenceId !== occurrence.id)) throw new Error('Report selection mismatch')
            selectedOccurrence.value = occurrence
            selectedReport.value = report
        } else {
            selectedOccurrence.value = occurrence
            selectedReport.value = null
        }

        const currentReportId = selectedReport.value?.id
        subscribeToReport(currentReportId ?? null)

    } catch (error) {
        if (isCurrent()) reportError(error, 'report.list_load_error')
    } finally {
        if (isCurrent()) reportLoading.value = false
    }
}

function handleSaveSuccess(updatedReport: OccurrenceReportDTO) {
    if (selectedReport.value) {
        selectedReport.value.applyDTO(updatedReport)
    }

    void switchToListView() // Refresh list view data
    viewMode.value = 'calendar' // But keep calendar active
}

function handleReportRestored(restoredReport: OccurrenceReportDTO) {
    if (selectedReport.value) {
        selectedReport.value = new OccurrenceReport(restoredReport)
    }
    feedback.success('report.editor.restore_success')
    void switchToListView()
    viewMode.value = 'calendar'
}

function handleSaveError(error: string) {
    console.error('Report editor save failed:', error)
}

function handleDeleted() {
    feedback.success('report.editor.delete_success')
    selectedReport.value = null
    selectedOccurrence.value = null
    void loadOccurrences() // Full reload to catch progress changes and remove report
}

function handleConflict(serverReport: OccurrenceReportDTO, localReport: OccurrenceReportDTO) {
    conflictReportId.value = serverReport.id || null
    conflictServerVersion.value = serverReport.version
    conflictLocalVersion.value = localReport.version
    conflictServerReport.value = serverReport
    conflictLocalReport.value = localReport
    showConflictModal.value = true
}

function closeConflictModal() {
    showConflictModal.value = false
}

async function resolveConflict(resolvedContent: OccurrenceReportDTO) {
    if (!selectedReport.value) return

    try {
        reportLoading.value = true
        const report = await ReportCommandService.resolveConflict(
            selectedReport.value.id!,
            resolvedContent,
            authStore.user?.id,
            conflictServerVersion.value
        )

        selectedReport.value = report
        reportEditorRef.value?.replaceWithCanonicalReport(report.toDTO())
        showConflictModal.value = false

        // Show success toast
        feedback.success('report.save_success')
    } catch (error) {
        console.error('Failed to resolve conflict:', error)
        reportError(error, 'report.resolve_conflict_error')
    } finally {
        reportLoading.value = false
    }
}
</script>

<style scoped></style>
