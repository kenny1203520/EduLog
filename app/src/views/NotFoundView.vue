<script setup lang="ts">
import { useAuthStore } from '@/stores/useAuthStore'
import SiteHeader from '@/components/site/SiteHeader.vue'
import SiteFooter from '@/components/site/SiteFooter.vue'

const auth = useAuthStore()
</script>

<template>
    <div data-theme="auto" class="flex min-h-dvh flex-col bg-surface font-sans text-ink">
        <a href="#main-title" class="skip-link visually-hidden">{{ $t('site.skip_to_content') }}</a>
        <SiteHeader />

        <main class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-20 sm:px-6">
            <p class="font-bold text-accent-ink">{{ $t('legal.not_found.eyebrow') }}</p>
            <h1 id="main-title" tabindex="-1" class="not-found-title mt-3 max-w-[20ch] font-extrabold tracking-tight outline-none">{{ $t('legal.not_found.title') }}</h1>
            <p class="mt-4 max-w-[60ch] text-lg leading-8 text-ink-muted text-pretty">{{ $t('legal.not_found.body') }}</p>
            <ul class="mt-9 flex flex-wrap gap-3" role="list">
                <li>
                    <router-link to="/" class="not-found-link">{{ $t('legal.not_found.home') }}</router-link>
                </li>
                <li v-if="auth.isAuthenticated">
                    <router-link :to="{ name: 'dashboard' }" class="not-found-link">{{ $t('legal.not_found.dashboard') }}</router-link>
                </li>
            </ul>
        </main>

        <SiteFooter />
    </div>
</template>

<style scoped>
.not-found-title {
    font-size: clamp(2.25rem, 1.6rem + 2.4vw, 3.5rem);
    line-height: 1.15;
    text-wrap: balance;
}

.not-found-link {
    display: inline-flex;
    align-items: center;
    min-block-size: 3rem;
    padding-inline: 1.5rem;
    border: 1px solid var(--color-line-strong);
    border-radius: 1rem;
    background: var(--color-surface-raised);
    color: var(--color-ink);
    font-weight: 700;
    text-decoration: none;
    transition: border-color 200ms, color 200ms;
}

.not-found-link:hover {
    border-color: var(--color-brand-ink);
    color: var(--color-brand-ink);
}

.not-found-link:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 3px;
}
</style>
