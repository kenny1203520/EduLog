// Step 2 確認: where the source site and EduLog differ, the teacher picks which value to keep.
// The source value is preselected.
import { h, list, icon } from '../../shared/render.js'
import { say } from './strings.js'

const opened = new Set()
const isLong = text => text.length > 90 || text.split('\n').length > 3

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
  const option = (useSource, caption, value) => {
    const input = h('input', { type: 'radio', name: key, checked: field.checked === useSource, disabled: Boolean(field.locked), dataset: { overwrite: `${key}|${useSource}` } })
    input.addEventListener('change', () => hooks.chooseOverwrites([{ item, field: field.field }], useSource))
    return h('label', { class: 'ow-option' }, input,
      h('span', { class: 'ow-caption' }, say(h('span'), caption), say(h('span', { class: 'ow-picked' }), 'ws.overwritePicked')),
      h('span', { class: 'ow-value' }, value))
  }
  const long = isLong(field.from) || isLong(field.to)
  const group = h('fieldset', { class: ['ow-field', opened.has(key) && 'open'] },
    h('legend', {}, field.label),
    h('div', { class: 'ow-options' }, option(false, 'ws.overwriteBefore', field.from), option(true, 'ws.overwriteAfter', field.to)))
  if (field.locked) group.append(say(h('p', { class: 'ow-note' }), 'ws.overwriteLocked'))
  if (long) {
    const more = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-expanded': String(opened.has(key)) }, icon('chev-right'), say(h('span'), 'ws.overwriteMore'))
    more.addEventListener('click', () => {
      const open = group.classList.toggle('open')
      if (open) opened.add(key); else opened.delete(key)
      more.setAttribute('aria-expanded', String(open))
    })
    group.append(more)
  }
  return group
}
