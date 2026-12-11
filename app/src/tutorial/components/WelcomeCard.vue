<script setup lang="ts">
import { ref } from 'vue'
import { useRoute } from 'vue-router'
import { useTutorialStore } from '../useTutorialStore'
import { FIRST_LESSON } from '../lessons'

const tutorial = useTutorialStore()
const route = useRoute()
/** "Later" hides the card for this visit only; it comes back next sign-in. */
const later = ref(false)
</script>

<template>
  <!-- A region, not a dialog: it never takes focus from what the user came to do. -->
  <section v-if="!later" class="fixed bottom-4 right-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-gray-200 bg-white p-5 shadow-xl" aria-labelledby="tutorial-welcome-title" data-testid="tutorial-welcome">
    <div class="flex items-start gap-3">
      <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700" aria-hidden="true">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></svg>
      </span>
      <div class="min-w-0">
        <h2 id="tutorial-welcome-title" class="text-base font-bold text-gray-900">{{ $t('tour.welcome.title') }}</h2>
        <p class="mt-1 text-sm leading-relaxed text-gray-600">{{ $t('tour.welcome.body') }}</p>
      </div>
    </div>
    <div class="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" class="min-h-11 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 md:min-h-9" data-testid="tutorial-welcome-start" @click="tutorial.start(FIRST_LESSON, route.fullPath)">{{ $t('tour.welcome.start') }}</button>
      <button type="button" class="min-h-11 rounded-xl px-3 text-sm font-bold text-gray-600 hover:bg-gray-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 md:min-h-9" @click="later = true">{{ $t('tour.welcome.later') }}</button>
      <button type="button" class="ml-auto min-h-11 rounded-xl px-3 text-sm text-gray-500 hover:text-gray-800 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 md:min-h-9" data-testid="tutorial-welcome-dismiss" @click="tutorial.dismissWelcome()">{{ $t('tour.welcome.dismiss') }}</button>
    </div>
    <p class="mt-3 text-xs text-gray-500">{{ $t('tour.welcome.where') }}</p>
  </section>
</template>
