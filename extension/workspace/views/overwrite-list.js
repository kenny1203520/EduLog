// Step 2 確認: every EduLog value the sync will replace, ticked by default.
import { h, list } from '../../shared/render.js'
import { say } from './strings.js'

export function renderOverwrites(panel, plan, hooks) {
  const items = plan.filter(item => item.overwrites?.length)
  panel.hidden = !items.length
  let head = panel.querySelector(':scope > .panel-head'), body = panel.querySelector(':scope > .ow-list')
  if (!head) {
    head = h('div', { class: 'panel-head' }, say(h('h2', { id: 'overwrites-title' }), 'ws.overwriteTitle'), h('span', { class: 'count', id: 'overwrites-count' }), say(h('p'), 'ws.overwriteHelp'))
    body = h('div', { class: 'ow-list' })
    panel.replaceChildren(head, body)
  }
  panel.querySelector('#overwrites-count').textContent = String(items.reduce((total, item) => total + item.overwrites.length, 0))
  const active = document.activeElement?.dataset?.overwrite
  list(body, items, item => item.key, (item, old) => {
    const rows = item.overwrites.map(row => ({ ...row, label: hooks.fieldLabel(row.field), from: hooks.fieldValue(row.field, row.before), to: hooks.fieldValue(row.field, row.after) }))
    const title = `${item.record?.date || ''} · ${item.target?.name || item.record?.enrollment_source_id || ''}`
    const signature = JSON.stringify([title, rows])
    if (old?.dataset.sig === signature) return old
    const node = h('fieldset', { class: 'ow-item', dataset: { sig: signature } }, h('legend', {}, title), ...rows.map(row => {
      const check = h('input', { type: 'checkbox', checked: row.checked, disabled: Boolean(row.locked), dataset: { overwrite: `${item.key}|${row.field}` } })
      check.addEventListener('change', () => hooks.toggleOverwrite(item, row.field, check.checked))
      return h('label', { class: 'ow-row' }, check,
        h('span', { class: 'ow-field' }, say(h('span'), 'ws.overwriteRow', { field: row.label })),
        h('span', { class: 'ow-value' }, say(h('b'), 'ws.overwriteBefore'), h('span', {}, row.from)),
        h('span', { class: 'ow-value ow-new' }, say(h('b'), 'ws.overwriteAfter'), h('span', {}, row.to)))
    }))
    return node
  })
  if (active && !document.activeElement?.dataset?.overwrite) body.querySelector(`[data-overwrite="${CSS.escape(active)}"]`)?.focus({ preventScroll: true })
}
