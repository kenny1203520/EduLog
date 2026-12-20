<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/site/LegalPage.vue'
import LegalContact from '@/components/site/LegalContact.vue'
import { CONSENT_CATEGORIES, storageRegistry } from '@/consent/storageRegistry'
import { useConsentStore } from '@/consent/useConsentStore'

const { t } = useI18n()
const consent = useConsentStore()

const SECTIONS = ['controller', 'data', 'purposes', 'use', 'ai', 'not_sold', 'rights', 'not_providing', 'security', 'cookies', 'eu', 'changes'] as const
const DATA_ITEMS = ['account', 'students', 'reports', 'audit', 'ai', 'technical'] as const
const PURPOSES = ['teaching', 'account', 'security', 'ai'] as const
const USE_ITEMS = ['period', 'region', 'recipients', 'method'] as const
const RIGHTS = ['access', 'copy', 'correct', 'stop', 'erase'] as const

const categoryTitle = { necessary: 'consent.dialog.necessary_title', functional: 'consent.dialog.functional_title' } as const
const categoryBody = { necessary: 'consent.dialog.necessary_body', functional: 'consent.dialog.functional_body' } as const
/** The cookie tables render from the registry, so every stored item is disclosed. */
const storageGroups = CONSENT_CATEGORIES.map(category => ({
    category,
    title: categoryTitle[category],
    body: categoryBody[category],
    entries: storageRegistry.filter(entry => entry.category === category),
}))
</script>

<template>
    <LegalPage v-slot="{ operator }" page="privacy" :sections="SECTIONS">
        <p>{{ $t('legal.privacy.intro') }}</p>

        <section id="controller" class="mt-12">
            <h2>{{ $t('legal.privacy.controller.heading') }}</h2>
            <p>{{ $t('legal.privacy.controller.p1', { operator }) }}</p>
            <LegalContact />
        </section>

        <section id="data">
            <h2>{{ $t('legal.privacy.data.heading') }}</h2>
            <p>{{ $t('legal.privacy.data.intro') }}</p>
            <ul>
                <li v-for="item in DATA_ITEMS" :key="item">{{ t(`legal.privacy.data.${item}`) }}</li>
            </ul>
        </section>

        <section id="purposes">
            <h2>{{ $t('legal.privacy.purposes.heading') }}</h2>
            <ul>
                <li v-for="item in PURPOSES" :key="item">{{ t(`legal.privacy.purposes.${item}`) }}</li>
            </ul>
        </section>

        <section id="use">
            <h2>{{ $t('legal.privacy.use.heading') }}</h2>
            <ul>
                <li v-for="item in USE_ITEMS" :key="item">{{ t(`legal.privacy.use.${item}`, { operator }) }}</li>
            </ul>
        </section>

        <section id="ai">
            <h2>{{ $t('legal.privacy.ai.heading') }}</h2>
            <p>{{ $t('legal.privacy.ai.p1') }}</p>
            <p>{{ $t('legal.privacy.ai.p2') }}</p>
            <p>{{ $t('legal.privacy.ai.p3') }}</p>
        </section>

        <section id="not_sold">
            <h2>{{ $t('legal.privacy.not_sold.heading') }}</h2>
            <p>{{ $t('legal.privacy.not_sold.p1') }}</p>
        </section>

        <section id="rights">
            <h2>{{ $t('legal.privacy.rights.heading') }}</h2>
            <p>{{ $t('legal.privacy.rights.intro') }}</p>
            <ul>
                <li v-for="item in RIGHTS" :key="item">{{ t(`legal.privacy.rights.${item}`) }}</li>
            </ul>
            <p>{{ $t('legal.privacy.rights.how', { operator }) }}</p>
            <LegalContact />
        </section>

        <section id="not_providing">
            <h2>{{ $t('legal.privacy.not_providing.heading') }}</h2>
            <p>{{ $t('legal.privacy.not_providing.p1') }}</p>
        </section>

        <section id="security">
            <h2>{{ $t('legal.privacy.security.heading') }}</h2>
            <p>{{ $t('legal.privacy.security.p1', { operator }) }}</p>
        </section>

        <section id="cookies">
            <h2>{{ $t('legal.privacy.cookies.heading') }}</h2>
            <p>{{ $t('legal.privacy.cookies.p1') }}</p>
            <p>{{ $t('legal.privacy.cookies.p2') }}</p>
            <button type="button" class="cookie-settings print:hidden" @click="consent.openSettings()">
                {{ $t('site.footer.cookie_settings') }}
            </button>

            <template v-for="group in storageGroups" :key="group.category">
                <h3>{{ t(group.title) }}</h3>
                <p>{{ t(group.body) }}</p>
                <div class="table-scroll" role="region" tabindex="0" :aria-labelledby="`storage-${group.category}-caption`"><!-- //NOSONAR: axe "scrollable-region-focusable" needs a keyboard-focusable scroll container -->
                    <table>
                        <caption :id="`storage-${group.category}-caption`">
                            {{ $t('consent.dialog.table_caption', { category: t(group.title) }) }}
                        </caption>
                        <thead>
                            <tr>
                                <th scope="col">{{ $t('consent.dialog.col_name') }}</th>
                                <th scope="col">{{ $t('consent.dialog.col_kind') }}</th>
                                <th scope="col">{{ $t('consent.dialog.col_purpose') }}</th>
                                <th scope="col">{{ $t('consent.dialog.col_lifetime') }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="entry in group.entries" :key="entry.id">
                                <th scope="row">
                                    <code v-for="name in entry.names" :key="name">{{ name }}</code>
                                </th>
                                <td>{{ t(`consent.kind.${entry.kind}`) }}</td>
                                <td>{{ t(`consent.storage.${entry.id}.purpose`) }}</td>
                                <td>{{ t(`consent.storage.${entry.id}.lifetime`) }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </template>
            <p>{{ $t('legal.privacy.cookies.panel') }}</p>
        </section>

        <section id="eu">
            <h2>{{ $t('legal.privacy.eu.heading') }}</h2>
            <p>{{ $t('legal.privacy.eu.p1', { operator }) }}</p>
            <p>{{ $t('legal.privacy.eu.p2') }}</p>
        </section>

        <section id="changes">
            <h2>{{ $t('legal.privacy.changes.heading') }}</h2>
            <p>{{ $t('legal.privacy.changes.p1') }}</p>
        </section>
    </LegalPage>
</template>

<style scoped>
.cookie-settings {
    display: inline-flex;
    align-items: center;
    min-block-size: 2.75rem;
    padding-inline: 1.25rem;
    border: 1px solid var(--color-line-strong);
    border-radius: 0.75rem;
    background: var(--color-surface-raised);
    color: var(--color-ink);
    font-weight: 700;
    cursor: pointer;
    transition: border-color 200ms, color 200ms;
}

.cookie-settings:hover {
    border-color: var(--color-brand-ink);
    color: var(--color-brand-ink);
}

.cookie-settings:focus-visible,
.table-scroll:focus-visible {
    outline: 2px solid var(--color-brand-ink);
    outline-offset: 2px;
}

.table-scroll {
    overflow-x: auto;
    border: 1px solid var(--color-line);
    border-radius: 1rem;
    background: var(--color-surface-raised);
}

table {
    inline-size: 100%;
    min-inline-size: 36rem;
    border-collapse: collapse;
    font-size: 1rem;
    line-height: 1.6;
    text-align: start;
}

caption {
    padding: 0.875rem 1rem 0;
    font-weight: 700;
    text-align: start;
}

th,
td {
    padding: 0.75rem 1rem;
    vertical-align: top;
    text-align: start;
}

thead th {
    border-block-end: 1px solid var(--color-line-strong);
    color: var(--color-ink-muted);
    font-size: 0.9375rem;
    text-wrap: balance;
}

tbody tr + tr > * {
    border-block-start: 1px solid var(--color-line);
}

tbody th {
    font-weight: 400;
}

code {
    display: block;
    font-size: 0.9375rem;
    /* Names stay whole; the table wrapper scrolls on narrow screens. */
    white-space: nowrap;
}

@media print {
    .table-scroll {
        overflow: visible;
    }

    table {
        min-inline-size: 0;
    }
}
</style>
