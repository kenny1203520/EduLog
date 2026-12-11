<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { legalVersion, siteConfig } from '@/config/siteConfig'
import SiteHeader from './SiteHeader.vue'
import SiteFooter from './SiteFooter.vue'

/**
 * Shell of a legal page: title, effective date, the operator's own policy if
 * configured, a table of contents, and the page's sections (the default slot).
 * Each id in `sections` must match a <section id> in the slot, and its label
 * is legal.<page>.<id>.heading.
 */
const props = defineProps<{
    page: 'privacy' | 'terms' | 'accessibility'
    sections: readonly string[]
}>()

const { t, locale } = useI18n()

/** Name used in the text for whoever runs this deployment. */
const operator = computed(() => siteConfig.operatorName ?? t('legal.common.operator_fallback'))

const effectiveDate = legalVersion()
const effectiveDateLabel = computed(() =>
    // Noon UTC keeps the calendar day in every time zone.
    new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${effectiveDate}T12:00:00Z`)),
)

/** The operator's own policy, when they publish one, takes precedence over this page. */
const externalUrl = computed(() => {
    if (props.page === 'privacy') return siteConfig.privacyPolicyUrl
    if (props.page === 'terms') return siteConfig.termsUrl
    return undefined
})

const toc = computed(() => props.sections.map(id => ({ id, label: t(`legal.${props.page}.${id}.heading`) })))
</script>

<template>
    <div data-theme="auto" class="min-h-dvh bg-surface font-sans text-ink">
        <a href="#main-title" class="skip-link visually-hidden">{{ $t('site.skip_to_content') }}</a>
        <SiteHeader />

        <main class="mx-auto max-w-6xl px-4 pb-24 pt-12 sm:px-6 sm:pt-16">
            <div class="max-w-[70ch]">
                <h1 id="main-title" tabindex="-1" class="legal-title font-extrabold tracking-tight outline-none">{{ $t(`legal.${page}.title`) }}</h1>
                <i18n-t keypath="legal.common.last_updated" tag="p" scope="global" class="mt-3 text-ink-muted">
                    <template #date><time :datetime="effectiveDate">{{ effectiveDateLabel }}</time></template>
                </i18n-t>
                <i18n-t v-if="externalUrl" keypath="legal.common.external_notice" tag="p" scope="global"
                    class="legal-notice mt-6 rounded-2xl border border-line-strong bg-surface-raised p-5 leading-7">
                    <template #link><a :href="externalUrl">{{ $t(`legal.${page}.external_link`) }}</a></template>
                </i18n-t>
            </div>

            <div class="mt-10 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-12">
                <nav aria-labelledby="legal-toc-label" class="legal-toc print:hidden lg:sticky lg:top-24 lg:self-start">
                    <p id="legal-toc-label" class="text-sm font-bold text-ink-muted">{{ $t('site.nav.label') }}</p>
                    <ol class="mt-2 border-s border-line">
                        <li v-for="item in toc" :key="item.id">
                            <a :href="`#${item.id}`" class="toc-link">{{ item.label }}</a>
                        </li>
                    </ol>
                </nav>

                <div class="legal-prose mt-10 lg:mt-0">
                    <slot :operator="operator" />
                </div>
            </div>
        </main>

        <SiteFooter />
    </div>
</template>

<style scoped>
.legal-title {
    font-size: clamp(2rem, 1.6rem + 1.6vw, 3rem);
    line-height: 1.15;
    text-wrap: balance;
}

.legal-notice a,
.legal-prose :deep(a) {
    color: var(--color-brand-ink);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 0.2em;
    overflow-wrap: anywhere;
}

.legal-notice a:focus-visible,
.legal-prose :deep(a:focus-visible),
.toc-link:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 2px;
    border-radius: 0.25rem;
}

.toc-link {
    display: flex;
    align-items: center;
    min-block-size: 2.75rem;
    margin-inline-start: -1px;
    padding-inline: 1rem 0.5rem;
    border-inline-start: 2px solid transparent;
    color: var(--color-ink-muted);
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.4;
    text-decoration: none;
    transition: color 200ms, border-color 200ms;
}

.toc-link:hover {
    border-inline-start-color: var(--color-brand-ink);
    color: var(--color-brand-ink);
}

/* Long-form text: about 70 characters a line, 17px, generous leading. */
.legal-prose {
    max-width: 70ch;
    font-size: 1.0625rem;
    line-height: 1.8;
}

.legal-prose :deep(section) {
    scroll-margin-top: 6rem;
}

.legal-prose :deep(section + section) {
    margin-top: 3rem;
}

.legal-prose :deep(h2) {
    margin-bottom: 0.75rem;
    font-size: 1.5rem;
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: -0.01em;
    text-wrap: balance;
}

.legal-prose :deep(h3) {
    margin-block: 2rem 0.5rem;
    font-size: 1.1875rem;
    font-weight: 700;
    line-height: 1.4;
}

.legal-prose :deep(p) {
    text-wrap: pretty;
    overflow-wrap: break-word;
}

.legal-prose :deep(:is(p, ul, ol, .table-scroll) + :is(p, ul, ol, .table-scroll, button)) {
    margin-top: 1rem;
}

.legal-prose :deep(ul) {
    padding-inline-start: 1.5rem;
    list-style: disc;
}

.legal-prose :deep(li + li) {
    margin-top: 0.5rem;
}

@media print {
    .legal-prose {
        max-width: none;
        font-size: 11pt;
    }

    .legal-prose :deep(:is(h2, h3)) {
        break-after: avoid-page;
    }
}
</style>
