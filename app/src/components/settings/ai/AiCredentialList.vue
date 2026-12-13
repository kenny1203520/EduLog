<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import AiNotice from '@/components/report/ai/AiNotice.vue'
import ModelPicker from '@/components/settings/ai/ModelPicker.vue'
import { useFeedback } from '@/composables/useFeedback'
import { AiSettingsService, type AiCredentialDTO, type AiModelDTO, type CredentialTestResult } from '@/services/ai/AiSettingsService'

/**
 * Credentials with their models, for personal (`mode="personal"`) or site
 * (`mode="site"`) settings. Secrets are never shown: only the masked hint.
 */
const props = defineProps<{ mode: 'personal' | 'site', defaultModelId?: string | null }>()
const emit = defineEmits<{ (e: 'set-default', modelId: string | null): void }>()
const credentials = defineModel<AiCredentialDTO[]>({ required: true })
const { t } = useI18n()
const { reportError, success } = useFeedback()

const busy = ref<string | null>(null)
const testResult = ref<Record<string, CredentialTestResult>>({})

/** Plain explanation of a failed test; the provider's own words go under 詳細原因. */
function testFailureMessage(result: CredentialTestResult) {
    switch (result.failure) {
        case 'AUTH_FAILED': return t('ai.settings.test_failure.auth')
        case 'RATE_LIMITED': return t('ai.settings.test_failure.rate_limited')
        case 'DATA_POLICY': return t('ai.settings.test_failure.data_policy')
        case 'MODEL_UNSUPPORTED': return t('ai.errors.AI_MODEL_UNSUPPORTED')
        default: return t('ai.settings.test_failed')
    }
}

function testFailureDetail(result: CredentialTestResult) {
    return [result.status ? `HTTP ${result.status}` : null, result.message].filter(Boolean).join(' – ') || null
}
const replacing = ref<Record<string, string>>({})
const baseUrls = ref<Record<string, string>>({})
const newModel = reactive<Record<string, { model_id: string, display_name: string, quota_weight: number, price_input_per_mtok: string, price_output_per_mtok: string }>>({})
const pendingDelete = ref<{ kind: 'credential' | 'model', id: string, label: string } | null>(null)

const site = props.mode === 'site'

type ModelEdit = { display_name: string, quota_weight: number, price_input_per_mtok: string, price_output_per_mtok: string }
const editingId = ref<string | null>(null)
const editDraft = reactive<ModelEdit>({ display_name: '', quota_weight: 1, price_input_per_mtok: '', price_output_per_mtok: '' })
const pickers = ref<Record<string, { reset: () => void, reload: () => Promise<unknown> } | null>>({})

const priceString = (value: number | string | null | undefined) => (value == null || value === '' ? '' : String(value))
const priceValue = (value: string | number) => (value === '' || value == null ? null : Number(value))
/** No price means the cost is unknown, not free. */
const isUnpriced = (model: AiModelDTO) => site && (model.price_input_per_mtok == null || model.price_output_per_mtok == null)
const isFree = (model: AiModelDTO) => site && !isUnpriced(model) && Number(model.price_input_per_mtok) === 0 && Number(model.price_output_per_mtok) === 0

function replaceModel(credentialId: string, updated: AiModelDTO) {
    credentials.value = credentials.value.map((item) => item.id === credentialId ? { ...item, models: item.models.map((m) => m.id === updated.id ? updated : m) } : item)
}

function onPick(credentialId: string, picked: { id: string, name: string, priceInputPerMtok?: number, priceOutputPerMtok?: number } | null) {
    const draft = draftFor(credentialId)
    draft.model_id = picked?.id ?? ''
    draft.display_name = picked?.name ?? ''
    if (site && picked) {
        draft.price_input_per_mtok = priceString(picked.priceInputPerMtok)
        draft.price_output_per_mtok = priceString(picked.priceOutputPerMtok)
    }
}

function startEdit(model: AiModelDTO) {
    editingId.value = model.id
    Object.assign(editDraft, {
        display_name: model.display_name,
        quota_weight: Number(model.quota_weight) || 0,
        price_input_per_mtok: priceString(model.price_input_per_mtok),
        price_output_per_mtok: priceString(model.price_output_per_mtok),
    })
}

async function saveEdit(credential: AiCredentialDTO, model: AiModelDTO) {
    if (!editDraft.display_name.trim()) return
    await run(`model-edit:${model.id}`, async () => {
        const updated = site
            ? await AiSettingsService.updateSiteModel(model.id, {
                display_name: editDraft.display_name.trim(),
                quota_weight: Number(editDraft.quota_weight) || 0,
                price_input_per_mtok: priceValue(editDraft.price_input_per_mtok),
                price_output_per_mtok: priceValue(editDraft.price_output_per_mtok),
            })
            : await AiSettingsService.updateMyModel(model.id, { display_name: editDraft.display_name.trim() })
        replaceModel(credential.id, updated)
        editingId.value = null
        success('ai.settings.saved')
    })
}

async function setFree(credential: AiCredentialDTO, model: AiModelDTO) {
    await run(`model-free:${model.id}`, async () => {
        replaceModel(credential.id, await AiSettingsService.updateSiteModel(model.id, { price_input_per_mtok: 0, price_output_per_mtok: 0 }))
    })
}

function draftFor(credentialId: string) {
    return (newModel[credentialId] ??= { model_id: '', display_name: '', quota_weight: 1, price_input_per_mtok: '', price_output_per_mtok: '' })
}

async function run(key: string, work: () => Promise<void>) {
    busy.value = key
    try { await work() } catch (error) { reportError(error) } finally { busy.value = null }
}

function replaceCredential(updated: AiCredentialDTO) {
    credentials.value = credentials.value.map((item) => item.id === updated.id ? { ...updated, models: item.models } : item)
}

function baseUrlFor(credential: AiCredentialDTO) {
    return baseUrls.value[credential.id] ?? credential.base_url ?? ''
}

function resetAndReloadPicker(credentialId: string) {
    const draft = draftFor(credentialId)
    draft.model_id = ''
    draft.display_name = ''
    pickers.value[credentialId]?.reset()
    void pickers.value[credentialId]?.reload()
}

/** Model chosen for each credential's test; the first model until the teacher picks another. */
const testModelId = ref<Record<string, string>>({})

function testModel(credential: AiCredentialDTO) {
    return credential.models.find((model) => model.id === testModelId.value[credential.id]) ?? credential.models[0]
}

async function test(credential: AiCredentialDTO) {
    const model = testModel(credential)
    if (!model) return
    await run(`test:${credential.id}`, async () => {
        const result = site
            ? await AiSettingsService.testSiteCredential(credential.id, model.model_id)
            : await AiSettingsService.testMyCredential(credential.id, model.model_id)
        testResult.value = { ...testResult.value, [credential.id]: result }
        // Only a rejected key makes the credential invalid (same rule as the server).
        const status = result.ok ? 'active' : result.failure === 'AUTH_FAILED' ? 'invalid' : credential.status
        replaceCredential({ ...credential, status, last_verified_at: result.ok ? new Date().toISOString() : credential.last_verified_at })
    })
}

async function toggle(credential: AiCredentialDTO) {
    const status = credential.status === 'disabled' ? 'active' : 'disabled'
    await run(`toggle:${credential.id}`, async () => {
        replaceCredential(site
            ? await AiSettingsService.updateSiteCredential(credential.id, { status })
            : await AiSettingsService.updateMyCredential(credential.id, { status }))
    })
}

async function saveSecret(credential: AiCredentialDTO) {
    const secret = replacing.value[credential.id]?.trim()
    if (!secret) return
    await run(`secret:${credential.id}`, async () => {
        replaceCredential(site
            ? await AiSettingsService.updateSiteCredential(credential.id, { secret })
            : await AiSettingsService.updateMyCredential(credential.id, { secret }))
        const { [credential.id]: _removed, ...rest } = replacing.value
        replacing.value = rest
        resetAndReloadPicker(credential.id)
        success('ai.settings.saved')
    })
}

async function removeOllamaToken(credential: AiCredentialDTO) {
    await run(`secret:${credential.id}`, async () => {
        replaceCredential(await AiSettingsService.updateMyCredential(credential.id, { secret: null }))
        resetAndReloadPicker(credential.id)
        success('ai.settings.saved')
    })
}

async function saveBaseUrl(credential: AiCredentialDTO) {
    const base_url = baseUrlFor(credential).trim()
    if (!base_url || base_url === credential.base_url) return
    await run(`endpoint:${credential.id}`, async () => {
        const updated = await AiSettingsService.updateMyCredential(credential.id, { base_url })
        replaceCredential(updated)
        baseUrls.value = { ...baseUrls.value, [credential.id]: updated.base_url ?? base_url }
        resetAndReloadPicker(credential.id)
        success('ai.settings.saved')
    })
}

async function addModel(credential: AiCredentialDTO) {
    const draft = draftFor(credential.id)
    if (!draft.model_id.trim()) return
    const input = { model_id: draft.model_id.trim(), display_name: draft.display_name.trim() || draft.model_id.trim() }
    await run(`model:${credential.id}`, async () => {
        const model: AiModelDTO = site
            ? await AiSettingsService.addSiteModel(credential.id, {
                ...input,
                quota_weight: Number(draft.quota_weight) || 0,
                price_input_per_mtok: draft.price_input_per_mtok === '' ? null : Number(draft.price_input_per_mtok),
                price_output_per_mtok: draft.price_output_per_mtok === '' ? null : Number(draft.price_output_per_mtok),
            })
            : await AiSettingsService.addMyModel(credential.id, input)
        credentials.value = credentials.value.map((item) => item.id === credential.id ? { ...item, models: [...item.models, model] } : item)
        newModel[credential.id] = { model_id: '', display_name: '', quota_weight: 1, price_input_per_mtok: '', price_output_per_mtok: '' }
        pickers.value[credential.id]?.reset()
    })
}

async function setModelEnabled(credential: AiCredentialDTO, model: AiModelDTO, enabled: boolean) {
    await run(`model-toggle:${model.id}`, async () => {
        const updated = site
            ? await AiSettingsService.updateSiteModel(model.id, { enabled })
            : await AiSettingsService.updateMyModel(model.id, { enabled })
        replaceModel(credential.id, updated)
    })
}

async function confirmDelete() {
    const target = pendingDelete.value
    if (!target) return
    await run(`delete:${target.id}`, async () => {
        if (target.kind === 'credential') {
            await (site ? AiSettingsService.deleteSiteCredential(target.id) : AiSettingsService.deleteMyCredential(target.id))
            credentials.value = credentials.value.filter((item) => item.id !== target.id)
        } else {
            await (site ? AiSettingsService.deleteSiteModel(target.id) : AiSettingsService.deleteMyModel(target.id))
            credentials.value = credentials.value.map((item) => ({ ...item, models: item.models.filter((model) => model.id !== target.id) }))
        }
    })
    pendingDelete.value = null
}

const statusClass: Record<AiCredentialDTO['status'], string> = {
    active: 'bg-brand-soft text-brand-ink ring-brand-200',
    invalid: 'bg-danger-soft text-danger-ink ring-danger-ink/30',
    disabled: 'bg-surface-muted text-ink-muted ring-line',
}
</script>

<template>
    <div class="space-y-4">
        <p v-if="!credentials.length" class="rounded-2xl border border-dashed border-line-strong p-5 text-sm text-ink-muted">{{ t('ai.settings.no_credentials') }}</p>
        <article v-for="credential in credentials" :key="credential.id" class="rounded-2xl border border-line bg-surface-raised p-5">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                    <h4 class="flex flex-wrap items-center gap-2 font-black text-ink">
                        {{ credential.label }}
                        <span class="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-muted">{{ t(`ai.providers.${credential.provider}`) }}</span>
                        <span class="rounded-full px-2 py-0.5 text-xs font-bold ring-1" :class="statusClass[credential.status]">{{ t(`ai.settings.status.${credential.status}`) }}</span>
                    </h4>
                    <p class="mt-1 text-sm text-ink-muted">
                        <template v-if="credential.auth_type === 'oauth'">{{ t('ai.settings.oauth_connected') }}</template>
                        <template v-else-if="credential.secret_hint">{{ t('ai.settings.key_hint', { hint: credential.secret_hint }) }}</template>
                        <template v-if="credential.base_url"> · {{ credential.base_url }}</template>
                    </p>
                    <p v-if="testResult[credential.id]?.ok" role="status" class="mt-1 text-sm font-bold text-brand-ink">{{ t('ai.settings.test_ok') }}</p>
                    <AiNotice v-else-if="testResult[credential.id]" class="mt-2" live="status" data-testid="credential-test-failure"
                        :tone="testResult[credential.id].failure === 'RATE_LIMITED' || testResult[credential.id].failure === 'DATA_POLICY' ? 'warning' : 'error'"
                        :message="testFailureMessage(testResult[credential.id])" :detail="testFailureDetail(testResult[credential.id])">
                        <template v-if="testResult[credential.id].failure === 'DATA_POLICY'" #actions>
                            <a href="https://openrouter.ai/settings/privacy" target="_blank" rel="noopener noreferrer"
                                class="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-surface-raised px-3 font-semibold text-warning-ink ring-1 ring-warning-ink/30 hover:bg-warning-soft">{{ t('ai.settings.test_failure.open_privacy') }}</a>
                        </template>
                    </AiNotice>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <select v-if="credential.models.length > 1" :value="testModel(credential)?.id" :aria-label="t('ai.settings.test_model')"
                        :data-testid="`test-model-${credential.id}`" :disabled="busy !== null"
                        class="min-h-11 max-w-[14rem] cursor-pointer truncate rounded-xl border border-line-strong bg-surface-raised px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-50"
                        @change="testModelId = { ...testModelId, [credential.id]: ($event.target as HTMLSelectElement).value }">
                        <option v-for="model in credential.models" :key="model.id" :value="model.id">{{ model.display_name }}</option>
                    </select>
                    <button type="button" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink-muted hover:bg-surface disabled:opacity-50"
                        :disabled="!credential.models.length || busy !== null" :title="credential.models.length ? '' : t('ai.settings.test_needs_model')" @click="test(credential)">
                        {{ busy === `test:${credential.id}` ? t('ai.settings.testing') : t('ai.settings.test') }}
                    </button>
                    <span class="inline-flex items-center gap-1 pr-1">
                        <ToggleSwitch :model-value="credential.status !== 'disabled'" :label="t('ai.settings.toggle_provider_label', { name: credential.label })"
                            :disabled="busy !== null" :data-testid="`provider-switch-${credential.id}`" @update:model-value="toggle(credential)" />
                        <span class="text-sm font-bold" :class="credential.status === 'disabled' ? 'text-ink-muted' : 'text-brand-ink'" aria-hidden="true">
                            {{ credential.status === 'disabled' ? t('ai.settings.model_disabled') : t('ai.settings.model_enabled') }}
                        </span>
                    </span>
                    <button type="button" class="min-h-11 rounded-xl border border-danger-ink/30 px-3 text-sm font-bold text-danger-ink hover:bg-danger-soft disabled:opacity-50" :disabled="busy !== null"
                        @click="pendingDelete = { kind: 'credential', id: credential.id, label: credential.label }">{{ t('ai.settings.delete') }}</button>
                </div>
            </div>

            <form v-if="credential.auth_type === 'api_key' || credential.provider === 'ollama'" class="mt-3 flex flex-wrap gap-2" @submit.prevent="saveSecret(credential)">
                <label class="sr-only" :for="`replace-${credential.id}`">{{ credential.provider === 'ollama' ? t('ai.settings.api_key_optional') : t('ai.settings.replace_key') }}</label>
                <input :id="`replace-${credential.id}`" v-model="replacing[credential.id]" type="password" autocomplete="off" maxlength="4096"
                    class="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong px-3 text-sm" :placeholder="credential.provider === 'ollama' ? t('ai.settings.api_key_optional') : t('ai.settings.replace_key')" />
                <button type="submit" class="min-h-11 rounded-xl bg-gray-800 px-3 text-sm font-bold text-white disabled:opacity-50" :disabled="!replacing[credential.id] || busy !== null">{{ t('ai.settings.save') }}</button>
                <button v-if="credential.provider === 'ollama' && credential.auth_type === 'api_key'" type="button" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink-muted disabled:opacity-50" :disabled="busy !== null" @click="removeOllamaToken(credential)">{{ t('ai.settings.remove_token') }}</button>
            </form>
            <form v-if="credential.provider === 'ollama' && !site" class="mt-2 flex flex-wrap gap-2" @submit.prevent="saveBaseUrl(credential)">
                <label class="sr-only" :for="`ollama-url-${credential.id}`">{{ t('ai.settings.base_url') }}</label>
                <input :id="`ollama-url-${credential.id}`" :value="baseUrlFor(credential)" type="url" required pattern="https://.+" maxlength="2048"
                    class="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong px-3 text-sm" placeholder="https://ollama.example.com"
                    @input="baseUrls = { ...baseUrls, [credential.id]: ($event.target as HTMLInputElement).value }" />
                <button type="submit" class="min-h-11 rounded-xl border border-line px-3 text-sm font-bold text-ink-muted disabled:opacity-50" :disabled="busy !== null || baseUrlFor(credential).trim() === credential.base_url">{{ t('ai.settings.save') }}</button>
            </form>

            <div class="mt-4 border-t border-line pt-4">
                <h5 class="text-sm font-black text-ink">{{ t('ai.settings.models') }}</h5>
                <ul class="mt-2 space-y-2">
                    <li v-for="model in credential.models" :key="model.id" :data-testid="`model-row-${model.id}`" class="rounded-xl px-3 py-2 text-sm"
                        :class="model.enabled || editingId === model.id ? 'bg-surface' : 'bg-surface opacity-60'">
                        <form v-if="editingId === model.id" class="grid gap-2 py-1" :class="site ? 'sm:grid-cols-[1fr_6rem_7rem_7rem]' : ''"
                            :aria-label="t('ai.settings.edit_model', { name: model.display_name })" @submit.prevent="saveEdit(credential, model)" @keydown.esc="editingId = null">
                            <label class="block text-xs font-bold text-ink-muted" for="edulog-aicredentiallist-67-7531">{{ t('ai.settings.display_name') }}
                                <input v-model="editDraft.display_name" required maxlength="120" class="mt-1 min-h-11 w-full rounded-xl border border-line-strong bg-surface-raised px-3 text-sm" />
                            </label>
                            <template v-if="site">
                                <label class="block text-xs font-bold text-ink-muted">{{ t('ai.settings.quota_weight') }}
                                    <input v-model.number="editDraft.quota_weight" type="number" min="0" step="0.5" class="mt-1 min-h-11 w-full rounded-xl border border-line-strong bg-surface-raised px-3 text-sm"  id="edulog-aicredentiallist-67-7531"/>
                                </label>
                                <label class="block text-xs font-bold text-ink-muted">{{ t('ai.settings.price_input') }}
                                    <input v-model="editDraft.price_input_per_mtok" type="number" min="0" step="0.01" class="mt-1 min-h-11 w-full rounded-xl border border-line-strong bg-surface-raised px-3 text-sm" :placeholder="t('ai.settings.unpriced')"  :aria-label="t('ai.settings.unpriced')"/>
                                </label>
                                <label class="block text-xs font-bold text-ink-muted">{{ t('ai.settings.price_output') }}
                                    <input v-model="editDraft.price_output_per_mtok" type="number" min="0" step="0.01" class="mt-1 min-h-11 w-full rounded-xl border border-line-strong bg-surface-raised px-3 text-sm" :placeholder="t('ai.settings.unpriced')"  :aria-label="t('ai.settings.unpriced')"/>
                                </label>
                            </template>
                            <p class="text-xs text-ink-muted" :class="site ? 'sm:col-span-4' : ''">{{ t('ai.settings.model_id_fixed', { id: model.model_id }) }}</p>
                            <div class="flex flex-wrap gap-2" :class="site ? 'sm:col-span-4' : ''">
                                <button type="submit" class="min-h-11 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white disabled:opacity-50" :disabled="busy !== null || !editDraft.display_name.trim()">
                                    {{ busy === `model-edit:${model.id}` ? t('common.saving') : t('ai.settings.save') }}
                                </button>
                                <button type="button" class="min-h-11 rounded-xl border border-line bg-surface-raised px-4 text-sm font-bold text-ink-muted hover:bg-surface" @click="editingId = null">{{ t('common.cancel') }}</button>
                            </div>
                        </form>
                        <div v-else class="flex flex-wrap items-center justify-between gap-2">
                            <span class="min-w-0">
                                <span class="font-bold text-ink">{{ model.display_name }}</span>
                                <span class="ml-1 text-ink-muted">{{ model.model_id }}</span>
                                <span v-if="!model.enabled" class="ml-2 rounded-full bg-line px-2 py-0.5 text-xs font-bold text-ink-muted" data-testid="model-disabled-badge">{{ t('ai.settings.model_disabled_badge') }}</span>
                                <span v-if="site && defaultModelId === model.id" class="ml-2 rounded-full bg-brand-muted px-2 py-0.5 text-xs font-bold text-brand-ink">{{ t('ai.settings.default_badge') }}</span>
                                <span v-if="isUnpriced(model)" class="ml-2 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning-ink">{{ t('ai.settings.unpriced') }}</span>
                                <span v-else-if="isFree(model)" class="ml-2 rounded-full bg-info-soft px-2 py-0.5 text-xs font-bold text-info-ink">{{ t('ai.settings.free') }}</span>
                                <span v-if="model.supports_structured_output === false" class="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-muted" :title="t('ai.settings.compat_mode_hint')">{{ t('ai.settings.compat_mode') }}</span>
                                <span v-if="site" class="ml-2 text-xs text-ink-muted">{{ t('ai.settings.model_meta', { weight: model.quota_weight, input: model.price_input_per_mtok ?? '—', output: model.price_output_per_mtok ?? '—' }) }}</span>
                            </span>
                            <span class="flex flex-wrap items-center gap-1">
                                <ToggleSwitch :model-value="model.enabled" :label="t('ai.settings.toggle_model_label', { name: model.display_name })"
                                    :disabled="busy !== null" :data-testid="`model-switch-${model.id}`" @update:model-value="setModelEnabled(credential, model, $event)" />
                                <button type="button" class="min-h-11 rounded-lg px-2 text-xs font-bold text-ink-muted hover:bg-surface-muted" @click="startEdit(model)">{{ t('ai.settings.edit') }}</button>
                                <button v-if="isUnpriced(model)" type="button" class="min-h-11 rounded-lg px-2 text-xs font-bold text-info-ink hover:bg-info-soft" :disabled="busy !== null" @click="setFree(credential, model)">{{ t('ai.settings.set_free') }}</button>
                                <button v-if="site && model.enabled && defaultModelId !== model.id" type="button" class="min-h-11 rounded-lg px-2 text-xs font-bold text-brand-ink hover:bg-brand-soft" @click="emit('set-default', model.id)">{{ t('ai.settings.set_default') }}</button>
                                <button type="button" class="min-h-11 rounded-lg px-2 text-xs font-bold text-danger-ink hover:bg-danger-soft"
                                    @click="pendingDelete = { kind: 'model', id: model.id, label: model.display_name }">{{ t('ai.settings.delete') }}</button>
                            </span>
                        </div>
                    </li>
                </ul>
                <form class="mt-3 space-y-2 rounded-xl border border-dashed border-line-strong p-3" @submit.prevent="addModel(credential)">
                    <p class="text-xs font-bold text-ink-muted">{{ t('ai.settings.add_model') }}</p>
                    <ModelPicker :ref="(el) => { pickers[credential.id] = el as unknown as { reset: () => void, reload: () => Promise<unknown> } | null }" :scope="mode" :credential-id="credential.id"
                        @pick="onPick(credential.id, $event)" />
                    <div class="grid gap-2" :class="site ? 'sm:grid-cols-[1fr_5rem_6rem_6rem_auto]' : 'sm:grid-cols-[1fr_auto]'">
                        <input v-model="draftFor(credential.id).display_name" maxlength="120" class="min-h-11 rounded-xl border border-line-strong px-3 text-sm" :placeholder="t('ai.settings.display_name')" :aria-label="t('ai.settings.display_name')" />
                        <template v-if="site">
                            <input v-model.number="draftFor(credential.id).quota_weight" type="number" min="0" step="0.5" class="min-h-11 rounded-xl border border-line-strong px-3 text-sm" :aria-label="t('ai.settings.quota_weight')" :title="t('ai.settings.quota_weight')" />
                            <input v-model="draftFor(credential.id).price_input_per_mtok" type="number" min="0" step="0.01" class="min-h-11 rounded-xl border border-line-strong px-3 text-sm" :placeholder="t('ai.settings.price_input')" :aria-label="t('ai.settings.price_input')" />
                            <input v-model="draftFor(credential.id).price_output_per_mtok" type="number" min="0" step="0.01" class="min-h-11 rounded-xl border border-line-strong px-3 text-sm" :placeholder="t('ai.settings.price_output')" :aria-label="t('ai.settings.price_output')" />
                        </template>
                        <button type="submit" class="min-h-11 rounded-xl bg-brand-700 px-4 text-sm font-bold text-white disabled:opacity-50" :disabled="busy !== null || !draftFor(credential.id).model_id">{{ t('ai.settings.add_model') }}</button>
                    </div>
                    <p v-if="site" class="text-xs text-ink-muted">{{ t('ai.settings.price_hint') }}</p>
                </form>
            </div>
        </article>

        <ConfirmModal :is-open="pendingDelete !== null" is-dangerous :title="t('ai.settings.delete_title', { name: pendingDelete?.label ?? '' })"
            :message="pendingDelete?.kind === 'credential' ? t('ai.settings.delete_credential_message') : t('ai.settings.delete_model_message')"
            :confirm-text="t('ai.settings.delete')" :is-loading="busy?.startsWith('delete:')" @confirm="confirmDelete" @close="pendingDelete = null" />
    </div>
</template>
