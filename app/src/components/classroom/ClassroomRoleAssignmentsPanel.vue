<script setup lang="ts">
import AssignmentRow from '@/components/rbac/AssignmentRow.vue'
import { useFeedback } from '@/composables/useFeedback'
import { confirmAction } from '@/composables/useConfirm'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { describeError } from '@/services/errors/describeError'
import { useI18n } from 'vue-i18n'
import SearchableSelect from '@/components/ui/SearchableSelect.vue'
import Pagination from '@/components/ui/Pagination.vue'
import EffectiveTeachingRoles from '@/components/rbac/EffectiveTeachingRoles.vue'
import type { RoleDTO } from '@/models/Rbac'
import { AuthUserSearchService, type AuthUserSearchResultDTO } from '@/services/auth/AuthUserSearchService'
import { ClassroomRoleAssignmentService, type ClassroomRoleAssignmentDTO } from '@/services/rbac/ClassroomRoleAssignmentService'
import { RoleService } from '@/services/rbac/RoleService'
import { roleDisplayName } from '@/utils/roleDisplay'

const props = defineProps<{
    classroomId?: string | null
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()
const loading = ref(false)
const saving = ref(false)
const canRead = ref(true)
const canManage = ref(false)
const canListUsers = ref(false)
const assignments = ref<ClassroomRoleAssignmentDTO[]>([])
const assignmentTotal = ref(0)
const roles = ref<RoleDTO[]>([])
const userOptions = ref<AuthUserSearchResultDTO[]>([])
const userSearchQuery = ref('')
const userSearchLoading = ref(false)
const userSearchError = ref(false)
const page = ref(1)
const pageSize = 10
const isFormOpen = ref(false)
const editingAssignment = ref<ClassroomRoleAssignmentDTO | null>(null)
const selectedUserId = ref('')
const selectedRoleId = ref('')
const effectiveFrom = ref(localToday())
const effectiveTo = ref('')
const formError = ref('')
const formRequestId = ref<string | null>(null)

function showFormError(error: unknown) {
    const description = describeError(error)
    formError.value = description.i18nKey
    formRequestId.value = description.requestId
}
let searchTimer: ReturnType<typeof setTimeout> | null = null
let searchSequence = 0

const roleOptions = computed(() => roles.value.map(role => ({
    value: role.id,
    label: roleDisplayName(role, key => t(key)),
    searchText: `${role.code ?? ''} ${role.name} ${role.description ?? ''}`,
    description: role.is_builtin ? t('rbac.builtin') : undefined
})))
const assignmentStart = computed(() => (page.value - 1) * pageSize)

/** The listed assignments, led by an empty entry while one is being added. */
const entries = computed(() => [
    ...(isFormOpen.value && !editingAssignment.value ? [null] : []),
    ...(loading.value ? [] : assignments.value)
])
const isEditing = (assignment: ClassroomRoleAssignmentDTO | null) =>
    isFormOpen.value && (assignment ? editingAssignment.value?.id === assignment.id : !editingAssignment.value)
const statusTone = { active: 'brand', scheduled: 'info', expired: 'neutral' } as const

function localToday() {
    const now = new Date()
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    return localDate.toISOString().slice(0, 10)
}

function userLabel(user: AuthUserSearchResultDTO) {
    const name = user.display_name?.trim()
    return name ? `${name} · ${user.email}` : user.email
}

function assignmentUserLabel(assignment: ClassroomRoleAssignmentDTO) {
    const displayName = assignment.user?.display_name?.trim()
    return displayName || assignment.user?.email || assignment.user_id
}

function assignmentRoleLabel(assignment: ClassroomRoleAssignmentDTO) {
    const role = roles.value.find(item => item.id === assignment.role_id) ?? assignment.roles
    if (!role) return assignment.role_id
    return roleDisplayName(role, key => t(key))
}

function formatDate(value: string) {
    const [year, month, day] = value.split('-').map(Number)
    return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'short', day: 'numeric' }).format(new Date(year, month - 1, day))
}

function assignmentStatus(assignment: ClassroomRoleAssignmentDTO) {
    const today = localToday()
    if (assignment.effective_from > today) return 'scheduled'
    if (assignment.effective_to && assignment.effective_to < today) return 'expired'
    return 'active'
}

function statusLabel(status: string) {
    return t(`classroom.role_assignments.status_${status}`)
}

function clearForm() {
    isFormOpen.value = false
    editingAssignment.value = null
    selectedUserId.value = ''
    selectedRoleId.value = ''
    effectiveFrom.value = localToday()
    effectiveTo.value = ''
    userOptions.value = []
    formError.value = ''
    formRequestId.value = null
}

function openCreateForm() {
    clearForm()
    selectedRoleId.value = roles.value.find(role => role.code === 'teacher')?.id ?? ''
    isFormOpen.value = true
}

function openEditForm(assignment: ClassroomRoleAssignmentDTO) {
    editingAssignment.value = assignment
    selectedUserId.value = assignment.user_id
    selectedRoleId.value = assignment.role_id
    effectiveFrom.value = assignment.effective_from
    effectiveTo.value = assignment.effective_to ?? ''
    if (assignment.user?.email) {
        userOptions.value = [{
            id: assignment.user_id,
            email: assignment.user.email,
            display_name: assignment.user.display_name
        }]
    }
    formError.value = ''
    formRequestId.value = null
    isFormOpen.value = true
}

function searchAccounts(query: string) {
    if (searchTimer) clearTimeout(searchTimer)
    const requestId = ++searchSequence
    const normalized = query.trim()
    userSearchQuery.value = normalized
    userSearchError.value = false
    if (!normalized) {
        userOptions.value = []
        userSearchLoading.value = false
        return
    }
    userSearchLoading.value = true
    searchTimer = setTimeout(async () => {
        try {
            const results = await AuthUserSearchService.searchUsers(normalized)
            if (requestId === searchSequence) userOptions.value = results
        } catch {
            if (requestId === searchSequence) userSearchError.value = true
        } finally {
            if (requestId === searchSequence) userSearchLoading.value = false
        }
    }, 250)
}

async function loadAssignments() {
    if (!props.classroomId) return
    loading.value = true
    try {
        const result = await ClassroomRoleAssignmentService.list(props.classroomId, page.value, pageSize)
        assignments.value = result.data
        assignmentTotal.value = result.total
        canListUsers.value = result.canListUsers
        canRead.value = true
    } catch {
        canRead.value = false
        assignments.value = []
        assignmentTotal.value = 0
    } finally {
        loading.value = false
    }
}

async function loadPanel() {
    clearForm()
    page.value = 1
    if (!props.classroomId) {
        canRead.value = false
        canManage.value = false
        canListUsers.value = false
        assignments.value = []
        roles.value = []
        return
    }
    canManage.value = await RoleService.canManageRoleScope('classroom', props.classroomId).catch(() => false)
    const results = await Promise.allSettled([
        ClassroomRoleAssignmentService.list(props.classroomId, 1, pageSize),
        RoleService.getRolesForScope({ domain: 'teaching', scopeType: 'classroom', scopeId: props.classroomId })
    ])
    const assignmentResult = results[0]
    if (assignmentResult.status === 'fulfilled') {
        assignments.value = assignmentResult.value.data
        assignmentTotal.value = assignmentResult.value.total
        canListUsers.value = assignmentResult.value.canListUsers
        canRead.value = true
    } else {
        assignments.value = []
        assignmentTotal.value = 0
        canListUsers.value = false
        canRead.value = false
    }
    roles.value = results[1].status === 'fulfilled' ? results[1].value : []
}

async function submitAssignment() {
    if (!props.classroomId || !canManage.value || !canListUsers.value || !selectedUserId.value || !selectedRoleId.value || !effectiveFrom.value) return
    if (effectiveTo.value && effectiveTo.value < effectiveFrom.value) {
        formError.value = 'classroom.role_assignments.invalid_date_range'
        return
    }
    saving.value = true
    formError.value = ''
    formRequestId.value = null
    try {
        const isNewAssignment = !editingAssignment.value
        const capabilities = await RoleService.getCapabilities()
        const input = {
            user_id: selectedUserId.value,
            role_id: selectedRoleId.value,
            effective_from: effectiveFrom.value,
            effective_to: effectiveTo.value || null,
            expected_epoch: capabilities.epoch
        }
        if (editingAssignment.value) {
            await ClassroomRoleAssignmentService.update(props.classroomId, editingAssignment.value.id, input)
        } else {
            await ClassroomRoleAssignmentService.create(props.classroomId, input)
        }
        feedback.success(editingAssignment.value ? 'classroom.role_assignments.updated' : 'classroom.role_assignments.created')
        clearForm()
        if (isNewAssignment && assignmentStart.value >= assignmentTotal.value) page.value = Math.max(1, Math.ceil((assignmentTotal.value + 1) / pageSize))
        await loadAssignments()
    } catch (error: any) {
        if (error?.code === 'CLASSROOM_ROLE_ASSIGNMENT_OVERLAP') {
            formError.value = 'classroom.role_assignments.overlap'
        } else {
            showFormError(error)
        }
    } finally {
        saving.value = false
    }
}

async function revokeAssignment(assignment: ClassroomRoleAssignmentDTO) {
    if (!props.classroomId || !(await confirmAction({ message: t('classroom.role_assignments.confirm_revoke', { user: assignmentUserLabel(assignment), role: assignmentRoleLabel(assignment) }), confirmText: t('common.remove'), isDangerous: true }))) return
    saving.value = true
    try {
        const capabilities = await RoleService.getCapabilities()
        await ClassroomRoleAssignmentService.delete(props.classroomId, assignment.id, capabilities.epoch)
        feedback.success('classroom.role_assignments.revoked')
        if (assignments.value.length === 1 && page.value > 1) page.value -= 1
        await loadAssignments()
    } catch (error: any) {
        showFormError(error)
    } finally {
        saving.value = false
    }
}

watch(page, () => { clearForm(); void loadAssignments() })
watch(() => props.classroomId, () => { void loadPanel() })
onMounted(() => { void loadPanel() })
onBeforeUnmount(() => { if (searchTimer) clearTimeout(searchTimer) })
</script>

<template>
    <section class="mx-auto max-w-5xl space-y-5" aria-labelledby="classroom-role-assignments-title">
        <header class="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-soft/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div class="min-w-0">
                <h4 id="classroom-role-assignments-title" class="text-lg font-black text-ink">{{ t('classroom.role_assignments.title') }}</h4>
                <p class="mt-1 max-w-3xl text-sm leading-6 text-ink-muted">{{ t('classroom.role_assignments.scope_hint') }}</p>
            </div>
            <button v-if="canManage" type="button" class="min-h-11 shrink-0 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-black text-white shadow-sm hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" :disabled="!canListUsers || !roles.length || loading" @click="openCreateForm">
                {{ t('classroom.role_assignments.add') }}
            </button>
        </header>

        <p v-if="!classroomId" class="rounded-xl border border-warning-ink/30 bg-warning-soft px-4 py-3 text-sm font-bold leading-6 text-warning-ink">{{ t('classroom.role_assignments.save_room_first') }}</p>
        <p v-else-if="!canRead" class="rounded-xl border border-warning-ink/30 bg-warning-soft px-4 py-3 text-sm font-bold leading-6 text-warning-ink">{{ t('errors.permission_required_for_settings') }}</p>
        <p v-else-if="canManage && !canListUsers" class="rounded-xl border border-warning-ink/30 bg-warning-soft px-4 py-3 text-sm font-bold leading-6 text-warning-ink">{{ t('classroom.role_assignments.directory_permission_required') }}</p>

        <p v-if="formError && !isFormOpen" role="alert" class="rounded-xl border border-danger-ink/30 bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{{ t(formError) }} <span v-if="formRequestId">{{ t('errors.request_reference', { id: formRequestId }) }}</span></p>

        <div v-if="canRead" class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-sm font-black text-ink">{{ t('classroom.role_assignments.list_title') }}</h5>
                <span class="text-xs font-bold text-ink-muted">{{ t('classroom.role_assignments.assignment_count', { count: assignmentTotal }) }}</span>
            </div>
            <div v-if="loading" class="rounded-2xl border border-line bg-surface p-8 text-center text-sm font-bold text-ink-muted" role="status" aria-live="polite">{{ t('common.loading') }}</div>
            <div v-else-if="!entries.length" class="rounded-2xl border border-dashed border-line-strong bg-surface px-4 py-10 text-center">
                <p class="font-bold text-ink-muted">{{ t('classroom.role_assignments.empty_title') }}</p>
                <p class="mt-1 text-sm text-ink-muted">{{ t(canManage ? 'classroom.role_assignments.empty_manage_hint' : 'classroom.role_assignments.empty_read_hint') }}</p>
            </div>
            <ul v-if="entries.length" class="space-y-2" :aria-label="t('classroom.role_assignments.list_title')">
                <template v-for="assignment in entries" :key="assignment?.id ?? 'new'">
                    <AssignmentRow :blank="!assignment" :name="assignment ? assignmentUserLabel(assignment) : ''" :role="assignment ? assignmentRoleLabel(assignment) : ''"
                        :period="assignment ? t('classroom.role_assignments.validity', { from: formatDate(assignment.effective_from), to: assignment.effective_to ? formatDate(assignment.effective_to) : t('classroom.role_assignments.no_end_date') }) : ''"
                        :status="assignment ? statusLabel(assignmentStatus(assignment)) : ''" :tone="assignment ? statusTone[assignmentStatus(assignment)] : 'neutral'">
                        <template v-if="assignment?.user?.email && assignment.user.display_name" #note>
                            <p class="truncate text-xs text-ink-muted">{{ assignment.user.email }}</p>
                        </template>
                        <template v-if="assignment && canManage && canListUsers" #actions>
                            <button type="button" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:opacity-50" :disabled="saving" :aria-expanded="isEditing(assignment)" @click="isEditing(assignment) ? clearForm() : openEditForm(assignment)">{{ t(isEditing(assignment) ? 'classroom.assignment_editor.collapse' : 'common.edit') }}</button>
                            <button type="button" class="min-h-11 rounded-xl border border-danger-ink/30 px-3 text-sm font-bold text-danger-ink hover:bg-danger-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-ink disabled:opacity-50" :disabled="saving" @click="revokeAssignment(assignment)">{{ t('classroom.role_assignments.revoke') }}</button>
                        </template>
                <form v-if="isEditing(assignment) && canManage && canListUsers" class="space-y-4 p-4 sm:p-5" :class="{ 'border-t border-line': assignment }" @submit.prevent="submitAssignment">
                    <div class="flex items-center justify-between gap-3">
                        <h5 class="font-black text-ink">{{ t(editingAssignment ? 'classroom.role_assignments.edit_title' : 'classroom.role_assignments.add_title') }}</h5>
                        <button type="button" class="min-h-11 min-w-11 rounded-lg px-3 text-sm font-bold text-ink-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600" @click="clearForm">{{ t('common.cancel') }}</button>
                    </div>
                    <div class="grid gap-4 sm:grid-cols-2">
                        <div class="min-w-0 space-y-2">
                            <span class="text-sm font-bold text-ink-muted">{{ t('classroom.role_assignments.account') }}</span>
                            <SearchableSelect v-model="selectedUserId" :options="userOptions.map(user => ({ value: user.id, label: userLabel(user), searchText: `${user.email} ${user.display_name ?? ''}` }))" remote-search :loading="userSearchLoading" :no-results-text="!userSearchQuery ? t('classroom.role_assignments.user_search_hint') : userSearchError ? t('classroom.role_assignments.user_search_failed') : t('classroom.role_assignments.no_users_found')" :loading-text="t('common.loading')" :placeholder="t('classroom.role_assignments.search_account')" :aria-label="t('classroom.role_assignments.account')" @search="searchAccounts" />
                            <span class="block text-xs leading-5 text-ink-muted">{{ t('classroom.role_assignments.account_search_hint') }}</span>
                        </div>
                        <div class="min-w-0 space-y-2">
                            <span class="text-sm font-bold text-ink-muted">{{ t('classroom.role_assignments.role') }}</span>
                            <SearchableSelect v-model="selectedRoleId" :options="roleOptions" :placeholder="t('classroom.role_assignments.select_role')" :aria-label="t('classroom.role_assignments.role')" :no-results-text="t('classroom.role_assignments.no_roles')" />
                        </div>
                        <label class="space-y-2">
                            <span class="text-sm font-bold text-ink-muted">{{ t('classroom.role_assignments.effective_from') }}</span>
                            <input v-model="effectiveFrom" type="date" required class="min-h-11 w-full rounded-xl border-line-strong focus:border-brand-600 focus:ring-brand-600">
                        </label>
                        <label class="space-y-2">
                            <span class="text-sm font-bold text-ink-muted">{{ t('classroom.role_assignments.effective_to') }}</span>
                            <input v-model="effectiveTo" type="date" class="min-h-11 w-full rounded-xl border-line-strong focus:border-brand-600 focus:ring-brand-600">
                        </label>
                    </div>
                    <EffectiveTeachingRoles v-if="selectedUserId && classroomId" :user-id="selectedUserId" scope-type="classroom" :scope-id="classroomId" />
                    <p v-if="formError" role="alert" class="rounded-xl border border-danger-ink/30 bg-danger-soft px-3 py-2 text-sm font-bold text-danger-ink">{{ t(formError) }} <span v-if="formRequestId">{{ t('errors.request_reference', { id: formRequestId }) }}</span></p>
                    <div class="flex flex-col-reverse justify-end gap-2 sm:flex-row">
                        <button type="button" class="min-h-11 rounded-xl px-4 py-2 text-sm font-bold text-ink-muted hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong" :disabled="saving" @click="clearForm">{{ t('common.cancel') }}</button>
                        <button type="submit" class="min-h-11 rounded-xl bg-brand-700 px-5 py-2 text-sm font-black text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:opacity-50" :disabled="saving || !selectedUserId || !selectedRoleId || !effectiveFrom">
                            {{ saving ? t('common.loading') : t('common.save') }}
                        </button>
                    </div>
                </form>
                    </AssignmentRow>
                </template>
            </ul>
            <Pagination v-if="assignmentTotal > pageSize" v-model="page" :totalItems="assignmentTotal" :perPage="pageSize" />
        </div>
    </section>
</template>
