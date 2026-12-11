<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useConsentStore } from '@/consent/useConsentStore'
import { inExtensionPanel } from '@/composables/useExtensionPanel'

// Sticky, not fixed: at the end of the page the banner takes its own space, so it never hides content for good.
const consent = useConsentStore()
const { t } = useI18n()
const banner = ref<HTMLElement | null>(null)
// Inside the extension side panel the banner would cover the report editor on
// every load. Necessary-only storage applies while no choice is recorded.
const embedded = inExtensionPanel()
const buttonClass = 'min-h-11 rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700'

// Keep focused controls from scrolling underneath the banner (WCAG 2.4.11).
let observer: ResizeObserver | undefined
function stopReserving() {
    observer?.disconnect()
    observer = undefined
    document.documentElement.style.scrollPaddingBottom = ''
}
watch(banner, element => {
    stopReserving()
    if (!element || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(() => { document.documentElement.style.scrollPaddingBottom = `${element.offsetHeight}px` })
    observer.observe(element)
})
onBeforeUnmount(stopReserving)
</script>

<template>
  <section
    v-if="!consent.decided && !embedded"
    ref="banner"
    aria-labelledby="consent-banner-title"
    class="sticky bottom-0 z-40 border-t print:hidden border-line bg-surface-raised text-ink shadow-[0_-4px_16px_rgb(15_23_42/0.08)]"
  >
    <div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:gap-6">
      <div class="min-w-0 flex-1">
        <h2 id="consent-banner-title" class="text-sm font-black">{{ t('consent.banner.title') }}</h2>
        <p class="mt-1 text-sm text-ink-muted">{{ t('consent.banner.body') }}</p>
      </div>
      <div class="grid grid-cols-3 gap-2 lg:flex lg:shrink-0">
        <button type="button" :class="buttonClass" @click="consent.acceptAll()">{{ t('consent.banner.accept_all') }}</button>
        <button type="button" :class="buttonClass" @click="consent.necessaryOnly()">{{ t('consent.banner.necessary_only') }}</button>
        <button type="button" :class="buttonClass" @click="consent.openSettings()">{{ t('consent.banner.customize') }}</button>
      </div>
    </div>
  </section>
</template>
