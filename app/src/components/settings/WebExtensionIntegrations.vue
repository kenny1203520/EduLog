<script setup lang="ts">
import StatusBadge from '@/components/ui/StatusBadge.vue'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import { WebExtensionService, type ExtensionDevice as Device, type ExtensionPairApproval as PairApproval, type ExtensionToken } from '@/services/extension/WebExtensionService'

const route = useRoute(), router = useRouter()
const { t } = useI18n()
const { formatInstant } = useDateFormat()
const pairRequestId = computed(() => typeof route.query.extension_pair === 'string' ? route.query.extension_pair : '')
const pair = ref<PairApproval | null>(null), tokens = ref<ExtensionToken[]>([])
const loading = ref(true), refreshing = ref(false), busy = ref(false), pairExpired = ref(false)
const error = ref(''), notice = ref(''), updatedAt = ref(''), now = ref(Date.now())
const pairName = ref(''), codeConfirmed = ref(false), editingId = ref(''), editName = ref('')
const revokeTarget = ref<ExtensionToken | null>(null), dialog = ref<HTMLDialogElement | null>(null)
const refreshButton = ref<HTMLButtonElement | null>(null)
const activeTokens = computed(() => tokens.value.filter(token => !token.revoked_at && new Date(token.expires_at).getTime() > now.value))
const name = (token: Device & { id: string }) => token.device_name || `${t('settings.extension.legacy_name')} · ${token.id.slice(0, 8)}`
const device = (token: Device) => [token.browser_name, token.platform_name].filter(Boolean).join(' · ')
const date = (value: string) => formatInstant(value)
let mounted = false, generation = 0, inFlight = false
let controller: AbortController | undefined, timer: ReturnType<typeof setTimeout> | undefined
function schedule() {
  clearTimeout(timer)
  if (mounted && !document.hidden) timer = setTimeout(() => { if (busy.value) schedule(); else void load() }, pair.value && !pairExpired.value ? 2000 : 10000)
}
async function load(force = false) {
  if (!mounted || (inFlight && !force)) return
  controller?.abort()
  controller = new AbortController()
  const signal = controller.signal, sequence = ++generation, requestId = pairRequestId.value
  inFlight = true; refreshing.value = true
  try {
    const [tokenResult, pairResult] = await Promise.all([
      WebExtensionService.listTokens(signal),
      requestId ? WebExtensionService.getPairApproval(requestId, signal) : Promise.resolve(null),
    ])
    if (!mounted || sequence !== generation) return
    tokens.value = tokenResult; now.value = Date.now(); updatedAt.value = new Date().toISOString(); error.value = ''
    const previous = pair.value?.id
    pair.value = pairResult
    pairExpired.value = Boolean(requestId && (!pair.value || (pair.value.status !== 'claimed' && new Date(pair.value.expires_at).getTime() <= now.value)))
    if (pair.value && previous !== pair.value.id) codeConfirmed.value = false
    if (pair.value && previous !== pair.value.id) pairName.value = pair.value.device_name || device(pair.value) || t('settings.extension.default_name')
    if (pair.value?.status === 'claimed' && tokens.value.some(token => token.id === pair.value?.token_id)) {
      notice.value = t('settings.extension.connected_notice'); pair.value = null
      await router.replace({ query: { ...route.query, extension_pair: undefined } })
    }
  } catch {
    if (mounted && sequence === generation && !signal.aborted) error.value = t('settings.extension.load_failed')
  } finally {
    if (mounted && sequence === generation) { inFlight = false; loading.value = false; refreshing.value = false; schedule() }
  }
}
async function approve() {
  if (!pair.value || busy.value) return
  const value = pairName.value.trim()
  if (!value || value.length > 80) { error.value = t('settings.extension.name_required'); return }
  const code = pair.value.confirmation_code
  if (!code || !codeConfirmed.value) return
  busy.value = true; error.value = ''
  try {
    await WebExtensionService.approvePair(pair.value.id, value, code)
    pair.value.status = 'approved'; notice.value = t('settings.extension.approved')
    await load(true)
  } catch (cause: any) {
    if (cause?.code === 'PAIRING_CODE_MISMATCH') { error.value = t('settings.extension.code_mismatch'); pairExpired.value = true }
    else error.value = t('settings.extension.approve_failed')
  }
  finally { busy.value = false; schedule() }
}
function startRename(token: ExtensionToken) {
  editingId.value = token.id; editName.value = name(token)
  void nextTick(() => document.getElementById(`extension-name-${token.id}`)?.focus())
}
function cancelRename(token: ExtensionToken) {
  editingId.value = ''
  void nextTick(() => document.getElementById(`extension-rename-${token.id}`)?.focus())
}
async function rename(token: ExtensionToken) {
  if (busy.value) return
  const value = editName.value.trim()
  if (!value || value.length > 80) { error.value = t('settings.extension.name_required'); return }
  busy.value = true; error.value = ''
  try {
    await WebExtensionService.renameToken(token.id, value)
    editingId.value = ''; notice.value = t('settings.extension.renamed'); await load(true)
    await nextTick(); document.getElementById(`extension-rename-${token.id}`)?.focus()
  } catch { error.value = t('settings.extension.rename_failed') }
  finally { busy.value = false; schedule() }
}
async function askRevoke(token: ExtensionToken) {
  revokeTarget.value = token; await nextTick(); dialog.value?.showModal()
}
async function revoke() {
  const target = revokeTarget.value
  if (!target || busy.value) return
  busy.value = true; error.value = ''
  try {
    await WebExtensionService.revokeToken(target.id)
    tokens.value = tokens.value.filter(token => token.id !== target.id)
    notice.value = t('settings.extension.revoked'); dialog.value?.close(); revokeTarget.value = null
    await load(true); await nextTick(); refreshButton.value?.focus()
  } catch { error.value = t('settings.extension.revoke_failed'); dialog.value?.close() }
  finally { busy.value = false; schedule() }
}
function resume() { if (!document.hidden && !busy.value) void load(true) }
function visibility() {
  if (document.hidden) { clearTimeout(timer); controller?.abort(); generation++; inFlight = false; refreshing.value = false }
  else resume()
}
watch(pairRequestId, () => { pairExpired.value = false; void load(true) })
onMounted(async () => {
  mounted = true; document.addEventListener('visibilitychange', visibility); window.addEventListener('focus', resume)
  await load()
  if (pair.value) { await nextTick(); document.getElementById('integrations')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }) }
})
onUnmounted(() => { mounted = false; generation++; controller?.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('focus', resume) })
</script>

<template>
  <div class="extension-connections space-y-5">
    <p class="text-sm leading-6 text-ink-muted">{{ t('settings.extension.description') }}</p>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-xs text-ink-muted">{{ updatedAt ? t('settings.extension.updated', { date: date(updatedAt) }) : '' }}</p>
      <button ref="refreshButton" type="button" class="secondary" :disabled="refreshing || busy" @click="load(true)">{{ t(refreshing ? 'settings.extension.refreshing' : 'settings.extension.refresh') }}</button>
    </div>
    <div v-if="error" class="rounded-xl border border-danger-ink/30 bg-danger-soft p-4 text-sm text-danger-ink" role="alert">{{ error }}</div>
    <div v-if="notice" class="rounded-xl border border-brand-200 bg-brand-soft p-4 text-sm text-brand-ink" role="status" aria-live="polite">{{ notice }}</div>
    <p v-if="loading" role="status">{{ t('common.loading') }}</p>
    <template v-else>
      <p v-if="pairExpired" class="rounded-xl bg-warning-soft p-4 text-sm text-warning-ink">{{ t('settings.extension.pair_expired') }}</p>
      <section v-if="pair && !pairExpired" class="rounded-2xl border border-info-ink/30 bg-info-soft p-5" aria-labelledby="extension-pair-title">
        <h3 id="extension-pair-title" class="font-semibold text-ink">{{ t(pair.status === 'pending' ? 'settings.extension.pair_title' : 'settings.extension.waiting_claim') }}</h3>
        <p class="mt-2 text-sm leading-6 text-ink-muted">{{ t(pair.status === 'pending' ? 'settings.extension.pair_description' : 'settings.extension.approved') }}</p>
        <p v-if="device(pair)" class="mt-2 text-sm text-ink-muted">{{ device(pair) }}</p>
        <template v-if="pair.status === 'pending'">
        <p class="mt-3 rounded-xl border border-warning-ink/30 bg-warning-soft p-3 text-sm text-warning-ink" role="note">{{ t('settings.extension.code_warning') }}</p>
        <div v-if="pair.confirmation_code" class="mt-3">
          <p class="text-sm font-medium text-ink">{{ t('settings.extension.code_label') }}</p>
          <p class="pair-code" data-testid="pair-confirmation-code" aria-describedby="extension-pair-code-hint">{{ pair.confirmation_code.slice(0, 3) }} {{ pair.confirmation_code.slice(3) }}</p>
          <p id="extension-pair-code-hint" class="text-xs text-ink-muted">{{ t('settings.extension.code_hint') }}</p>
        </div>
        <p v-else class="mt-3 text-sm text-danger-ink" role="alert">{{ t('settings.extension.code_missing') }}</p>
        <form v-if="pair.confirmation_code" class="mt-4 space-y-2" @submit.prevent="approve">
          <label for="extension-pair-name" class="block text-sm font-medium">{{ t('settings.extension.name') }}</label>
          <input id="extension-pair-name" v-model="pairName" name="device_name" maxlength="80" required :disabled="busy" aria-describedby="extension-pair-name-hint" />
          <p id="extension-pair-name-hint" class="text-xs text-ink-muted">{{ t('settings.extension.name_hint') }}</p>
          <label class="code-confirm"><input v-model="codeConfirmed" type="checkbox" name="code_confirmed" :disabled="busy" /> <span>{{ t('settings.extension.code_confirm') }}</span></label>
          <button type="submit" class="primary" :disabled="busy || !codeConfirmed">{{ t(busy ? 'common.processing' : 'settings.extension.approve') }}</button>
        </form>
        </template>
        <p class="mt-3 text-xs text-ink-muted">{{ t('settings.extension.expires', { date: date(pair.expires_at) }) }}</p>
        <details class="mt-3"><summary>{{ t('settings.extension.extension_info') }}</summary><p class="break-all font-mono text-xs">{{ pair.extension_origin }}</p></details>
      </section>
      <section aria-labelledby="extension-connections-title">
        <h3 id="extension-connections-title" class="font-semibold text-ink">{{ t('settings.extension.connection_count', { count: activeTokens.length }) }}</h3>
        <p v-if="!activeTokens.length" class="mt-3 rounded-xl bg-surface p-4 text-sm text-ink-muted">{{ t('settings.extension.no_connections') }}</p>
        <ul v-else class="device-grid mt-3">
          <li v-for="token in activeTokens" :key="token.id" class="rounded-xl border border-line bg-surface-raised p-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0"><h4 class="break-words font-semibold text-ink">{{ name(token) }}</h4><p v-if="device(token)" class="mt-1 text-sm text-ink-muted">{{ device(token) }}</p></div>
              <StatusBadge tone="brand" size="sm">{{ t('settings.extension.active') }}</StatusBadge>
            </div>
            <p v-if="!token.installation_id" class="mt-2 text-sm text-warning-ink">{{ t('settings.extension.legacy_hint') }}</p>
            <p class="mt-2 text-xs text-ink-muted">{{ t('settings.extension.connection_number', { id: token.id.slice(0, 8) }) }}</p>
            <div class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
              <p>{{ t('settings.extension.created', { date: date(token.created_at) }) }}</p>
              <p>{{ t('settings.extension.last_used', { date: token.last_used_at ? date(token.last_used_at) : t('settings.extension.never') }) }}</p>
            </div>
            <form v-if="editingId === token.id" class="mt-4 space-y-2" @submit.prevent="rename(token)">
              <label :for="`extension-name-${token.id}`" class="block text-sm font-medium">{{ t('settings.extension.name') }}</label>
              <input :id="`extension-name-${token.id}`" v-model="editName" name="device_name" maxlength="80" required :disabled="busy" />
              <div class="flex flex-wrap gap-2"><button type="submit" class="primary" :disabled="busy">{{ t('common.save') }}</button><button type="button" class="secondary" :disabled="busy" @click="cancelRename(token)">{{ t('common.cancel') }}</button></div>
            </form>
            <div v-else class="mt-4 flex flex-wrap gap-2">
              <button :id="`extension-rename-${token.id}`" type="button" class="secondary" :disabled="busy" :aria-label="t('settings.extension.rename_label', { name: name(token) })" @click="startRename(token)">{{ t('settings.extension.rename') }}</button>
              <button type="button" class="danger" :disabled="busy" :aria-label="t('settings.extension.revoke_label', { name: name(token), id: token.id.slice(0, 8) })" @click="askRevoke(token)">{{ t('settings.extension.revoke') }}</button>
            </div>
            <details class="mt-2 text-ink-muted"><summary>{{ t('settings.extension.extension_info') }}</summary><p class="break-all font-mono text-xs">{{ token.extension_origin }}</p><p class="mt-2 break-all text-xs">{{ token.id }}</p><p class="mt-2 text-xs">{{ t('settings.extension.token_expires', { date: date(token.expires_at) }) }}</p></details>
          </li>
        </ul>
      </section>
    </template>
    <dialog ref="dialog" aria-labelledby="extension-revoke-title" aria-describedby="extension-revoke-description" @cancel="busy && $event.preventDefault()" @close="revokeTarget = null">
      <h3 id="extension-revoke-title" class="text-lg font-semibold">{{ t('settings.extension.revoke_title') }}</h3>
      <p id="extension-revoke-description" class="mt-3 text-sm leading-6">{{ t('settings.extension.revoke_confirm', { name: revokeTarget ? name(revokeTarget) : '', id: revokeTarget?.id.slice(0, 8) }) }}</p>
      <div class="mt-5 flex flex-wrap justify-end gap-2"><button type="button" class="secondary" :disabled="busy" autofocus @click="dialog?.close()">{{ t('common.cancel') }}</button><button type="button" class="danger" :disabled="busy" @click="revoke">{{ t(busy ? 'common.processing' : 'settings.extension.revoke') }}</button></div>
    </dialog>
  </div>
</template>

<style scoped>
.extension-connections button { min-height:44px;padding:8px 14px;border-radius:10px;font-size:14px;font-weight:600; }
.extension-connections{font-size:16px;line-height:1.6}.extension-connections .text-xs{font-size:14px}.device-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr));gap:12px}.device-grid li{min-width:0}.extension-connections :is(button,input,summary){scroll-margin-block:24px}.extension-connections input{font-size:16px}
.primary { background:var(--color-info-fill-hover);color:#fff;border:1px solid var(--color-info-fill-hover); }.primary:hover { background:var(--color-info-fill); }
.secondary { background:var(--color-surface-raised);color:var(--color-ink);border:1px solid var(--color-line-strong); }.secondary:hover { background:var(--color-surface-muted); }
.danger { background:var(--color-surface-raised);color:var(--color-danger-ink);border:1px solid color-mix(in srgb, var(--color-danger-ink) 30%, transparent); }.danger:hover { background:var(--color-danger-soft); }
button:disabled { opacity:.6;cursor:wait; }button:focus-visible,input:focus-visible,summary:focus-visible { outline:3px solid var(--color-brand-ink);outline-offset:3px; }
input { display:block;width:100%;max-width:480px;min-height:44px;padding:8px 12px;border:1px solid var(--color-line-strong);border-radius:8px;background:var(--color-surface-raised);color:var(--color-ink); }
input[type=checkbox] { display:inline-block;width:20px;height:20px;min-height:0;padding:0; }
.code-confirm { display:flex;align-items:center;gap:8px;min-height:44px;font-size:16px; }
.pair-code { margin:4px 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:.15em;color:var(--color-ink); }
summary { min-height:44px;display:list-item;padding:12px 0;cursor:pointer;font-size:14px; }
dialog { margin:auto;width:min(440px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;border:1px solid var(--color-line);border-radius:16px;padding:24px;background:var(--color-surface-raised);color:var(--color-ink); }
dialog::backdrop { background:color-mix(in srgb, var(--color-scrim) 50%, transparent); }
</style>
