// Colour theme of EduLog's own extension pages (popup, side panel, workspace): "auto" follows the
// OS, "light" and "dark" pin one. The choice lives in chrome.storage.local.edulogTheme (no personal
// data, never sent anywhere) and is mirrored to this extension's localStorage so the first paint is
// already right. Load it as a classic script in <head>, before the stylesheets apply.
// styles/edulog-tokens-dark.css reads <html data-edulog-theme>. Provider pages never load this.
(() => {
  if (globalThis.edulogTheme) return
  const KEY = 'edulogTheme'
  const THEMES = ['auto', 'light', 'dark']
  const parse = value => THEMES.includes(value) ? value : 'auto'
  const listeners = new Set()
  let theme = 'auto'
  try { theme = parse(globalThis.localStorage?.getItem(KEY)) } catch { /* Storage blocked: follow the OS. */ }

  function apply(value) {
    const next = parse(value)
    const changed = next !== theme
    theme = next
    if (globalThis.document) document.documentElement.dataset.edulogTheme = theme
    try { globalThis.localStorage?.setItem(KEY, theme) } catch { /* The mirror is only for the first paint. */ }
    if (changed) for (const listener of listeners) listener(theme)
  }
  async function save(value) {
    apply(value)
    await globalThis.chrome?.storage?.local?.set({ [KEY]: theme })
  }
  function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) }

  // A labelled <select>, like edulogUi.languageSelect(). Wording lives in ui-core.js (ui.colorTheme.*).
  function themeSelect(doc = document) {
    const ui = globalThis.edulogUi
    const select = doc.createElement('select')
    select.id = 'edulog-color-theme'
    if (ui) ui.text(select, 'ui.colorTheme', {}, 'aria-label')
    for (const value of THEMES) {
      const option = doc.createElement('option'); option.value = value
      if (ui) ui.text(option, `ui.colorTheme.${value}`); else option.textContent = value
      select.append(option)
    }
    select.value = theme
    select.addEventListener('change', () => void save(select.value).catch(() => {}))
    subscribe(value => { select.value = value })
    return select
  }

  apply(theme)
  globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) apply(changes[KEY].newValue)
  })
  void globalThis.chrome?.storage?.local?.get(KEY)?.then(data => apply(data[KEY])).catch(() => {})

  globalThis.edulogTheme = Object.freeze({ KEY, THEMES, parse, save, subscribe, themeSelect, get value() { return theme } })
})()
