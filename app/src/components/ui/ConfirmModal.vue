<script setup lang="ts">
import AppDialog from '@/components/ui/AppDialog.vue'

/**
 * Confirmation step built on the native modal <dialog> (AppDialog): the
 * browser keeps focus inside, makes the page inert, handles Escape and returns
 * focus to the opener. A confirm opened from another dialog stacks above it in
 * the top layer. Initial focus goes to the safe choice of a dangerous action
 * and to the confirm button otherwise. While `isLoading`, it cannot be dismissed.
 */
defineProps<{
    isOpen: boolean
    title: string
    message: string
    confirmText?: string
    cancelText?: string
    isDangerous?: boolean
    isLoading?: boolean
}>()

defineEmits<{
    (e: 'confirm'): void
    (e: 'close'): void
}>()
</script>

<template>
    <AppDialog :open="isOpen" :title="title" :description="message" :dismissible="!isLoading" @close="$emit('close')">
        <template #footer>
            <button type="button" :data-autofocus="isDangerous ? '' : undefined" :disabled="isLoading"
                class="min-h-11 flex-1 cursor-pointer rounded-xl bg-gray-100 px-6 py-3 font-bold text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                @click="$emit('close')">
                {{ cancelText || $t('common.cancel') }}
            </button>
            <button type="button" :data-autofocus="isDangerous ? undefined : ''" :disabled="isLoading"
                :aria-busy="isLoading || undefined"
                class="min-h-11 flex-1 cursor-pointer rounded-xl px-6 py-3 font-bold text-white shadow-lg transition-transform active:scale-95 inline-flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                :class="isDangerous ? 'bg-red-600 hover:bg-red-700 focus-visible:ring-red-600' : 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700'"
                @click="$emit('confirm')">
                <svg v-if="isLoading" class="h-5 w-5 animate-spin text-white" xmlns="http://www.w3.org/2000/svg"
                    fill="none" viewBox="0 0 24 24" aria-hidden="true">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                {{ confirmText || $t('common.confirm') }}
            </button>
        </template>
    </AppDialog>
</template>
