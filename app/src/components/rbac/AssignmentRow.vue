<script setup lang="ts">
import StatusBadge from '@/components/ui/StatusBadge.vue'

/** One assignment as a line of facts and actions; the editor opens inside the same item. */
defineProps<{
    name: string
    role: string
    period: string
    status: string
    tone: 'brand' | 'info' | 'neutral' | 'warning' | 'danger'
    muted?: boolean
    /** An entry that is only the editor, for a record that does not exist yet. */
    blank?: boolean
}>()
</script>

<template>
    <li class="rounded-xl border border-line bg-surface-raised">
        <div v-if="!blank" class="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
            <div class="min-w-0 flex-1 basis-56">
                <p class="flex flex-wrap items-center gap-2 text-sm">
                    <span class="min-w-0 break-words font-black" :class="muted ? 'text-ink-muted line-through' : 'text-ink'">{{ name }}</span>
                    <span class="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-bold text-ink-muted">{{ role }}</span>
                    <StatusBadge :tone="tone">{{ status }}</StatusBadge>
                </p>
                <p class="mt-1 text-xs text-ink-muted">{{ period }}</p>
                <slot name="note" />
            </div>
            <div class="ml-auto flex shrink-0 gap-2"><slot name="actions" /></div>
        </div>
        <slot />
    </li>
</template>
