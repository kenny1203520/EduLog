<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ConfirmModal from '@/components/ui/ConfirmModal.vue'
import { pendingConfirm } from '@/composables/useConfirm'

/** Renders the confirmation requested through confirmAction(); mounted once in App.vue. */
const { t } = useI18n()
</script>

<template>
    <ConfirmModal :is-open="!!pendingConfirm" :title="pendingConfirm?.title ?? t('common.confirm')"
        :message="pendingConfirm?.message ?? ''" :confirm-text="pendingConfirm?.confirmText"
        :is-dangerous="pendingConfirm?.isDangerous" @confirm="pendingConfirm?.resolve(true)" @close="pendingConfirm?.resolve(false)" />
</template>
