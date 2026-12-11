<script setup lang="ts">
import { useTutorialStore } from '../useTutorialStore'

const tutorial = useTutorialStore()
</script>

<template>
  <div class="sticky top-0 z-30 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-brand-200 bg-brand-soft px-4 py-2 text-sm text-brand-ink" role="status" data-testid="tutorial-banner">
    <svg class="h-4 w-4 shrink-0 text-brand-ink" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></svg>
    <p class="min-w-0 flex-1"><span class="font-bold">{{ $t('tour.banner.title') }}</span> · {{ $t('tour.banner.body') }}</p>
    <button type="button" class="min-h-9 rounded-lg border border-brand-300 bg-surface-raised px-3 text-sm font-bold text-brand-ink hover:bg-brand-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600" @click="tutorial.leave()">{{ $t('tour.banner.leave') }}</button>
  </div>
</template>
