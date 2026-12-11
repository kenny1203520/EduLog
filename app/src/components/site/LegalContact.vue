<script setup lang="ts">
import { siteConfig } from '@/config/siteConfig'

/** How to reach this site's operator: its contact email, or a pointer to the institution. */
const email = siteConfig.contactEmail
</script>

<template>
    <i18n-t v-if="email" keypath="legal.common.contact_email" tag="p" scope="global">
        <template #email><a :href="`mailto:${email}`">{{ email }}</a></template>
    </i18n-t>
    <p v-else>{{ $t('legal.common.contact_fallback') }}</p>
</template>
