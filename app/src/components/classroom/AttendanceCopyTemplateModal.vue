<script setup lang="ts">
import { ref } from 'vue'
import BaseDropdown from '@/components/ui/BaseDropdown.vue'
import CopyTemplateEditorModal from '@/components/copy-template/CopyTemplateEditorModal.vue'
import type { RichTextDocumentV1 } from '@/components/text-editor/types'

export interface AttendanceTemplateVariable {
    key: string
    token: string
    label: string
    description: string
    previewValue: string
    modeOptions: Array<{ label: string; value: string }>
}

defineProps<{
    templateText: string
    templateDocument: RichTextDocumentV1
    previewText: string
    variables: AttendanceTemplateVariable[]
    loadOptions: Array<{ label: string; value: string }>
    isLoading: boolean
    isSaving: boolean
}>()

const emit = defineEmits<{
    'update:templateText': [value: string]
    'update:templateDocument': [value: RichTextDocumentV1]
    'load-selected': []
    save: []
}>()

const open = defineModel<boolean>({ required: true })
const scope = defineModel<'class_session' | 'user_default'>('scope', { required: true })
const loadKey = defineModel<string>('loadKey', { required: true })
const modes = defineModel<Record<string, string>>('modes', { required: true })

const editorModal = ref<InstanceType<typeof CopyTemplateEditorModal> | null>(null)
</script>

<template>
    <CopyTemplateEditorModal ref="editorModal" v-model="open" :title="$t('classroom.copy_template_title')"
        :hint="$t('classroom.copy_template_hint')" :variable-title="$t('classroom.copy_template_variables')"
        :content-title="$t('classroom.copy_template_content')"
        :preview-title="$t('classroom.copy_template_preview_title')"
        :preview-hint="$t('classroom.copy_template_preview_hint')"
        :preview-empty="$t('classroom.copy_template_preview_empty')" :template-text="templateText"
        :template-document="templateDocument"
        :preview-text="previewText" :variable-count="variables.length"
        :is-loading="isLoading" :loading-text="$t('classroom.copy_template_loading')"
        :loading-hint="$t('classroom.copy_template_loading_hint')" :save-loading="isSaving"
        :cancel-text="$t('common.cancel')" :save-text="$t('common.save')" :saving-text="$t('common.saving')"
        @update:template-text="emit('update:templateText', $event)"
        @update:template-document="emit('update:templateDocument', $event)" @save="emit('save')">
        <template #controls>
            <div class="space-y-3 rounded-2xl border border-warning-ink/30 bg-warning-soft/60 px-4 py-3">
                <div class="space-y-2">
                    <p class="text-sm font-bold text-warning-ink">{{ $t('classroom.copy_template_scope') }}</p>
                    <label class="flex items-center gap-2 text-sm text-warning-ink/90">
                        <input v-model="scope" type="radio" value="class_session"
                            class="border-line-strong text-brand-ink focus:ring-brand-500" />
                        {{ $t('classroom.copy_template_scope_session') }}
                    </label>
                    <label class="flex items-center gap-2 text-sm text-warning-ink/90">
                        <input v-model="scope" type="radio" value="user_default"
                            class="border-line-strong text-brand-ink focus:ring-brand-500" />
                        {{ $t('classroom.copy_template_scope_user') }}
                    </label>
                </div>

                <div class="grid grid-cols-1 gap-2 md:grid-cols-[1fr_auto] md:items-end">
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wide text-warning-ink mb-1" for="edulog-sessiondetailsview-623-50547">
                            {{ $t('classroom.copy_template_load_from') }}
                        </label>
                        <BaseDropdown v-model="loadKey"
                            :options="loadOptions"
                            :placeholder="$t('classroom.copy_template_load_from')" theme="amber"  id="edulog-sessiondetailsview-623-50547"/>
                    </div>
                    <button @click="emit('load-selected')"
                        class="rounded-xl bg-warning-fill px-4 py-2 text-sm font-bold text-white transition hover:bg-warning-fill-hover"
                        :disabled="!loadKey">
                        {{ $t('classroom.copy_template_load_action') }}
                    </button>
                </div>
            </div>
        </template>

        <template #variables>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div v-for="variable in variables" :key="variable.key"
                    class="space-y-3 rounded-2xl border border-line bg-surface-raised p-4 shadow-sm">
                    <div class="flex items-start justify-between gap-3">
                        <div>
                            <p class="text-sm font-bold text-ink leading-tight">{{ variable.label }}</p>
                            <p class="mt-1 text-xs leading-5 text-ink-muted">{{ variable.description }}</p>
                        </div>
                        <button @click="editorModal?.insertVariableAtFocus(variable.token)"
                            class="shrink-0 whitespace-nowrap rounded-lg bg-info-soft px-2 py-1 text-xs font-semibold text-info-ink transition-colors hover:bg-info-soft"
                            :title="variable.token">
                            {{ variable.token }}
                        </button>
                    </div>

                    <div v-if="variable.modeOptions?.length" class="space-y-1">
                        <label class="block text-[11px] font-semibold uppercase tracking-wide text-ink-muted" for="edulog-sessiondetailsview-656-52738">
                            {{ $t('classroom.copy_template_variable_mode_label') }}
                        </label>
                        <BaseDropdown :model-value="modes[variable.key]"
                            @update:model-value="modes = { ...modes, [variable.key]: $event }"
                            :options="variable.modeOptions" theme="gray"  id="edulog-sessiondetailsview-656-52738"/>
                    </div>

                    <div>
                        <p class="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                            {{ $t('classroom.copy_template_preview_title') }}
                        </p>
                        <p
                            class="min-h-[3.25rem] whitespace-pre-wrap break-words rounded-xl border border-line bg-surface px-3 py-2 text-sm leading-6 text-ink-muted">
                            {{ variable.previewValue || '—' }}
                        </p>
                    </div>
                </div>
            </div>
        </template>
    </CopyTemplateEditorModal>
</template>
