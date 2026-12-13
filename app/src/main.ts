import { createApp } from 'vue'
import { createPinia } from 'pinia'
import i18n from './i18n'
// Latin glyphs only: each subset has its own unicode-range, so a browser
// fetches just the latin file for zh-TW and English text.
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import './style.css'
import App from './App.vue'
import router from './router'
import './pwa'
import { setupDocumentHead } from './utils/documentHead'
import { describeError, PERSISTENT_ERROR_KEYS, TOAST_TIMEOUTS } from './services/errors/describeError'
import { showToast } from './services/feedback/toasts'
import { usePreferencesStore } from './stores/usePreferencesStore'
import { useThemeStore } from './stores/useThemeStore'
import { preventIosInputZoom } from './lib/iosViewport'
import { localDraftStore } from './services/report/LocalDraftStore'
import { installTutorialSandboxIfActive } from './tutorial/sandbox/install'

// Must run before anything requests data: in a lesson every request is answered from demo data.
installTutorialSandboxIfActive()

preventIosInputZoom(document, navigator)
// Unsaved report drafts are kept for at most 7 days on this device.
void localDraftStore.purgeExpired()

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(i18n)
// Instantiating the store here (rather than leaving it to whichever
// component happens to use it first, e.g. LanguageSwitcher) makes the
// locale/i18n sync in usePreferencesStore's immediate watcher run
// deterministically at startup instead of incidentally on first render.
usePreferencesStore()
// Applies the stored theme to <html> as soon as the app starts.
useThemeStore()
setupDocumentHead(router)

// Last-resort net for errors that never went through useFeedback -- a
// component's render/setup throw, or a rejected promise nobody awaited (both
// previously invisible: no console output, no toast, nothing). This is
// deliberately independent of useFeedback/useI18n's component context, since
// app.config.errorHandler and unhandledrejection can both fire with no active
// component instance.
function reportUncaughtError(error: unknown) {
    const { t, te } = i18n.global
    const description = describeError(error)
    const hintKey = description.i18nKey.replace(/^errors\./, 'errors.hints.')
    showToast('error', {
        title: null,
        message: t(description.i18nKey, description.i18nParams || {}),
        hint: te(hintKey) ? t(hintKey) : null,
        code: [description.code, description.requestId].filter(Boolean).join(' · ') || null,
    }, PERSISTENT_ERROR_KEYS.has(description.i18nKey) ? false : TOAST_TIMEOUTS.error)
}

app.config.errorHandler = (err, _instance, info) => {
    console.error('Unhandled error:', err, info)
    reportUncaughtError(err)
}

window.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason)
    reportUncaughtError(event.reason)
})

app.mount('#app')
