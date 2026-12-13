import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { preferenceStorage } from '@/consent/preferenceStorage'
import { THEME_STORAGE_KEY, applyTheme, parseTheme, type Theme } from '@/theme/theme'

export const useThemeStore = defineStore('theme', () => {
    const theme = ref<Theme>(parseTheme(preferenceStorage.getItem(THEME_STORAGE_KEY)))

    watch(theme, (value) => {
        preferenceStorage.setItem(THEME_STORAGE_KEY, value)
        applyTheme(value)
    }, { immediate: true })

    function setTheme(value: unknown) {
        theme.value = parseTheme(value)
    }

    // Another tab changed the choice: follow it. The system setting never
    // overwrites a pinned choice (the OS may flip with the time of day).
    if (typeof window !== 'undefined') {
        window.addEventListener('storage', (event) => {
            if (event.key === THEME_STORAGE_KEY) theme.value = parseTheme(event.newValue)
        })
    }

    return { theme, setTheme }
})
