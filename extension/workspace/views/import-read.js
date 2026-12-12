// Step 1 讀取: "my classes" as a radio list; the current tab's class is preselected.
import { h, list } from '../../shared/render.js'
import { say } from './strings.js'
import { shortDateTime } from './model.js'

// Last completed sync, from EduLog (any teacher) or only this browser. The full time is in the tooltip.
const SYNC_KEY = { me: 'ws.classSynced', other: 'ws.classSyncedOther', local: 'ws.classSyncedLocal' }
function syncLabel(item) {
  if (!item.lastSync) return say(h('span', { class: 'sync-never' }), 'ws.classNever')
  const label = say(h('span', { class: `sync-${item.syncedBy || 'me'}`, dataset: { syncedBy: item.syncedBy || 'me' } }), SYNC_KEY[item.syncedBy] || SYNC_KEY.me, { date: shortDateTime(item.lastSync) })
  label.title = new Date(item.lastSync).toLocaleString()
  return label
}

export function renderClassList(host, classes, { selected, onPick }) {
  const items = classes.length ? classes : [{ classId: '', empty: true }]
  list(host, items, item => item.classId || 'empty', (item, old) => {
    if (item.empty) return old || say(h('li', { class: 'row empty-row caption' }), 'ws.classEmpty')
    const checked = item.classId === selected
    const sig = JSON.stringify([item, checked])
    if (old?.dataset.sig === sig) return old
    const input = h('input', { type: 'radio', name: 'source-class', value: item.classId, checked, onchange: () => { if (input.checked) onPick(item) } })
    const title = h('span', { class: 'row-name' }, item.title ? h('span', { 'data-source-raw': '' }, item.title) : say(h('span'), 'ws.classId', { id: item.classId }))
    if (item.current) title.append(say(h('span', { class: 'tag tag-info' }), 'ws.classCurrent'))
    const meta = h('span', { class: 'row-meta' })
    const parts = []
    if (item.tabId && !item.current) parts.push(say(h('span'), 'ws.classOpen'))
    if (item.students) parts.push(say(h('span'), 'ws.classStudents', { count: item.students }))
    parts.push(syncLabel(item))
    parts.forEach((part, index) => { if (index) meta.append(' · '); meta.append(part) })
    return h('li', { class: 'row clickable radio-row', 'aria-selected': checked ? 'true' : null, dataset: { classId: item.classId, selected: String(checked), sig } },
      h('label', { class: 'row-label' }, input, h('span', { class: 'row-main' }, title, meta)))
  })
}
