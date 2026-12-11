<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'

/**
 * Native modal <dialog>: the browser provides the top layer, focus trap,
 * inert background and Escape handling. `dismissible: false` blocks Escape
 * and backdrop clicks for steps the user must finish or explicitly cancel.
 */
const props = withDefaults(defineProps<{ open: boolean; title: string; description?: string; dismissible?: boolean; size?: 'md' | 'lg' | 'xl' | 'full' }>(), {
    description: undefined, dismissible: true, size: 'md',
})
const emit = defineEmits<{ close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()
const descriptionId = useId()

/** Opens the modal, then moves focus to the field marked `data-autofocus` (if any) instead of the close button. */
async function sync(open: boolean) {
    const element = dialog.value
    if (!element) return
    if (open && !element.open) {
        element.showModal()
        await nextTick()
        element.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    } else if (!open && element.open) element.close()
}
watch(() => props.open, sync, { flush: 'post' })
onMounted(() => sync(props.open))
onBeforeUnmount(() => { if (dialog.value?.open) dialog.value.close() })

function requestClose() {
    if (props.dismissible) emit('close')
}
function onCancel(event: Event) {
    event.preventDefault()
    requestClose()
}
function onBackdrop(event: MouseEvent) {
    if (event.target === dialog.value) requestClose()
}
</script>

<template>
    <dialog ref="dialog" :aria-labelledby="titleId" :aria-describedby="description ? descriptionId : undefined"
        class="app-dialog m-auto w-[calc(100%-2rem)] overflow-visible rounded-3xl bg-transparent p-0 text-gray-900 backdrop:bg-gray-950/50 backdrop:backdrop-blur-sm"
        :class="{ full: 'max-w-7xl', xl: 'max-w-5xl', lg: 'max-w-2xl', md: 'max-w-lg' }[size]" @cancel="onCancel" @click="onBackdrop">
        <!-- Header and footer stay put; only the body scrolls, so long forms keep their actions in view. -->
        <div v-if="open" class="flex max-h-[calc(100dvh-2rem)] flex-col rounded-3xl bg-white shadow-2xl" :class="{ 'h-[calc(100dvh-2rem)]': size === 'full' }">
            <header class="flex shrink-0 items-start justify-between gap-4 px-6 pb-5 pt-6 sm:px-8 sm:pt-8">
                <div class="flex min-w-0 items-center gap-4">
                    <slot name="icon" />
                    <div class="min-w-0">
                        <h2 :id="titleId" class="text-xl font-black leading-tight">{{ title }}</h2>
                        <p v-if="description" :id="descriptionId" class="mt-1 text-sm text-gray-600">{{ description }}</p>
                    </div>
                </div>
                <button v-if="dismissible" type="button" :aria-label="$t('common.close')"
                    class="-mr-2 -mt-1 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-gray-500 transition-colors duration-200 hover:bg-gray-100 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    @click="requestClose">
                    <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
            </header>
            <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 sm:px-8" :class="$slots.footer ? 'pb-1' : 'pb-6 sm:pb-8'">
                <slot />
            </div>
            <footer v-if="$slots.footer" class="flex shrink-0 flex-wrap justify-end gap-2 px-6 pb-6 pt-5 sm:px-8 sm:pb-8">
                <slot name="footer" />
            </footer>
        </div>
    </dialog>
</template>

<style scoped>
/* Keep scroll gestures over the dialog or its backdrop from scrolling the page behind. */
.app-dialog:modal {
    overscroll-behavior: contain;
}
.app-dialog::backdrop {
    overflow: hidden;
    overscroll-behavior: contain;
}
.app-dialog[open] {
    animation: app-dialog-in 180ms ease-out;
}
@keyframes app-dialog-in {
    from { opacity: 0; transform: translateY(8px) scale(0.98); }
}
@media (prefers-reduced-motion: reduce) {
    .app-dialog[open] { animation: none; }
}
</style>
