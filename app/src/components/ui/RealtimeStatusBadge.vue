<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

/**
 * Fixed-size realtime connection indicator. It is always rendered, so status
 * changes only recolor it and never shift the surrounding layout; details and
 * the retry action live in a popover that floats above the page.
 */
export type RealtimeBadgeTone = 'live' | 'connecting' | 'warning' | 'paused'

const props = withDefaults(defineProps<{
    tone: RealtimeBadgeTone
    /** Short label shown in the badge, e.g. 即時協作. */
    label: string
    /** Full status sentence shown in the popover. */
    message: string
    /** Optional technical detail line. */
    detail?: string | null
    /** Extra line such as the last update time. */
    note?: string | null
    canRetry?: boolean
    retryLabel?: string
    busy?: boolean
    /** Accessible name of the badge button and its popover. */
    statusLabel: string
    /** Popover edge aligned with the badge: 'end' grows leftward, 'start' grows rightward. */
    align?: 'start' | 'end'
}>(), {
    detail: null,
    note: null,
    canRetry: false,
    retryLabel: '',
    busy: false,
    align: 'end'
})

const emit = defineEmits<{ retry: [] }>()

const open = ref(false)
const root = ref<HTMLElement | null>(null)
const popover = ref<HTMLElement | null>(null)
/** Horizontal offset from the badge that keeps the whole popover on screen. */
const popoverLeft = ref<number | null>(null)
const VIEWPORT_GUTTER = 8

// A narrow host (the extension side panel) can put the badge near either edge;
// prefer the requested alignment, then shift just enough to stay in view.
function placePopover() {
    if (!root.value || !popover.value || typeof window === 'undefined') return
    const badge = root.value.getBoundingClientRect(), width = popover.value.offsetWidth
    const preferred = props.align === 'start' ? badge.left : badge.right - width
    const max = window.innerWidth - VIEWPORT_GUTTER - width
    const left = Math.max(VIEWPORT_GUTTER, Math.min(preferred, max))
    popoverLeft.value = left - badge.left
}
const popoverId = `realtime-status-${useId()}`

const dotClass = computed(() => ({
    live: 'bg-brand-500',
    connecting: 'bg-info-ink motion-safe:animate-pulse',
    warning: 'bg-warning-ink motion-safe:animate-pulse',
    paused: 'bg-line-strong'
}[props.tone]))

const badgeClass = computed(() => ({
    live: 'border-brand-200 bg-brand-soft text-brand-ink',
    connecting: 'border-info-ink/30 bg-info-soft text-info-ink',
    warning: 'border-warning-ink/30 bg-warning-soft text-warning-ink',
    paused: 'border-line bg-surface text-ink-muted'
}[props.tone]))

function onDocumentPointer(event: PointerEvent) {
    if (root.value && !root.value.contains(event.target as Node)) open.value = false
}

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') open.value = false
}

watch(open, value => {
    if (typeof document === 'undefined') return
    if (value) {
        popoverLeft.value = null
        void nextTick(placePopover)
        window.addEventListener('resize', placePopover)
        document.addEventListener('pointerdown', onDocumentPointer)
        document.addEventListener('keydown', onKeydown)
    } else {
        window.removeEventListener('resize', placePopover)
        document.removeEventListener('pointerdown', onDocumentPointer)
        document.removeEventListener('keydown', onKeydown)
    }
})

onBeforeUnmount(() => { open.value = false })
</script>

<template>
    <div ref="root" class="relative inline-flex">
        <button type="button"
            class="inline-flex h-9 min-w-[8.5rem] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            :class="badgeClass"
            :aria-label="statusLabel"
            :aria-expanded="open"
            :aria-controls="popoverId"
            @click="open = !open">
            <span class="h-2 w-2 shrink-0 rounded-full transition-colors duration-300" :class="dotClass" aria-hidden="true" />
            <span class="truncate" role="status" aria-live="polite">{{ label }}</span>
            <svg class="h-3.5 w-3.5 shrink-0 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="m6 9 6 6 6-6" />
            </svg>
        </button>
        <div v-if="open" ref="popover" :id="popoverId" role="dialog" :aria-label="statusLabel"
            :class="popoverLeft === null ? (align === 'start' ? 'left-0' : 'right-0') : ''"
            :style="popoverLeft === null ? undefined : { left: `${popoverLeft}px` }"
            class="absolute top-full z-40 mt-2 w-72 max-w-[calc(100vw-1rem)] rounded-2xl border border-line bg-surface-raised p-4 text-left text-sm shadow-xl">
            <p class="font-bold text-ink">{{ message }}</p>
            <p v-if="note" class="mt-1 text-xs text-ink-muted">{{ note }}</p>
            <p v-if="detail" class="mt-2 break-words text-xs text-ink-muted">{{ detail }}</p>
            <button v-if="canRetry" type="button" :disabled="busy"
                class="mt-3 min-h-[44px] w-full cursor-pointer rounded-xl border border-line bg-surface-raised px-3 text-sm font-bold text-ink transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60"
                @click="emit('retry')">
                {{ retryLabel }}
            </button>
        </div>
    </div>
</template>
