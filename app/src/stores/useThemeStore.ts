import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { preferenceStorage } from '@/consent/preferenceStorage'
import { extensionPanelOrigin } from '@/composables/useExtensionPanel'
import { THEME_STORAGE_KEY, applyTheme, panelTheme, parseTheme, type Theme } from '@/theme/theme'

export const useThemeStore = defineStore('theme', () => {
    // In the extension's side panel the extension owns the choice: apply it, never store it.
    const fromPanel = panelTheme()
    const managedByExtension = fromPanel !== null
    const theme = ref<Theme>(fromPanel ?? parseTheme(preferenceStorage.getItem(THEME_STORAGE_KEY)))

    watch(theme, (value) => {
        if (!managedByExtension) preferenceStorage.setItem(THEME_STORAGE_KEY, value)
        applyTheme(value)
    }, { immediate: true })

    function setTheme(value: unknown) {
        theme.value = parseTheme(value)
    }

    if (typeof window !== 'undefined') {
        if (managedByExtension) {
            // The teacher changed the extension's theme while the panel is open.
            const origin = extensionPanelOrigin()
            window.addEventListener('message', (event) => {
                if (event.source !== window.parent || event.origin !== origin) return
                const data = event.data as { type?: string; theme?: unknown } | null
                if (data?.type === 'edulog:theme') theme.value = parseTheme(data.theme)
            })
        } else {
            // Another tab changed the choice: follow it. The system setting never
            // overwrites a pinned choice (the OS may flip with the time of day).
            window.addEventListener('storage', (event) => {
                if (event.key === THEME_STORAGE_KEY) theme.value = parseTheme(event.newValue)
            })
        }
    }

    return { theme, setTheme, managedByExtension }
})
