// Step 2 確認: where the source site and EduLog differ, the teacher picks which value to keep.
// The source value is preselected.
import { h, list } from '../../shared/render.js'
import { say } from './strings.js'
import { choiceCards } from './choice.js'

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
  const source = rows.filter(({ row }) => row.checked).length
  panel.querySelector('#overwrites-count').textContent = String(rows.length)
  say(panel.querySelector('#overwrites-summary'), 'ws.overwriteSummary', { source, keep: rows.length - source })
  for (const button of panel.querySelectorAll('[data-bulk]')) {
    const useSource = button.dataset.bulk === 'source'
    // A locked field follows another field, so a bulk choice reaches it through that one.
    const changes = rows.filter(({ row }) => row.checked !== useSource && !row.locked)
    button.disabled = !changes.length
    button.onclick = () => hooks.chooseOverwrites(changes.map(({ item, row }) => ({ item, field: row.field })), useSource)
  }
  const focused = document.activeElement?.dataset?.overwrite
  list(body, items, item => item.key, (item, old) => {
    const fields = item.overwrites.map(row => ({ ...row, label: hooks.fieldLabel(row.field), from: hooks.fieldValue(row.field, row.before), to: hooks.fieldValue(row.field, row.after) }))
    const name = item.target?.name || item.record?.enrollment_source_id || ''
    const signature = JSON.stringify([name, item.record?.date, fields])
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
  const group = choiceCards({
    name: key, legend: field.label, value: field.checked ? 'source' : 'keep',
    disabled: Boolean(field.locked), note: field.locked ? caption('ws.overwriteLocked') : undefined, expanded: opened,
    options: [{ value: 'keep', caption: caption('ws.overwriteBefore'), detail: field.from },
      { value: 'source', caption: caption('ws.overwriteAfter'), detail: field.to }],
    onChange: value => hooks.chooseOverwrites([{ item, field: field.field }], value === 'source')
  })
  for (const input of group.querySelectorAll('input')) input.dataset.overwrite = `${key}|${input.value === 'source'}`
  return group
}
