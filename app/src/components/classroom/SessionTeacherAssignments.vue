<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AssignmentRow from '@/components/rbac/AssignmentRow.vue'
import EffectiveTeachingRoles from '@/components/rbac/EffectiveTeachingRoles.vue'
import SearchableSelect from '@/components/ui/SearchableSelect.vue'
import { paginateTeacherAssignments } from '@/utils/teacherAssignmentHistory'
import { assignmentIssues, draftState, isHistory, type DraftState, type TeacherAssignmentDraft } from '@/utils/teacherAssignmentDraft'

type Option = { value: string, label: string }

const drafts = defineModel<TeacherAssignmentDraft[]>({ required: true })
const props = defineProps<{
    teacherOptions: Option[]
    roleOptions: Option[]
    today: string
    disabled?: boolean
    addDisabled?: boolean
    sessionId?: string
    linkedUserId: (teacherId: string) => string | undefined
    roleCatalogError?: boolean
}>()
const emit = defineEmits<{ add: [], retryCatalog: [] }>()
const { t, locale } = useI18n()

const PAGE_SIZE = 10
const showHistory = ref(false)
const page = ref(1)
const openKey = ref<number | null>(null)
const showErrors = ref(false)

const current = computed(() => drafts.value.filter(draft => !isHistory(draft, props.today)))
const history = computed(() => drafts.value.filter(draft => isHistory(draft, props.today)))
const view = computed(() => paginateTeacherAssignments(showHistory.value ? history.value : current.value, page.value, PAGE_SIZE))

const tones: Record<DraftState, 'brand' | 'info' | 'neutral' | 'warning' | 'danger'> = {
    new: 'info', active: 'brand', scheduled: 'info', ended: 'neutral', ending: 'warning', removing_end: 'danger', removing_delete: 'danger'
}
const key = (name: string) => `classroom.assignment_editor.${name}`
const label = (options: Option[], value: string, fallback: string) => options.find(option => option.value === value)?.label || t(key(fallback))
const teacherName = (draft: TeacherAssignmentDraft) => label(props.teacherOptions, draft.teacher_id, 'no_teacher')
const roleName = (draft: TeacherAssignmentDraft) => label(props.roleOptions, draft.role_id, 'no_role')

function formatDate(value: string) {
    const [year, month, day] = value.split('-').map(Number)
    return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(year!, month! - 1, day))
}
function period(draft: TeacherAssignmentDraft) {
    return t('classroom.role_assignments.validity', {
        from: draft.effective_from ? formatDate(draft.effective_from) : '—',
        to: draft.effective_to ? formatDate(draft.effective_to) : t('classroom.role_assignments.no_end_date')
    })
}
const issues = (draft: TeacherAssignmentDraft) => assignmentIssues(draft, drafts.value, props.today)
/** Errors wait until the row is closed or a save is tried, so a half-typed row is not scolded. */
const visibleErrors = (draft: TeacherAssignmentDraft) => showErrors.value || openKey.value !== draft.key ? issues(draft).errors : []

const fieldId = (draft: TeacherAssignmentDraft, field: string) => `teacher-assignment-${field}-${draft.key}`

function toggle(draft: TeacherAssignmentDraft) {
    openKey.value = openKey.value === draft.key ? null : draft.key
}
function selectTab(past: boolean) {
    showHistory.value = past
    page.value = 1
    openKey.value = null
}
function remove(draft: TeacherAssignmentDraft) {
    if (openKey.value === draft.key) openKey.value = null
    if (draft.saved) draft.removed = true
    else drafts.value = drafts.value.filter(item => item.key !== draft.key)
}

async function reveal(draft: TeacherAssignmentDraft, field: string) {
    showHistory.value = isHistory(draft, props.today)
    const list = showHistory.value ? history.value : current.value
    page.value = Math.floor(list.findIndex(item => item.key === draft.key) / PAGE_SIZE) + 1
    openKey.value = draft.key
    await nextTick()
    const target = document.getElementById(fieldId(draft, field))
    target?.scrollIntoView?.({ block: 'nearest' })
    target?.focus()
}

/** Called after a row is appended, to open it where the user can type. */
function open(draft: TeacherAssignmentDraft) {
    return reveal(draft, 'teacher')
}
/** True when every row can be saved; otherwise shows the first one that cannot. */
function validate() {
    const invalid = drafts.value.find(draft => issues(draft).errors.length)
    showErrors.value = Boolean(invalid)
    if (!invalid) return true
    const error = issues(invalid).errors[0]
    void reveal(invalid, error === 'teacher' ? 'teacher' : error === 'range' ? 'end' : 'start')
    return false
}
defineExpose({ open, validate })
</script>

<template>
    <div class="space-y-3">
        <div class="flex flex-wrap gap-2 rounded-xl bg-surface-muted p-1">
            <button type="button" class="min-h-11 rounded-lg px-3 text-xs font-bold transition-colors" :aria-pressed="!showHistory"
                :class="!showHistory ? 'bg-surface-raised text-brand-ink shadow-sm' : 'text-ink-muted hover:text-ink'" @click="selectTab(false)">
                {{ t('classroom.teacher_assignments_current_upcoming') }} ({{ current.length }})
            </button>
            <button v-if="history.length" type="button" class="min-h-11 rounded-lg px-3 text-xs font-bold transition-colors" :aria-pressed="showHistory"
                :class="showHistory ? 'bg-surface-raised text-brand-ink shadow-sm' : 'text-ink-muted hover:text-ink'" @click="selectTab(true)">
                {{ t('classroom.teacher_assignments_history') }} ({{ history.length }})
            </button>
        </div>

        <div v-if="roleCatalogError" role="alert" class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger-ink">
            <span>{{ t('rbac.teacher_assignment_role_catalog_failed') }}</span>
            <button type="button" class="min-h-11 rounded-lg px-3 underline" @click="emit('retryCatalog')">{{ t('rbac.platform_teaching_assignments.retry') }}</button>
        </div>

        <ul v-if="view.items.length" class="space-y-2">
            <AssignmentRow v-for="draft in view.items" :key="draft.key" :data-test="`assignment-${draft.key}`"
                :name="teacherName(draft)" :role="roleName(draft)" :period="period(draft)"
                :status="t(key(`state_${draftState(draft, today)}`))" :tone="tones[draftState(draft, today)]" :muted="draft.removed">
                <template #note>
                    <p v-for="error in visibleErrors(draft)" :key="error" role="alert" class="mt-1 text-xs font-bold text-danger-ink">{{ t(key(`error_${error}`)) }}</p>
                    <p v-for="warning in issues(draft).warnings" :key="warning" class="mt-1 text-xs font-semibold text-warning-ink">{{ t(key(`warning_${warning}`)) }}</p>
                </template>
                <template #actions>
                    <button v-if="draft.removed" type="button" data-test="assignment-undo" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink hover:bg-surface disabled:opacity-50"
                        :disabled="disabled" :aria-label="t(key('undo_named'), { name: teacherName(draft) })" @click="draft.removed = false">{{ t(key('undo')) }}</button>
                    <template v-else>
                        <button type="button" data-test="assignment-edit" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink-muted hover:bg-surface"
                            :aria-expanded="openKey === draft.key" :aria-controls="openKey === draft.key ? fieldId(draft, 'panel') : undefined"
                            :aria-label="t(key(openKey === draft.key ? 'collapse_named' : 'edit_named'), { name: teacherName(draft) })" @click="toggle(draft)">
                            {{ t(key(openKey === draft.key ? 'collapse' : 'edit')) }}
                        </button>
                        <button v-if="!isHistory(draft, today)" type="button" data-test="assignment-remove" class="min-h-11 rounded-xl border border-danger-ink/30 px-3 text-sm font-bold text-danger-ink hover:bg-danger-soft disabled:opacity-50"
                            :disabled="disabled" :aria-label="t(key('remove_named'), { name: teacherName(draft) })" @click="remove(draft)">{{ t('common.remove') }}</button>
                    </template>
                </template>

                <div v-if="openKey === draft.key" :id="fieldId(draft, 'panel')" class="space-y-3 border-t border-line p-3">
                    <div class="grid gap-3 sm:grid-cols-2">
                        <div class="min-w-0">
                            <label class="mb-1 block text-xs font-bold text-ink-muted" :for="fieldId(draft, 'teacher')">{{ t('classroom.teacher') }}</label>
                            <SearchableSelect :id="fieldId(draft, 'teacher')" v-model="draft.teacher_id" :options="teacherOptions" :placeholder="t('classroom.teacher_search_placeholder')" :disabled="disabled" />
                        </div>
                        <div class="min-w-0">
                            <label class="mb-1 block text-xs font-bold text-ink-muted" :for="fieldId(draft, 'role')">{{ t('classroom.teacher_role') }}</label>
                            <SearchableSelect :id="fieldId(draft, 'role')" v-model="draft.role_id" :options="roleOptions" :placeholder="t('classroom.teacher_role_placeholder')" :disabled="disabled || roleCatalogError || !roleOptions.length" />
                        </div>
                        <div class="min-w-0">
                            <label class="mb-1 block text-xs font-bold text-ink-muted" :for="fieldId(draft, 'start')">{{ t('common.start_date') }}</label>
                            <input :id="fieldId(draft, 'start')" v-model="draft.effective_from" type="date" required :disabled="disabled" class="min-h-11 w-full rounded-lg border-line-strong text-sm focus:border-brand-500 focus:ring-brand-500 disabled:bg-surface-muted">
                        </div>
                        <div class="min-w-0">
                            <label class="mb-1 block text-xs font-bold text-ink-muted" :for="fieldId(draft, 'end')">{{ t('common.end_date') }}</label>
                            <div class="flex gap-2">
                                <input :id="fieldId(draft, 'end')" v-model="draft.effective_to" type="date" :disabled="disabled" class="min-h-11 min-w-0 flex-1 rounded-lg border-line-strong text-sm focus:border-brand-500 focus:ring-brand-500 disabled:bg-surface-muted">
                                <button v-if="draft.effective_to" type="button" class="min-h-11 shrink-0 rounded-lg px-3 text-xs font-bold text-ink-muted hover:bg-surface-muted" :disabled="disabled" @click="draft.effective_to = null">{{ t('common.clear') }}</button>
                            </div>
                        </div>
                    </div>
                    <p v-if="draft.teacher_id && !linkedUserId(draft.teacher_id)" role="status" class="text-xs leading-5 text-warning-ink">{{ t('rbac.teacher_assignment_unlinked') }}</p>
                    <template v-else>
                        <p class="text-xs leading-5 text-ink-muted">{{ t('rbac.teacher_assignment_role_grant_notice') }}</p>
                        <EffectiveTeachingRoles v-if="sessionId && linkedUserId(draft.teacher_id)" :user-id="linkedUserId(draft.teacher_id)!" scope-type="class_session" :scope-id="sessionId" :effective-date="draft.effective_from" />
                    </template>
                </div>
            </AssignmentRow>
        </ul>
        <div v-else class="rounded-xl border border-dashed border-line px-4 py-6 text-center text-xs font-bold text-ink-muted">{{ t('classroom.no_teachers_assigned') }}</div>

        <div v-if="view.pageCount > 1" class="flex items-center justify-between border-t border-line pt-3 text-xs font-bold text-ink-muted">
            <button type="button" class="min-h-11 rounded-lg px-3 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40" :disabled="view.page <= 1" @click="page = view.page - 1">{{ t('classroom.teacher_assignments_previous_page') }}</button>
            <span>{{ t('classroom.teacher_assignments_page', { page: view.page, pages: view.pageCount }) }}</span>
            <button type="button" class="min-h-11 rounded-lg px-3 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40" :disabled="view.page >= view.pageCount" @click="page = view.page + 1">{{ t('classroom.teacher_assignments_next_page') }}</button>
        </div>

        <button type="button" data-test="assignment-add" :disabled="addDisabled" class="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong text-sm font-bold text-ink-muted transition-colors hover:border-brand-500 hover:text-brand-ink disabled:cursor-not-allowed disabled:opacity-50" @click="emit('add')">
            <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" /></svg>
            {{ t('classroom.copy.add_teacher_assignment') }}
        </button>
    </div>
</template>
