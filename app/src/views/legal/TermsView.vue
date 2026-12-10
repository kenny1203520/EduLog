<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/site/LegalPage.vue'
import LegalContact from '@/components/site/LegalContact.vue'
import LegalLink from '@/components/site/LegalLink.vue'

const { t } = useI18n()

const SECTIONS = ['accounts', 'acceptable_use', 'content', 'ai', 'availability', 'liability', 'termination', 'changes', 'law'] as const
const PROHIBITED = ['access', 'harm', 'unlawful'] as const
</script>

<template>
    <LegalPage v-slot="{ operator }" page="terms" :sections="SECTIONS">
        <p>{{ $t('legal.terms.intro', { operator }) }}</p>

        <section id="accounts" class="mt-12">
            <h2>{{ $t('legal.terms.accounts.heading') }}</h2>
            <p>{{ $t('legal.terms.accounts.p1') }}</p>
        </section>

        <section id="acceptable_use">
            <h2>{{ $t('legal.terms.acceptable_use.heading') }}</h2>
            <p>{{ $t('legal.terms.acceptable_use.p1') }}</p>
            <ul>
                <li v-for="item in PROHIBITED" :key="item">{{ t(`legal.terms.acceptable_use.${item}`) }}</li>
            </ul>
        </section>

        <section id="content">
            <h2>{{ $t('legal.terms.content.heading') }}</h2>
            <p>{{ $t('legal.terms.content.p1') }}</p>
            <i18n-t keypath="legal.terms.content.p2" tag="p" scope="global">
                <template #operator>{{ operator }}</template>
                <template #privacy><LegalLink page="privacy">{{ $t('site.links.privacy') }}</LegalLink></template>
            </i18n-t>
        </section>

        <section id="ai">
            <h2>{{ $t('legal.terms.ai.heading') }}</h2>
            <p>{{ $t('legal.terms.ai.p1') }}</p>
        </section>

        <section id="availability">
            <h2>{{ $t('legal.terms.availability.heading') }}</h2>
            <p>{{ $t('legal.terms.availability.p1', { operator }) }}</p>
        </section>

        <section id="liability">
            <h2>{{ $t('legal.terms.liability.heading') }}</h2>
            <p>{{ $t('legal.terms.liability.p1', { operator }) }}</p>
        </section>

        <section id="termination">
            <h2>{{ $t('legal.terms.termination.heading') }}</h2>
            <p>{{ $t('legal.terms.termination.p1', { operator }) }}</p>
        </section>

        <section id="changes">
            <h2>{{ $t('legal.terms.changes.heading') }}</h2>
            <p>{{ $t('legal.terms.changes.p1') }}</p>
        </section>

        <section id="law">
            <h2>{{ $t('legal.terms.law.heading') }}</h2>
            <p>{{ $t('legal.terms.law.p1', { operator }) }}</p>
            <LegalContact />
        </section>
    </LegalPage>
</template>
