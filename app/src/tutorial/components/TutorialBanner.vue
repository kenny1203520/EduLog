<script setup lang="ts">
import { useTutorialStore } from '../useTutorialStore'

const tutorial = useTutorialStore()
</script>

<template>
  <div class="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-950" role="status" data-testid="tutorial-banner">
    <svg class="h-4 w-4 shrink-0 text-emerald-700" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></svg>
    <p class="min-w-0 flex-1"><span class="font-bold">{{ $t('tour.banner.title') }}</span> · {{ $t('tour.banner.body') }}</p>
    <button type="button" class="min-h-9 rounded-lg border border-emerald-300 bg-white px-3 text-sm font-bold text-emerald-800 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600" @click="tutorial.leave()">{{ $t('tour.banner.leave') }}</button>
  </div>
</template>
