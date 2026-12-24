// The one control for "which value wins" (docs/design/MASTER.md §6.14). Every option shows
// what will be there if it is picked, so the teacher never has to decode a tick box.
// The fieldset answers `value`, `focus()` and `change` like the select it replaces.

export function choiceCards({ doc = document, name, legend, options, value = '', disabled = false, note, expanded, onChange }) {
  const el = (tag, className, text) => {
    const node = doc.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  // A caption is plain text or a function that fills the node (translated copy).
  const fill = (node, content) => {
    if (typeof content === 'function') content(node)
    else node.textContent = content ?? ''
    return node
  }
  const root = el('fieldset', 'choice')
  root.append(fill(el('legend'), legend))
  const grid = el('div', 'choice-options'), inputs = []
  for (const option of options) {
    const label = el('label', 'choice-option'), input = el('input')
    input.type = 'radio'; input.name = name; input.value = option.value
    input.checked = option.value === value; input.disabled = disabled
    const caption = el('span', 'choice-caption'), picked = el('span', 'choice-picked', '已選')
    globalThis.edulogUi?.text(picked, 'ws.choicePicked')
    caption.append(fill(el('span'), option.caption), picked)
    label.append(input, caption)
    if (option.detail !== undefined) {
      const detail = fill(el('span', 'choice-value'), option.detail)
      detail.dataset.sourceRaw = 'true'
      label.append(detail)
    }
    grid.append(label); inputs.push(input)
  }
  root.append(grid)
  if (note) root.append(fill(el('p', 'choice-note'), note))
  const long = options.some(option => typeof option.detail === 'string' && (option.detail.length > 90 || option.detail.split('\n').length > 3))
  if (long) {
    const more = el('button', 'btn btn-ghost btn-sm choice-more', '顯示全文')
    more.type = 'button'
    globalThis.edulogUi?.text(more, 'ws.choiceMore')
    const show = open => { root.classList.toggle('open', open); more.setAttribute('aria-expanded', String(open)) }
    show(Boolean(expanded?.has(name)))
    more.addEventListener('click', () => {
      const open = !root.classList.contains('open')
      show(open)
      if (open) expanded?.add(name); else expanded?.delete(name)
    })
    root.append(more)
  }
  Object.defineProperty(root, 'value', {
    get: () => inputs.find(input => input.checked)?.value ?? '',
    set: next => { for (const input of inputs) input.checked = input.value === next }
  })
  root.focus = options_ => (inputs.find(input => input.checked) || inputs[0])?.focus(options_)
  if (onChange) root.addEventListener('change', event => { if (inputs.includes(event.target)) onChange(root.value) })
  return root
}
