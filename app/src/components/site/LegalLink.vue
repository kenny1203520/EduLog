<script setup lang="ts">
import { computed } from 'vue'
import { siteConfig } from '@/config/siteConfig'

/**
 * A link to one of the site's legal pages. When the operator points the
 * privacy policy or terms at their own URL, that URL wins over the built-in page.
 */
const props = defineProps<{ page: 'privacy' | 'terms' | 'accessibility' }>()

const external = computed(() => {
    if (props.page === 'privacy') return siteConfig.privacyPolicyUrl
    if (props.page === 'terms') return siteConfig.termsUrl
    return undefined
})
</script>

<template>
    <a v-if="external" :href="external"><slot /></a>
    <router-link v-else :to="`/${page}`"><slot /></router-link>
</template>
