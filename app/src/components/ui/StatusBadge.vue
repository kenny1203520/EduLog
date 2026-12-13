<script setup lang="ts">
import { computed } from 'vue'

export type StatusTone = 'brand' | 'success' | 'info' | 'warning' | 'danger' | 'neutral'

/**
 * One look for every status pill: a soft fill with the matching ink colour from
 * the theme tokens, so it stays readable in light and dark. Pass `outlined` for a
 * pill on a busy background. Colour alone must not carry the meaning: the slot
 * always holds the status as text.
 */
const props = withDefaults(defineProps<{
    tone?: StatusTone
    /** xs and sm set their own text size; inherit takes the surrounding size. */
    size?: 'xs' | 'sm' | 'md' | 'inherit'
    outlined?: boolean
}>(), { tone: 'neutral', size: 'inherit', outlined: false })

const TONES: Record<StatusTone, string> = {
    brand: 'bg-brand-soft text-brand-ink border-brand-ink/30',
    success: 'bg-success-soft text-success-ink border-success-ink/30',
    info: 'bg-info-soft text-info-ink border-info-ink/30',
    warning: 'bg-warning-soft text-warning-ink border-warning-ink/30',
    danger: 'bg-danger-soft text-danger-ink border-danger-ink/30',
    neutral: 'bg-surface-muted text-ink-muted border-line-strong',
}
const SIZES = { xs: 'px-2 py-0.5 text-[10px]', sm: 'px-2 py-0.5 text-xs', md: 'px-3 py-1 text-sm', inherit: 'px-2 py-0.5' }
const classes = computed(() => [TONES[props.tone], SIZES[props.size], props.outlined ? 'border' : ''])
</script>

<template>
    <span class="inline-flex items-center rounded-full font-bold" :class="classes"><slot /></span>
</template>
