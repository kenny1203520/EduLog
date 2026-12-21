<script setup lang="ts">
/** One sign-in or verification method: icon, name, status and its actions. */
defineProps<{ title: string; description?: string; status?: 'enabled' | 'not_set' | 'pending' | 'disabled'; muted?: boolean }>()
</script>

<template>
    <div class="flex flex-col gap-4 rounded-2xl border p-4 transition-colors duration-200 sm:flex-row sm:items-center"
        :class="muted ? 'border-dashed border-line bg-surface/60' : 'border-line bg-surface-raised hover:border-line'">
        <div class="flex min-w-0 flex-1 items-start gap-4">
            <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                :class="muted ? 'bg-surface-muted text-ink-muted' : 'bg-brand-soft text-brand-ink'" aria-hidden="true">
                <slot name="icon" />
            </div>
            <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                    <h4 class="font-black text-ink">{{ title }}</h4>
                    <span v-if="status" class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-black"
                        :class="{
                            'bg-brand-muted text-brand-ink': status === 'enabled',
                            'bg-surface-muted text-ink-muted': status === 'not_set' || status === 'disabled',
                            'bg-warning-soft text-warning-ink': status === 'pending',
                        }">
                        <svg v-if="status === 'enabled'" class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0z" clip-rule="evenodd" /></svg>
                        {{ $t(`auth.status_${status}`) }}
                    </span>
                </div>
                <p v-if="description" class="mt-0.5 text-sm text-ink-muted">{{ description }}</p>
                <slot />
            </div>
        </div>
        <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2 sm:justify-end">
            <slot name="actions" />
        </div>
    </div>
</template>
