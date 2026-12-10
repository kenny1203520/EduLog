<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LegalPage from '@/components/site/LegalPage.vue'
import LegalContact from '@/components/site/LegalContact.vue'

const { t } = useI18n()

const SECTIONS = ['commitment', 'measures', 'limitations', 'feedback'] as const
const MEASURES = ['landmarks', 'keyboard', 'contrast', 'motion', 'forced_colors', 'languages', 'zoom'] as const
const LIMITATIONS = ['app_design', 'light_only', 'editor'] as const
const ISSUES_URL = 'https://github.com/kenny1203520/EduLog/issues'
</script>

<template>
    <LegalPage page="accessibility" :sections="SECTIONS">
        <p>{{ $t('legal.accessibility.intro') }}</p>

        <section id="commitment" class="mt-12">
            <h2>{{ $t('legal.accessibility.commitment.heading') }}</h2>
            <p>{{ $t('legal.accessibility.commitment.p1') }}</p>
        </section>

        <section id="measures">
            <h2>{{ $t('legal.accessibility.measures.heading') }}</h2>
            <p>{{ $t('legal.accessibility.measures.intro') }}</p>
            <ul>
                <li v-for="item in MEASURES" :key="item">{{ t(`legal.accessibility.measures.${item}`) }}</li>
            </ul>
        </section>

        <section id="limitations">
            <h2>{{ $t('legal.accessibility.limitations.heading') }}</h2>
            <p>{{ $t('legal.accessibility.limitations.intro') }}</p>
            <ul>
                <li v-for="item in LIMITATIONS" :key="item">{{ t(`legal.accessibility.limitations.${item}`) }}</li>
            </ul>
        </section>

        <section id="feedback">
            <h2>{{ $t('legal.accessibility.feedback.heading') }}</h2>
            <p>{{ $t('legal.accessibility.feedback.p1') }}</p>
            <LegalContact />
            <i18n-t keypath="legal.accessibility.feedback.github" tag="p" scope="global">
                <template #link>
                    <a :href="ISSUES_URL" target="_blank" rel="noopener noreferrer">{{ $t('legal.accessibility.feedback.github_link') }}<span class="visually-hidden">{{ $t('site.footer.new_tab') }}</span></a>
                </template>
            </i18n-t>
        </section>
    </LegalPage>
</template>
