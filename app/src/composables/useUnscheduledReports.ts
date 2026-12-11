import { describeError, type ErrorDescription } from '@/services/errors/describeError'
import { ref, watch, type Ref } from 'vue'
import { EnrollmentHistoryService as service } from '@/services/enrollment/EnrollmentHistoryService'
import type { EnrollmentHistoryReport, HistoryOccurrenceCandidate, HistoryBindingPreview, UnscheduledReportFields } from '@/models/EnrollmentHistoryReport'

type StatusMessage = { i18nKey: string; i18nParams?: Record<string, unknown> } | ErrorDescription

/**
 * Unscheduled reports of one enrollment: source reports that matched no class
 * occurrence. Loads them, saves edits, and binds one to an occurrence.
 * Late responses from an earlier selection are ignored.
 */
export function useUnscheduledReports(enrollmentId: Ref<string | undefined>) {
  const rows = ref<EnrollmentHistoryReport[]>([]), loading = ref(false), loadError = ref<ErrorDescription | null>(null)
  const selected = ref<EnrollmentHistoryReport | null>(null), candidates = ref<HistoryOccurrenceCandidate[]>([]), candidateCursor = ref<string | null>(null)
  const occurrence = ref(''), preview = ref<HistoryBindingPreview | null>(null), overwrite = ref<string[]>([]), includeInternal = ref(false)
  const conflicts = ref<HistoryBindingPreview['conflicts']>([]), binding = ref(false), bindMessage = ref<StatusMessage | null>(null)
  let loadSerial = 0, bindSerial = 0, key = crypto.randomUUID()

  async function load() {
    const id = enrollmentId.value
    const serial = ++loadSerial
    if (!id) { rows.value = []; return }
    loading.value = true; loadError.value = null
    try {
      const items = await service.listAll({ enrollment_id: id })
      if (serial === loadSerial) rows.value = items
    } catch (error) {
      if (serial === loadSerial) loadError.value = describeError(error)
    } finally {
      if (serial === loadSerial) loading.value = false
    }
  }

  /** Save edits; on success the row is replaced with the server's copy (new version). */
  async function save(row: EnrollmentHistoryReport, fields: UnscheduledReportFields) {
    const updated = await service.update(row, fields)
    rows.value = rows.value.map(item => item.id === row.id ? { ...item, ...updated } : item)
    if (selected.value?.id === row.id) selected.value = { ...selected.value, ...updated }
    return updated
  }

  function resetBinding() {
    preview.value = null; conflicts.value = []; candidates.value = []; candidateCursor.value = null
    occurrence.value = ''; overwrite.value = []; includeInternal.value = false; bindMessage.value = null; key = crypto.randomUUID()
  }

  /** Select a report for binding and read its candidate occurrences. */
  async function choose(row: EnrollmentHistoryReport, more = false) {
    const serial = ++bindSerial; selected.value = row; binding.value = true
    if (!more) resetBinding()
    try {
      const page = await service.candidates(row.id, more ? candidateCursor.value || undefined : undefined)
      if (serial !== bindSerial) return
      candidates.value = more ? [...candidates.value, ...page.items] : page.items; candidateCursor.value = page.next_cursor
      bindMessage.value = candidates.value.length ? null : { i18nKey: 'report.unscheduled.no_candidates' }
    } catch (error) {
      if (serial === bindSerial) bindMessage.value = describeError(error)
    } finally {
      if (serial === bindSerial) binding.value = false
    }
  }

  /** Preview the binding, or apply it (same idempotency key as the preview it confirms). Returns true once bound. */
  async function bind(apply = false) {
    if (!selected.value || !occurrence.value || binding.value) return false
    const row = selected.value, serial = ++bindSerial; binding.value = true
    try {
      if (!apply) key = crypto.randomUUID()
      const result = await service.bind(apply ? 'bind-apply' : 'bind-preview', row, occurrence.value, key, overwrite.value, includeInternal.value)
      if (serial !== bindSerial) return false
      if (apply) {
        rows.value = rows.value.filter(item => item.id !== row.id); selected.value = null; preview.value = null
        return true
      }
      preview.value = result; conflicts.value = result.conflicts
      return false
    } catch (error) {
      if (serial === bindSerial) bindMessage.value = describeError(error)
      return false
    } finally {
      if (serial === bindSerial) binding.value = false
    }
  }

  watch([overwrite, includeInternal, occurrence], () => { preview.value = null }, { deep: true })
  watch(occurrence, () => { conflicts.value = [] })
  watch(enrollmentId, () => { selected.value = null; resetBinding(); void load() }, { immediate: true })

  return { rows, loading, loadError, load, save, selected, candidates, candidateCursor, occurrence, preview, conflicts, overwrite, includeInternal, binding, bindMessage, choose, bind }
}
