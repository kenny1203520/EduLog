/* Restores a pinned light or dark theme before the first paint. The CSP allows
   scripts from 'self' only, so this cannot be inline. Keep it in step with
   applyTheme() in src/theme/theme.ts (theme.contract.spec.ts checks that). */
(function () {
  try {
    var theme = localStorage.getItem('theme')
    if (theme !== 'light' && theme !== 'dark') return
    var chrome = { light: '#0F766E', dark: '#042F2E' }
    var doc = document
    doc.documentElement.setAttribute('data-theme', theme)
    var scheme = doc.querySelector('meta[name="color-scheme"]')
    if (scheme) scheme.setAttribute('content', theme)
    var metas = doc.querySelectorAll('meta[name="theme-color"]')
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', chrome[theme])
  } catch (error) { /* Storage blocked: the page follows the system. */ }
})()
