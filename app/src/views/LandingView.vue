<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/useAuthStore'
import SiteHeader from '@/components/site/SiteHeader.vue'
import SiteFooter from '@/components/site/SiteFooter.vue'
import LandingHeroVisual from '@/components/landing/LandingHeroVisual.vue'

const { t } = useI18n()
const auth = useAuthStore()

const getStartedRoute = computed(() => auth.isAuthenticated ? '/dashboard' : '/login')
const getStartedLabel = computed(() => auth.isAuthenticated ? t('site.open_app') : t('landing.hero.primary_cta'))

/** Page sections in order; the header nav is built from this list. */
const SECTION_IDS = ['features', 'audiences', 'workflow', 'privacy'] as const
const sections = computed(() => SECTION_IDS.map(id => ({ id, label: t(`landing.nav.${id}`) })))

const ICONS = {
    editor: 'M16.9 4.5l1.6-1.7a1.9 1.9 0 112.7 2.7L10.6 16a4.5 4.5 0 01-1.9 1.2L6 18l.8-2.7A4.5 4.5 0 018 13.4zM18 14v4.8a2.3 2.3 0 01-2.3 2.2H5.3A2.3 2.3 0 013 18.8V8.3A2.3 2.3 0 015.3 6H10',
    split: 'M12 4.5v15M4.5 19.5h15A1.5 1.5 0 0021 18V6a1.5 1.5 0 00-1.5-1.5h-15A1.5 1.5 0 003 6v12a1.5 1.5 0 001.5 1.5z',
    sync: 'M16 9.3h5V4.4M3 19.6v-5h5m-5 0l3.2 3.2a8.3 8.3 0 0013.8-3.7M4 9.9a8.3 8.3 0 0113.8-3.7L21 9.3',
    classes: 'M6.8 3v2.3M17.3 3v2.3M3 18.8V7.5a2.3 2.3 0 012.3-2.3h13.5A2.3 2.3 0 0121 7.5v11.3M3 18.8A2.3 2.3 0 005.3 21h13.5a2.3 2.3 0 002.2-2.2M3 18.8v-7.5A2.3 2.3 0 015.3 9h13.5a2.3 2.3 0 012.2 2.3v7.5M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01',
    incomplete: 'M9 12h6M9 15.5h6M9 19h3.5M15.7 3.5h1.8A2.3 2.3 0 0119.8 5.8v13.9a2.3 2.3 0 01-2.3 2.3H6.5a2.3 2.3 0 01-2.3-2.3V5.8a2.3 2.3 0 012.3-2.3h1.8M8.3 3.5A1.5 1.5 0 019.8 2h4.4a1.5 1.5 0 011.5 1.5v.5a1 1 0 01-1 1H9.3a1 1 0 01-1-1z',
    ai: 'M9.8 15.9L9 18.8l-.8-2.9a4.5 4.5 0 00-3.1-3.1L2.3 12l2.8-.8a4.5 4.5 0 003.1-3.1L9 5.3l.8 2.8a4.5 4.5 0 003.1 3.1l2.8.8-2.8.8a4.5 4.5 0 00-3.1 3.1zM18.3 8.7L18 9.8l-.3-1a3.4 3.4 0 00-2.4-2.5L14.3 6l1-.3a3.4 3.4 0 002.4-2.4l.3-1 .3 1a3.4 3.4 0 002.4 2.4l1 .3-1 .3a3.4 3.4 0 00-2.4 2.4z',
    people: 'M15 19.1a9.4 9.4 0 006.7-.6 4.1 4.1 0 00-7.5-2.5M15 19.1a6.4 6.4 0 00-.8-3.1M15 19.1A12.3 12.3 0 018.6 21a12.3 12.3 0 01-6.4-1.8 6.4 6.4 0 0112-3.2M12 6.4a3.4 3.4 0 11-6.8 0 3.4 3.4 0 016.8 0zm8.3 2.2a2.6 2.6 0 11-5.3 0 2.6 2.6 0 015.3 0z',
} as const

type FeatureKey = keyof typeof ICONS
/** Bento order; wide cards span two columns. */
const FEATURES: { key: FeatureKey; wide?: boolean }[] = [
    { key: 'editor', wide: true },
    { key: 'split' },
    { key: 'sync' },
    { key: 'classes', wide: true },
    { key: 'incomplete' },
    { key: 'ai' },
    { key: 'people' },
]

const AUDIENCES = ['teachers', 'institutions'] as const
const STEPS = ['step_1', 'step_2', 'step_3'] as const
const PRIVACY_POINTS = ['self_host', 'cookies', 'no_tracking', 'ai', 'open_source'] as const
const REPOSITORY_URL = 'https://github.com/kenny1203520/EduLog'
const CHECK = 'M4.5 12.8l6 6 9-13.5'
</script>

<template>
    <div data-theme="auto" class="landing min-h-dvh bg-surface font-sans text-ink">
        <a href="#main-title" class="skip-link visually-hidden">{{ $t('site.skip_to_content') }}</a>
        <SiteHeader :sections="sections" />

        <main>
            <!-- Hero -->
            <section class="relative isolate" aria-labelledby="main-title">
                <div class="hero-paper absolute inset-0 -z-10" aria-hidden="true"></div>
                <div class="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-28 pt-12 sm:px-6 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-36 lg:pt-20">
                    <div>
                        <p class="inline-flex items-center gap-2 rounded-full border border-line bg-surface-raised px-3 py-1 text-sm font-semibold text-brand-ink">
                            <span class="h-2 w-2 rounded-full bg-accent" aria-hidden="true"></span>
                            {{ $t('landing.hero.eyebrow') }}
                        </p>
                        <i18n-t keypath="landing.hero.title" tag="h1" scope="global" id="main-title" tabindex="-1"
                            class="hero-title mt-6 font-extrabold tracking-tight outline-none">
                            <template #highlight><span class="marker">{{ $t('landing.hero.title_highlight') }}</span></template>
                        </i18n-t>
                        <p class="mt-6 max-w-[38rem] text-lg leading-8 text-ink-muted text-pretty">{{ $t('landing.hero.subtitle') }}</p>
                        <div class="mt-9 flex flex-wrap items-center gap-3">
                            <router-link :to="getStartedRoute" class="cta-primary">
                                {{ getStartedLabel }}
                                <svg class="h-5 w-5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5-5 5M18 12H6" /></svg>
                            </router-link>
                            <a href="#features" class="cta-secondary">{{ $t('landing.hero.secondary_cta') }}</a>
                        </div>
                        <ul class="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-ink-muted" role="list">
                            <li v-for="point in ['autosave', 'bilingual', 'pwa']" :key="point" class="flex items-center gap-2">
                                <svg class="h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" :d="CHECK" /></svg>
                                {{ $t(`landing.hero.points.${point}`) }}
                            </li>
                        </ul>
                    </div>
                    <LandingHeroVisual />
                </div>
            </section>

            <!-- Features -->
            <section id="features" class="scroll-mt-20 border-t border-line bg-surface-raised py-20 sm:py-28" aria-labelledby="features-title">
                <div class="reveal mx-auto max-w-6xl px-4 sm:px-6">
                    <h2 id="features-title" class="section-title">{{ $t('landing.features.heading') }}</h2>
                    <p class="section-intro">{{ $t('landing.features.intro') }}</p>
                    <ul class="mt-12 grid gap-4 md:grid-cols-3" role="list">
                        <li v-for="feature in FEATURES" :key="feature.key"
                            class="flex flex-col gap-5 rounded-3xl border border-line bg-surface p-6 sm:p-8"
                            :class="feature.wide ? 'md:col-span-2 md:flex-row md:items-start' : ''">
                            <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink" aria-hidden="true">
                                <svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8"><path stroke-linecap="round" stroke-linejoin="round" :d="ICONS[feature.key]" /></svg>
                            </span>
                            <div>
                                <h3 class="text-xl font-bold tracking-tight">{{ $t(`landing.features.${feature.key}.title`) }}</h3>
                                <p class="mt-2 leading-7 text-ink-muted text-pretty">{{ $t(`landing.features.${feature.key}.desc`) }}</p>
                            </div>
                        </li>
                    </ul>
                </div>
            </section>

            <!-- Audiences -->
            <section id="audiences" class="scroll-mt-20 py-20 sm:py-28" aria-labelledby="audiences-title">
                <div class="reveal mx-auto max-w-6xl px-4 sm:px-6">
                    <h2 id="audiences-title" class="section-title">{{ $t('landing.audiences.heading') }}</h2>
                    <div class="mt-12 grid gap-4 md:grid-cols-2">
                        <div v-for="(audience, index) in AUDIENCES" :key="audience"
                            class="rounded-3xl border border-line p-6 sm:p-10"
                            :class="index === 0 ? 'bg-surface-raised' : 'bg-brand-soft'">
                            <h3 class="text-2xl font-bold tracking-tight">{{ $t(`landing.audiences.${audience}.title`) }}</h3>
                            <p class="mt-3 leading-7 text-ink-muted">{{ $t(`landing.audiences.${audience}.intro`) }}</p>
                            <ul class="mt-6 space-y-3" role="list">
                                <li v-for="point in ['point_1', 'point_2', 'point_3']" :key="point" class="flex gap-3 leading-7">
                                    <svg class="mt-1.5 h-4 w-4 shrink-0 text-brand-ink" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" :d="CHECK" /></svg>
                                    <span>{{ $t(`landing.audiences.${audience}.${point}`) }}</span>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </section>

            <!-- Workflow -->
            <section id="workflow" class="scroll-mt-20 border-y border-line bg-surface-raised py-20 sm:py-28" aria-labelledby="workflow-title">
                <div class="reveal mx-auto max-w-6xl px-4 sm:px-6">
                    <h2 id="workflow-title" class="section-title">{{ $t('landing.workflow.heading') }}</h2>
                    <ol class="steps mt-12 grid gap-8 md:grid-cols-3" role="list">
                        <li v-for="(step, index) in STEPS" :key="step" class="step relative">
                            <span class="step-number" aria-hidden="true">{{ String(index + 1).padStart(2, '0') }}</span>
                            <h3 class="mt-5 text-xl font-bold tracking-tight">{{ $t(`landing.workflow.${step}.title`) }}</h3>
                            <p class="mt-2 leading-7 text-ink-muted text-pretty">{{ $t(`landing.workflow.${step}.desc`) }}</p>
                        </li>
                    </ol>
                </div>
            </section>

            <!-- Privacy and self-hosting -->
            <section id="privacy" class="scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28" aria-labelledby="privacy-title">
                <div class="reveal mx-auto grid max-w-6xl gap-10 rounded-[2rem] border border-brand-800 bg-brand-950 p-8 text-white sm:p-12 lg:grid-cols-[1fr_1.1fr] lg:p-16">
                    <div>
                        <h2 id="privacy-title" class="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{{ $t('landing.privacy.heading') }}</h2>
                        <p class="mt-4 leading-7 text-brand-100 text-pretty">{{ $t('landing.privacy.intro') }}</p>
                        <a :href="REPOSITORY_URL" target="_blank" rel="noopener noreferrer"
                            class="mt-8 inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-300 px-4 font-bold text-brand-100 transition-colors duration-200 hover:bg-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300">
                            {{ $t('landing.privacy.source_link') }}<span class="visually-hidden">{{ $t('site.footer.new_tab') }}</span>
                            <svg class="h-4 w-4" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6m0-6L10 14M19 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1h5" /></svg>
                        </a>
                    </div>
                    <ul class="space-y-4" role="list">
                        <li v-for="point in PRIVACY_POINTS" :key="point" class="flex gap-3 leading-7">
                            <svg class="mt-1.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" :d="CHECK" /></svg>
                            <span>{{ $t(`landing.privacy.${point}`) }}</span>
                        </li>
                    </ul>
                </div>
            </section>

            <!-- Final call to action -->
            <section class="px-4 pb-24 sm:px-6" aria-labelledby="cta-title">
                <div class="reveal mx-auto max-w-4xl rounded-[2rem] border border-line bg-brand-soft px-6 py-14 text-center sm:px-12">
                    <h2 id="cta-title" class="section-title">{{ $t('landing.cta.heading') }}</h2>
                    <p class="mx-auto mt-4 max-w-xl leading-7 text-ink-muted">{{ $t('landing.cta.subtitle') }}</p>
                    <router-link :to="getStartedRoute" class="cta-primary mt-8">
                        {{ getStartedLabel }}
                        <svg class="h-5 w-5" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5-5 5M18 12H6" /></svg>
                    </router-link>
                </div>
            </section>
        </main>

        <SiteFooter />
    </div>
</template>

<style scoped>
.landing {
    overflow-x: clip;
}

.hero-paper {
    --grid: color-mix(in oklab, var(--color-brand-ink) 10%, transparent);
    background-image:
        radial-gradient(ellipse 60% 55% at 78% 38%, color-mix(in oklab, var(--color-brand-ink) 14%, transparent), transparent 70%),
        linear-gradient(to right, var(--grid) 1px, transparent 1px),
        linear-gradient(to bottom, var(--grid) 1px, transparent 1px);
    background-size: auto, 2rem 2rem, 2rem 2rem;
    mask-image: linear-gradient(to bottom, black 55%, transparent);
}

.hero-title {
    font-size: clamp(2.25rem, 1.4rem + 3.2vw, 3.75rem);
    line-height: 1.15;
    text-wrap: balance;
}

/* Highlighter stroke under the key phrase. Decorative: the text alone carries the meaning. */
.marker {
    padding-inline: 0.08em;
    background-image: linear-gradient(transparent 60%, color-mix(in oklab, var(--color-accent) 32%, transparent) 60% 92%, transparent 92%);
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
}

.section-title {
    max-width: 40rem;
    font-size: clamp(1.75rem, 1.3rem + 1.6vw, 2.5rem);
    font-weight: 800;
    line-height: 1.2;
    letter-spacing: -0.02em;
    text-wrap: balance;
}

.text-center .section-title {
    margin-inline: auto;
}

.section-intro {
    margin-top: 1rem;
    max-width: 40rem;
    font-size: 1.125rem;
    line-height: 1.75;
    color: var(--color-ink-muted);
    text-wrap: pretty;
}

.cta-primary,
.cta-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-block-size: 3rem;
    padding-inline: 1.5rem;
    border: 1px solid transparent;
    border-radius: 1rem;
    font-size: 1.0625rem;
    font-weight: 700;
    text-decoration: none;
    transition: background-color 200ms, border-color 200ms, color 200ms, box-shadow 200ms;
}

.cta-primary {
    background: var(--color-accent);
    color: #fff;
    box-shadow: 0 10px 24px -10px color-mix(in oklab, var(--color-accent) 70%, transparent);
}

.cta-primary:hover {
    background: var(--color-accent-hover);
    box-shadow: 0 14px 28px -10px color-mix(in oklab, var(--color-accent) 80%, transparent);
}

.cta-secondary {
    border-color: var(--color-line-strong);
    background: var(--color-surface-raised);
    color: var(--color-ink);
}

.cta-secondary:hover {
    border-color: var(--color-brand-ink);
    color: var(--color-brand-ink);
}

.cta-primary:focus-visible,
.cta-secondary:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 3px;
}

.step-number {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    inline-size: 3.25rem;
    block-size: 3.25rem;
    border: 2px solid var(--color-accent-ink);
    border-radius: 1rem;
    background: var(--color-surface-raised);
    color: var(--color-accent-ink);
    font-size: 1.125rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
}

/* A dashed line joins the steps on wide screens. */
@media (min-width: 48rem) {
    .step:not(:last-child)::after {
        content: "";
        position: absolute;
        inset-block-start: 1.625rem;
        inset-inline: 4.25rem -1rem;
        border-block-start: 2px dashed var(--color-line);
    }
}

@media (forced-colors: active) {
    .marker {
        background-image: none;
        text-decoration: underline;
    }
}
</style>
