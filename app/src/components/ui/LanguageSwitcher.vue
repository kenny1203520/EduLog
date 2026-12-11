<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppDialog from '@/components/ui/AppDialog.vue'
import { usePreferencesStore } from '@/stores/usePreferencesStore'
import type { SupportedLocale } from '@/i18n'

const props = withDefaults(defineProps<{ fullWidth?: boolean; labelOnMobile?: boolean; align?: 'left' | 'right' }>(), {
    fullWidth: false, labelOnMobile: false, align: 'left'
})
const { t } = useI18n()
const preferences = usePreferencesStore()
const optionElements = ref<HTMLButtonElement[]>([])
const isOpen = ref(false)
const activeIndex = ref(0)
const locales: SupportedLocale[] = ['zh-TW', 'en']
const options = computed(() => locales.map(value => ({
    value,
    label: t('common.languages.' + value),
    description: t('common.language_descriptions.' + value)
})))
const currentLabel = computed(() => options.value.find(option => option.value === preferences.locale)?.label || options.value[0].label)
const accessibleLabel = computed(() => t('common.language') + ': ' + currentLabel.value)

/**
 * Opens a native modal dialog (AppDialog): the browser keeps focus inside,
 * closes it on Escape and returns focus to the trigger. Focus starts on the
 * current language; arrow keys, Home and End move between the choices.
 */
function open() {
    activeIndex.value = Math.max(0, options.value.findIndex(option => option.value === preferences.locale))
    isOpen.value = true
}
function select(locale: SupportedLocale) { preferences.locale = locale; isOpen.value = false }
function onTriggerKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open() }
}
function onOptionKeydown(event: KeyboardEvent) {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    if (event.key === 'Home') activeIndex.value = 0
    else if (event.key === 'End') activeIndex.value = options.value.length - 1
    else {
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight'
        activeIndex.value = (activeIndex.value + (forward ? 1 : -1) + options.value.length) % options.value.length
    }
    optionElements.value[activeIndex.value]?.focus()
}
</script>

<template>
    <div class="relative" :class="props.fullWidth ? 'w-full' : 'inline-flex'">
        <button type="button" aria-haspopup="dialog" :aria-expanded="isOpen"
            :aria-label="accessibleLabel" :title="accessibleLabel" @click="open" @keydown="onTriggerKeydown"
            class="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface-raised px-3 py-2.5 font-bold text-ink-muted shadow-sm transition-colors duration-200 hover:border-brand-ink hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink"
            :class="props.fullWidth ? 'w-full justify-between' : ''">
            <span class="flex min-w-0 items-center gap-2">
                <svg class="h-5 w-5 shrink-0" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0 0c2.2-2.46 3.33-5.46 3.33-9S14.2 5.46 12 3m0 18c-2.2-2.46-3.33-5.46-3.33-9S9.8 5.46 12 3M3.6 9h16.8M3.6 15h16.8" />
                </svg>
                <span class="truncate" :class="props.labelOnMobile || props.fullWidth ? '' : 'hidden sm:inline'">{{ currentLabel }}</span>
            </span>
            <svg class="h-4 w-4 shrink-0 text-ink-muted transition-transform" :class="isOpen ? 'rotate-180' : ''" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7" />
            </svg>
        </button>

        <AppDialog :open="isOpen" size="lg" :title="t('common.choose_language')" :description="t('common.choose_language_hint')" @close="isOpen = false">
            <template #icon>
                <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
                    <svg class="h-6 w-6" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 21a9 9 0 100-18 9 9 0 000 18zm0 0c2.2-2.46 3.33-5.46 3.33-9S14.2 5.46 12 3m0 18c-2.2-2.46-3.33-5.46-3.33-9S9.8 5.46 12 3M3.6 9h16.8M3.6 15h16.8" />
                    </svg>
                </div>
            </template>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" @keydown="onOptionKeydown" :aria-label="t('common.language')">
                <button v-for="(option, index) in options" :key="option.value"
                    :ref="element => { if (element) optionElements[index] = element as HTMLButtonElement }"
                    type="button" role="radio" :aria-checked="preferences.locale === option.value"
                    :data-autofocus="preferences.locale === option.value || undefined" :tabindex="preferences.locale === option.value ? 0 : -1"
                    class="group flex min-h-28 w-full items-center justify-between gap-4 rounded-2xl border-2 p-5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink"
                    :class="preferences.locale === option.value ? 'border-brand-500 bg-brand-soft shadow-sm' : 'border-line bg-surface-raised hover:border-brand-ink hover:bg-brand-soft'"
                    @focus="activeIndex = index" @click="select(option.value)">
                    <span class="min-w-0">
                        <span class="block text-lg font-black text-ink">{{ option.label }}</span>
                        <span class="mt-1 block text-sm font-medium text-ink-muted">{{ option.description }}</span>
                    </span>
                    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2" :class="preferences.locale === option.value ? 'border-brand-700 bg-brand-700 text-white' : 'border-line-strong text-transparent group-hover:border-brand-ink'">
                        <svg class="h-4 w-4" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg>
                    </span>
                </button>
            </div>
        </AppDialog>
    </div>
</template>
