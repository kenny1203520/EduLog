<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { useConsentStore } from '@/consent/useConsentStore'
import { CONSENT_CATEGORIES, storageRegistry } from '@/consent/storageRegistry'

const consent = useConsentStore()
const { t } = useI18n()
const dialog = ref<HTMLDialogElement | null>(null)
/** The toggle's draft value; applied only by Save. */
const functional = ref(consent.functional)
const titleKey = { necessary: 'consent.dialog.necessary_title', functional: 'consent.dialog.functional_title' } as const
const bodyKey = { necessary: 'consent.dialog.necessary_body', functional: 'consent.dialog.functional_body' } as const
const groups = CONSENT_CATEGORIES.map(category => ({ category, entries: storageRegistry.filter(entry => entry.category === category) }))
const buttonClass = 'min-h-11 rounded-xl bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700'
const focusRing = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand-700'

// showModal() gives the inert page, focus containment, Esc, and focus return to the invoker.
let invoker: Element | null = null
watch(() => consent.settingsOpen, open => {
    const element = dialog.value
    if (!element) return
    if (open && !element.open) {
        functional.value = consent.functional
        invoker = document.activeElement
        element.showModal()
    } else if (!open && element.open) {
        element.close()
    }
}, { immediate: true, flush: 'post' })

/**
 * Saving from the banner's Customize removes the banner, so the browser has
 * no invoker to return focus to. Land on the page heading (or main) instead.
 */
function onClose() {
    consent.closeSettings()
    if (!invoker || invoker.isConnected) return
    invoker = null
    const target = document.querySelector<HTMLElement>('main h1[tabindex="-1"]') ?? document.querySelector<HTMLElement>('main')
    if (!target) return
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
    target.focus({ preventScroll: true })
}
</script>

<template>
  <dialog
    ref="dialog"
    aria-labelledby="consent-dialog-title"
    class="consent-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface-raised p-0 text-ink shadow-xl"
    @close="onClose"
  >
    <div class="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
      <div>
        <h1 id="consent-dialog-title" class="text-lg font-black">{{ t('consent.dialog.title') }}</h1>
        <p class="mt-1 text-sm text-ink-muted">{{ t('consent.dialog.intro') }}</p>
      </div>
      <form method="dialog">
        <button type="submit" :class="['min-h-11 min-w-11 rounded-xl px-3 text-sm font-bold text-ink-muted hover:bg-surface', focusRing]">{{ t('consent.dialog.close') }}</button>
      </form>
    </div>

    <div class="space-y-4 px-5 py-4 sm:px-6">
      <div v-for="group in groups" :key="group.category" class="rounded-xl border border-line p-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h2 :id="`consent-${group.category}-title`" class="font-black">{{ t(titleKey[group.category]) }}</h2>
            <p :id="`consent-${group.category}-body`" class="mt-1 text-sm text-ink-muted">{{ t(bodyKey[group.category]) }}</p>
          </div>
          <label v-if="group.category === 'necessary'" class="flex min-h-11 items-center gap-2 text-sm font-bold text-ink-muted">
            <input type="checkbox" role="switch" checked disabled class="size-5 accent-brand-700" aria-describedby="consent-necessary-body">
            {{ t('consent.dialog.necessary_state') }}
          </label>
          <label v-else class="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
            <input v-model="functional" type="checkbox" role="switch" autofocus :class="['size-5 accent-brand-700', focusRing]" aria-describedby="consent-functional-body">
            {{ t('consent.dialog.functional_toggle') }}
          </label>
        </div>
        <details class="mt-3">
          <summary :class="['flex min-h-11 cursor-pointer items-center rounded-lg text-sm font-bold text-brand-ink', focusRing]">
            {{ t('consent.dialog.details', { count: group.entries.length }) }}
          </summary>
          <div class="overflow-x-auto" role="region" tabindex="0" :aria-labelledby="`consent-${group.category}-caption`"><!-- //NOSONAR: axe "scrollable-region-focusable" needs a keyboard-focusable scroll container -->
            <table class="mt-2 w-full min-w-[34rem] border-collapse text-left text-sm">
              <caption :id="`consent-${group.category}-caption`" class="sr-only">
                {{ t('consent.dialog.table_caption', { category: t(titleKey[group.category]) }) }}
              </caption>
              <thead>
                <tr class="border-b border-line text-ink-muted">
                  <th scope="col" class="py-2 pr-3 font-bold">{{ t('consent.dialog.col_name') }}</th>
                  <th scope="col" class="py-2 pr-3 font-bold">{{ t('consent.dialog.col_kind') }}</th>
                  <th scope="col" class="py-2 pr-3 font-bold">{{ t('consent.dialog.col_purpose') }}</th>
                  <th scope="col" class="py-2 font-bold">{{ t('consent.dialog.col_lifetime') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in group.entries" :key="entry.id" class="border-b border-line align-top last:border-0">
                  <th scope="row" class="py-2 pr-3 font-normal">
                    <code v-for="name in entry.names" :key="name" class="block break-all text-xs">{{ name }}</code>
                  </th>
                  <td class="py-2 pr-3">{{ t(`consent.kind.${entry.kind}`) }}</td>
                  <td class="py-2 pr-3">{{ t(`consent.storage.${entry.id}.purpose`) }}</td>
                  <td class="py-2">{{ t(`consent.storage.${entry.id}.lifetime`) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      </div>
      <RouterLink to="/privacy#cookies" :class="['inline-block rounded text-sm font-bold text-brand-ink underline underline-offset-2', focusRing]" @click="consent.closeSettings()">
        {{ t('consent.dialog.privacy_link') }}
      </RouterLink>
    </div>

    <div class="grid gap-2 border-t border-line px-5 py-4 sm:grid-cols-3 sm:px-6">
      <button type="button" :class="buttonClass" @click="consent.necessaryOnly()">{{ t('consent.dialog.necessary_only') }}</button>
      <button type="button" :class="buttonClass" @click="consent.acceptAll()">{{ t('consent.dialog.accept_all') }}</button>
      <button type="button" :class="buttonClass" @click="consent.save({ functional })">{{ t('consent.dialog.save') }}</button>
    </div>
  </dialog>
</template>

<style>
.consent-dialog:modal {
  overscroll-behavior: contain;
}
.consent-dialog {
  opacity: 0;
  transition-property: opacity, transform, display, overlay;
  transition-duration: 0.2s;
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}
.consent-dialog[open] {
  opacity: 1;
}
@starting-style {
  .consent-dialog[open] {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .consent-dialog {
    transform: translateY(0.75rem);
  }
  .consent-dialog[open] {
    transform: none;
  }
  @starting-style {
    .consent-dialog[open] {
      transform: translateY(0.75rem);
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .consent-dialog {
    transition-duration: 0.1s;
  }
}
.consent-dialog::backdrop {
  overflow: hidden;
  overscroll-behavior: contain;
  background-color: transparent;
  transition-property: background-color, display, overlay;
  transition-duration: 0.2s;
  transition-timing-function: ease-out;
  transition-behavior: allow-discrete;
}
.consent-dialog[open]::backdrop {
  background-color: color-mix(in srgb, var(--color-scrim) 50%, transparent);
}
@starting-style {
  .consent-dialog[open]::backdrop {
    background-color: transparent;
  }
}
</style>
