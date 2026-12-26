// Step 2 確認: where the source site and EduLog differ, the teacher picks which value to keep.
// The source value is preselected.
import { h, list } from '../../shared/render.js'
import { say } from './strings.js'
import { choiceCards } from './choice.js'
import { combineText, openTextFields } from '../history-sync.js'

const opened = new Set()

export function renderOverwrites(panel, plan, hooks) {
  const items = plan.filter(item => item.overwrites?.length)
  panel.hidden = !items.length
  let head = panel.querySelector(':scope > .panel-head'), body = panel.querySelector(':scope > .ow-list')
  if (!head) {
    head = h('div', { class: 'panel-head' },
      say(h('h2', { id: 'overwrites-title' }), 'ws.overwriteTitle'),
      h('span', { class: 'count', id: 'overwrites-count' }),
      h('span', { class: 'ow-bulk' },
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', dataset: { bulk: 'source' } }, say(h('span'), 'ws.overwriteAllSource')),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', dataset: { bulk: 'keep' } }, say(h('span'), 'ws.overwriteAllKeep'))),
      say(h('p'), 'ws.overwriteHelp'),
      h('p', { id: 'overwrites-summary', role: 'status', 'aria-live': 'polite' }))
    body = h('div', { class: 'ow-list' })
    panel.replaceChildren(head, body)
  }
  const rows = items.flatMap(item => item.overwrites.map(row => ({ item, row })))
  const merged = rows.filter(({ row }) => row.merged !== undefined).length
  const source = rows.filter(({ row }) => row.checked).length - merged
  panel.querySelector('#overwrites-count').textContent = String(rows.length)
  say(panel.querySelector('#overwrites-summary'), merged ? 'ws.overwriteSummaryMerged' : 'ws.overwriteSummary', { source, merged, keep: rows.length - source - merged })
  for (const button of panel.querySelectorAll('[data-bulk]')) {
    const useSource = button.dataset.bulk === 'source'
    // A locked field follows another field, so a bulk choice reaches it through that one.
    // A merge holds text the teacher may have typed, so a bulk choice leaves it alone.
    const changes = rows.filter(({ row }) => row.checked !== useSource && !row.locked && row.merged === undefined)
    button.disabled = !changes.length
    button.onclick = () => hooks.chooseOverwrites(changes.map(({ item, row }) => ({ item, field: row.field })), useSource)
  }
  const focused = document.activeElement?.dataset?.overwrite
  list(body, items, item => item.key, (item, old) => {
    const fields = item.overwrites.map(row => ({ ...row, label: hooks.fieldLabel(row.field), from: hooks.fieldValue(row.field, row.before), to: hooks.fieldValue(row.field, row.after) }))
    const name = item.target?.name || item.record?.enrollment_source_id || ''
    // Typing in a merge box must not rebuild the card under the caret, so its text is not part of this.
    const signature = JSON.stringify([name, item.record?.date, fields.map(field => ({ ...field, merged: field.merged !== undefined }))])
    if (old?.dataset.sig === signature) return old
    return h('section', { class: 'ow-item', dataset: { sig: signature } },
      h('h3', {}, h('span', {}, name), h('span', { class: 'ow-date' }, item.record?.date || '')),
      ...fields.map(field => choice(item, field, hooks)))
  })
  if (focused && !document.activeElement?.dataset?.overwrite) body.querySelector(`[data-overwrite="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true })
}

function choice(item, field, hooks) {
  const key = `${item.key}|${field.field}`
  const caption = copy => node => say(node, copy)
  const open = openTextFields.includes(field.field) && !field.locked
  const merging = field.merged !== undefined
  const combined = open ? combineText(field.field, field.before, field.after) : ''
  const note = field.locked ? caption('ws.overwriteLocked') : field.contained ? caption('ws.overwriteContained') : field.outdated ? caption('ws.overwriteOutdated') : undefined
  const group = choiceCards({
    name: key, legend: field.label, value: merging ? 'merge' : field.checked ? 'source' : 'keep',
    disabled: Boolean(field.locked), note, expanded: opened,
    options: [{ value: 'keep', caption: caption('ws.overwriteBefore'), detail: field.from },
      { value: 'source', caption: caption('ws.overwriteAfter'), detail: field.to },
      ...(open ? [{ value: 'merge', caption: caption('ws.overwriteMerge'), detail: merging ? field.merged : combined }] : [])],
    onChange: value => value === 'merge'
      ? hooks.mergeOverwrite(item, field.field, combined)
      : hooks.chooseOverwrites([{ item, field: field.field }], value === 'source')
  })
  for (const input of group.querySelectorAll('input')) input.dataset.overwrite = `${key}|${input.value}`
  return merging ? h('div', { class: 'ow-merge' }, group, editor(item, field, combined, group, hooks)) : group
}

// The text that will be written. Blank or a doubled marker is not stored: the last good text stays.
function editor(item, field, combined, group, hooks) {
  const id = `merge-${item.key}-${field.field}`.replace(/[^\w-]/g, '-')
  const error = h('p', { class: 'ow-merge-error', id: `${id}-error`, role: 'alert', hidden: true })
  const box = h('textarea', { id, class: 'input ow-merge-text', maxLength: 10000, value: field.merged, 'data-source-raw': '', 'aria-describedby': `${id}-help ${id}-error` })
  const preview = group.querySelector('input[value=merge]').closest('label').querySelector('.choice-value')
  const apply = () => {
    const text = box.value
    const problem = !text.trim() ? 'ws.mergeBlank' : field.field === 'class_notes' && globalThis.edulogFieldMappings.splitClassNotes(text).invalid ? 'ws.mergeMarker' : ''
    error.hidden = !problem; box.setAttribute('aria-invalid', String(Boolean(problem)))
    if (problem) return say(error, problem)
    preview.textContent = text
    hooks.editMerge(item, field.field, text)
  }
  box.addEventListener('input', apply)
  box.addEventListener('change', () => hooks.saveMerge())
  return h('div', { class: 'ow-merge-editor' },
    say(h('label', { for: id }), 'ws.mergeLabel', { field: field.label }),
    box, error,
    h('div', { class: 'ow-merge-foot' }, say(h('p', { class: 'caption', id: `${id}-help` }), 'ws.mergeHelp'),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { box.value = combined; apply(); hooks.saveMerge(); box.focus() } }, say(h('span'), 'ws.mergeReset'))))
}
