<script setup lang="ts">
import { siteConfig } from '@/config/siteConfig'
import { useConsentStore } from '@/consent/useConsentStore'
import LegalLink from './LegalLink.vue'

const LOGO_SRC = '/pwa-192x192.png'
const REPOSITORY_URL = 'https://github.com/kenny1203520/EduLog'
const LICENSE_URL = 'https://www.apache.org/licenses/LICENSE-2.0'

const consent = useConsentStore()
const year = new Date().getFullYear()
const legalPages = ['privacy', 'terms', 'accessibility'] as const
</script>

<template>
    <footer class="border-t border-line bg-surface text-ink print:hidden">
        <div class="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
            <div class="space-y-3">
                <p class="flex items-center gap-2.5 text-lg font-extrabold">
                    <img :src="LOGO_SRC" alt="" width="32" height="32" loading="lazy" class="h-8 w-8 rounded-lg border border-line" />
                    EduLog
                </p>
                <p class="max-w-xs text-sm leading-6 text-ink-muted">{{ $t('site.footer.tagline') }}</p>
                <p v-if="siteConfig.operatorName" class="text-sm text-ink-muted">{{ $t('site.footer.operated_by', { name: siteConfig.operatorName }) }}</p>
                <p v-if="siteConfig.contactEmail" class="text-sm">
                    <span class="text-ink-muted">{{ $t('site.footer.contact') }}</span>
                    {{ ' ' }}
                    <a :href="`mailto:${siteConfig.contactEmail}`" class="footer-link">{{ siteConfig.contactEmail }}</a>
                </p>
            </div>

            <div>
                <h2 class="text-sm font-bold text-ink">{{ $t('site.footer.legal_heading') }}</h2>
                <ul class="mt-3 space-y-1" role="list">
                    <li v-for="page in legalPages" :key="page">
                        <LegalLink :page="page" class="footer-link">{{ $t(`site.links.${page}`) }}</LegalLink>
                    </li>
                    <li>
                        <button type="button" class="footer-link" @click="consent.openSettings()">{{ $t('site.footer.cookie_settings') }}</button>
                    </li>
                </ul>
            </div>

            <div>
                <h2 class="text-sm font-bold text-ink">{{ $t('site.footer.project_heading') }}</h2>
                <ul class="mt-3 space-y-1" role="list">
                    <li>
                        <a :href="REPOSITORY_URL" target="_blank" rel="noopener noreferrer" class="footer-link">
                            {{ $t('site.footer.source') }}<span class="visually-hidden">{{ $t('site.footer.new_tab') }}</span>
                            <svg class="h-3.5 w-3.5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6m0-6L10 14M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5" /></svg>
                        </a>
                    </li>
                    <li>
                        <a :href="LICENSE_URL" target="_blank" rel="noopener noreferrer" class="footer-link">
                            {{ $t('site.footer.license') }}<span class="visually-hidden">{{ $t('site.footer.new_tab') }}</span>
                            <svg class="h-3.5 w-3.5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6m0-6L10 14M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5" /></svg>
                        </a>
                    </li>
                </ul>
            </div>
        </div>
        <div class="border-t border-line">
            <p class="mx-auto max-w-6xl px-4 py-6 text-sm text-ink-muted sm:px-6">{{ $t('site.footer.copyright', { year }) }}</p>
        </div>
    </footer>
</template>

<style scoped>
.footer-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-block-size: 2.75rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--color-brand-ink);
    text-decoration: underline;
    text-decoration-color: transparent;
    text-underline-offset: 0.25em;
    transition: text-decoration-color 200ms;
    cursor: pointer;
}

.footer-link:hover {
    text-decoration-color: currentColor;
}

.footer-link:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 2px;
}
</style>
