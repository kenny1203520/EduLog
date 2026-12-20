<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Theme } from '@/theme/theme'
import { useThemeStore } from '@/stores/useThemeStore'
import { useConsentStore } from '@/consent/useConsentStore'

/**
 * Light, dark or follow the device. "group" shows all three as radio buttons
 * (native radios: arrow keys move between them and every option is announced);
 * "button" is one icon button that steps through them, for crowded headers.
 *
 * A pinned choice is only kept on this device once functional storage is allowed;
 * until then the group says so and offers the consent settings. In the extension's
 * side panel the extension sets the theme, so there is nothing to choose here.
 */
const props = withDefaults(defineProps<{ variant?: 'group' | 'button'; showLabels?: boolean; fullWidth?: boolean }>(), {
    variant: 'group', showLabels: false, fullWidth: false
})
const { t } = useI18n()
const store = useThemeStore()
const consent = useConsentStore()
/** Pinned this visit but not kept: functional storage is not allowed (yet). */
const notRemembered = computed(() => store.theme !== 'auto' && !consent.functional)
const groupName = `theme-${useId()}`
const OPTIONS: readonly Theme[] = ['light', 'dark', 'auto']
const label = (value: Theme) => t(`common.themes.${value}`)
const nextTheme = computed(() => OPTIONS[(OPTIONS.indexOf(store.theme) + 1) % OPTIONS.length])
const buttonLabel = computed(() => `${t('common.theme')}: ${label(store.theme)}`)
</script>

<template>
    <p v-if="store.managedByExtension" :class="props.variant === 'group' ? 'text-xs text-ink-muted' : 'sr-only'">{{ t('common.theme_managed_by_extension') }}</p>

    <fieldset v-else-if="props.variant === 'group'" class="m-0 min-w-0 border-0 p-0" :class="props.fullWidth ? 'w-full' : 'inline-block'">
        <legend :class="props.showLabels ? 'mb-2 text-sm font-bold text-ink' : 'sr-only'">{{ t('common.theme') }}</legend>
        <div class="flex gap-1 rounded-xl border border-line bg-surface-muted p-1">
            <label v-for="option in OPTIONS" :key="option" class="relative min-w-0 flex-1 cursor-pointer">
                <input type="radio" class="peer sr-only" :name="groupName" :value="option" :checked="store.theme === option"
                    @change="store.setTheme(option)">
                <span class="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-bold text-ink-muted transition-colors duration-200 hover:text-brand-ink peer-checked:bg-surface-raised peer-checked:text-brand-ink peer-checked:shadow-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-ink">
                    <svg class="h-5 w-5 shrink-0" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <template v-if="option === 'light'"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" /></template>
                        <path v-else-if="option === 'dark'" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                        <template v-else><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8m-4-4v4" /></template>
                    </svg>
                    <span :class="props.showLabels ? '' : 'sr-only'">{{ label(option) }}</span>
                </span>
            </label>
        </div>
        <p v-if="props.showLabels" class="mt-2 text-xs text-ink-muted">{{ t('common.theme_hint') }}</p>
        <p v-if="notRemembered" class="mt-2 text-xs text-ink-muted" role="status">
            {{ t('common.theme_not_remembered') }}
            <button type="button" class="inline-flex min-h-6 items-center font-bold text-brand-ink underline underline-offset-2 hover:no-underline"
                @click="consent.openSettings()">{{ t('common.theme_remember_action') }}</button>
        </p>
    </fieldset>

    <span v-else class="inline-flex">
        <button type="button" :aria-label="buttonLabel" :title="buttonLabel" @click="store.setTheme(nextTheme)"
            class="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line bg-surface-raised text-ink-muted shadow-sm transition-colors duration-200 hover:border-brand-ink hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink">
            <svg class="h-5 w-5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <template v-if="store.theme === 'light'"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" /></template>
                <path v-else-if="store.theme === 'dark'" d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                <template v-else><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8m-4-4v4" /></template>
            </svg>
        </button>
        <span class="sr-only" aria-live="polite">{{ buttonLabel }}</span>
    </span>
</template>
