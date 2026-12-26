<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import type { Crumb } from '@/utils/breadcrumbs'

const props = defineProps<{ items: Array<Crumb & { linked: boolean }>; canGoBack: boolean }>()
defineEmits<{ back: [] }>()

const { t } = useI18n()
const route = useRoute()
// On a narrow screen only the parent and this page show until asked.
const expanded = ref(false)
watch(() => route.path, () => { expanded.value = false })
const hidden = (index: number) => !expanded.value && index < props.items.length - 2
</script>

<template>
    <div class="flex min-w-0 flex-1 items-center gap-2">
        <button v-if="canGoBack" type="button" data-test="breadcrumb-back" :aria-label="t('common.previous_page')" :title="t('common.previous_page')"
            class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-brand-soft hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
            @click="$emit('back')">
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6" /></svg>
        </button>
        <nav :aria-label="t('common.breadcrumbs')" class="breadcrumbs min-w-0">
            <ol class="flex min-w-0 flex-wrap items-center text-sm">
                <li v-if="items.length > 2 && !expanded" class="crumb-more sm:hidden">
                    <button type="button" data-test="breadcrumb-more" :aria-label="t('common.show_full_path')"
                        class="min-h-11 min-w-11 rounded-lg font-bold text-ink-muted hover:bg-brand-soft hover:text-brand-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
                        @click="expanded = true">…</button>
                </li>
                <li v-for="(item, index) in items" :key="index" class="flex min-w-0 items-center" :class="{ 'max-sm:hidden': hidden(index) }">
                    <component :is="item.linked ? 'RouterLink' : 'span'" :to="item.linked ? item.to : undefined"
                        :aria-current="index === items.length - 1 ? 'page' : undefined"
                        class="flex min-h-11 items-center break-words rounded-lg px-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
                        :class="index === items.length - 1 ? 'font-bold text-ink' : item.linked ? 'text-ink-muted underline-offset-4 hover:text-brand-ink hover:underline' : 'text-ink-muted'">
                        {{ item.text || t(item.labelKey) }}
                    </component>
                </li>
            </ol>
        </nav>
    </div>
</template>

<style scoped>
/* The empty alternative keeps the divider out of the accessibility tree. */
.breadcrumbs li + li::before {
    content: '›';
    content: '›' / '';
    padding-inline: 0.125rem;
    color: var(--color-ink-muted);
}
/* The "…" item is only there on a narrow screen; wide ones start with no divider. */
@media (min-width: 40rem) {
    .breadcrumbs li.crumb-more + li::before {
        content: none;
    }
}
</style>
