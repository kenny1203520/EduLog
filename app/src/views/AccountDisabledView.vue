<script setup lang="ts">
import { useI18n } from 'vue-i18n'
const { t } = useI18n()
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-surface p-6">
    <section class="w-full max-w-lg rounded-3xl border border-line bg-surface-raised p-8 text-center shadow-sm">
      <div class="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-warning-soft text-warning-ink" aria-hidden="true">!</div>
      <h1 class="text-2xl font-bold text-ink">{{ t('auth.account_disabled_title') }}</h1>
      <p class="mt-3 text-ink-muted">{{ t('auth.account_disabled_message') }}</p>
      <RouterLink class="mt-7 inline-flex rounded-xl bg-brand-700 px-5 py-3 font-semibold text-white hover:bg-brand-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2" to="/login">
        {{ t('auth.account_disabled_login') }}
      </RouterLink>
    </section>
  </main>
</template>
