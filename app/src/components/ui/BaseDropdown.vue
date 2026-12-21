<script setup lang="ts">
import { ref, computed } from 'vue'
import { useAnchoredMenu } from '@/components/ui/useAnchoredMenu'
import { vTopLayer } from '@/components/ui/vTopLayer'

interface Option {
    label: string
    value: any
}

const props = withDefaults(defineProps<{
    modelValue: any
    options: Option[]
    id?: string
    ariaLabel?: string
    placeholder?: string
    theme?: 'indigo' | 'emerald' | 'amber' | 'gray' | 'red'
    align?: 'left' | 'right' | 'auto'
    widthClass?: string
    menuWidthClass?: string
    maxHeightClass?: string
    disabled?: boolean
    fontSizeClass?: string
}>(), {
    placeholder: '',
    theme: 'indigo',
    align: 'left',
    widthClass: 'w-full',
    menuWidthClass: 'w-full',
    maxHeightClass: 'max-h-60',
    disabled: false,
    fontSizeClass: 'text-xs'
})

const emit = defineEmits(['update:modelValue', 'change'])

const isOpen = ref(false)
const placement = ref<'bottom' | 'top'>('bottom')
const containerRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

function updatePosition() {
    if (containerRef.value) {
        const rect = containerRef.value.getBoundingClientRect()
        const spaceBelow = window.innerHeight - rect.bottom
        const isTop = spaceBelow < 260
        placement.value = isTop ? 'top' : 'bottom'

        menuStyle.value = {
            position: 'fixed',
            top: isTop ? 'auto' : `${rect.bottom + 8}px`,
            bottom: isTop ? `${window.innerHeight - rect.top + 8}px` : 'auto',
            left: `${rect.left}px`,
            minWidth: `${Math.max(rect.width, 160)}px`,
            zIndex: '9999'
        }
    }
}

const selectedOption = computed(() => {
    return props.options.find(opt => opt.value === props.modelValue)
})

/** What the closed trigger shows. An aria-label must contain it, or speech users cannot say what they see. */
const triggerText = computed(() => selectedOption.value ? selectedOption.value.label : (props.placeholder))

const themeClasses = computed(() => {
    const themes = {
        indigo: {
            text: 'text-info-ink',
            ring: 'focus:ring-brand-ink/10',
            bg: 'bg-info-soft',
            border: 'border-info-ink/30',
            hoverText: 'hover:text-info-ink'
        },
        emerald: {
            text: 'text-brand-ink',
            ring: 'focus:ring-brand-500/10',
            bg: 'bg-brand-soft',
            border: 'border-brand-50',
            hoverText: 'hover:text-brand-ink'
        },
        amber: {
            text: 'text-warning-ink',
            ring: 'focus:ring-warning-ink/10',
            bg: 'bg-warning-soft',
            border: 'border-warning-ink/30',
            hoverText: 'hover:text-warning-ink'
        },
        gray: {
            text: 'text-ink',
            ring: 'focus:ring-brand-ink/10',
            bg: 'bg-surface-muted',
            border: 'border-line',
            hoverText: 'hover:text-ink'
        },
        red: {
            text: 'text-danger-ink',
            ring: 'focus:ring-danger-ink/10',
            bg: 'bg-danger-soft',
            border: 'border-danger-ink/30',
            hoverText: 'hover:text-danger-ink'
        }
    }
    return themes[props.theme]
})

const { toggle, close, onEscape } = useAnchoredMenu({ isOpen, containerRef, menuRef, updatePosition })

function select(value: any) {
    emit('update:modelValue', value)
    emit('change', value)
    close()
}
</script>

<template>
    <div class="relative" :class="widthClass" ref="containerRef" @keydown.esc="onEscape">
        <button :id="id" :aria-label="ariaLabel ? `${ariaLabel}: ${triggerText || $t('common.select_placeholder')}` : undefined" @click="toggle" type="button" :disabled="disabled"
            class="w-full flex items-center justify-between gap-2 font-bold border border-line rounded-xl px-3 py-2.5 bg-surface-raised hover:bg-surface transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-surface"
            :class="[themeClasses.ring, isOpen ? 'ring-4' : '', fontSizeClass]">
            <span class="truncate" :class="modelValue !== '' && modelValue !== null && !disabled ? themeClasses.text : 'text-ink-muted'">
                {{ triggerText || $t('common.select_placeholder') }}
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" 
                class="h-3.5 w-3.5 transition-transform duration-300 text-ink-muted" 
                :class="[isOpen ? 'rotate-180' : '', modelValue !== '' && modelValue !== null ? themeClasses.text : '']" 
                fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7" />
            </svg>
        </button>

            <transition
                enter-active-class="transition duration-200 ease-out"
                :enter-from-class="placement === 'bottom' ? 'transform scale-95 -translate-y-2 opacity-0' : 'transform scale-95 translate-y-2 opacity-0'"
                enter-to-class="transform scale-100 translate-y-0 opacity-100"
                leave-active-class="transition duration-150 ease-in"
                leave-from-class="transform scale-100 translate-y-0 opacity-100"
                :leave-to-class="placement === 'bottom' ? 'transform scale-95 -translate-y-2 opacity-0' : 'transform scale-95 translate-y-2 opacity-0'"
            >
                <div v-if="isOpen" ref="menuRef" v-top-layer popover="manual"
                    class="top-layer-menu p-1.5 bg-surface-raised text-ink border rounded-2xl shadow-2xl overflow-y-auto no-scrollbar"
                    :style="menuStyle"
                    :class="[
                        themeClasses.border,
                        maxHeightClass,
                    ]">
                    <div v-for="opt in options" :key="String(opt.value)" 
                        @click="select(opt.value)"
                        class="px-3 py-2.5 rounded-xl font-bold cursor-pointer transition-colors flex items-center justify-between group"
                        :class="[
                            modelValue === opt.value ? [themeClasses.bg, themeClasses.text] : ['text-ink-muted', 'hover:bg-surface', themeClasses.hoverText],
                            fontSizeClass
                        ]">
                        <span class="truncate">{{ opt.label }}</span>
                        <svg v-if="modelValue === opt.value" class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                </div>
            </transition>
    </div>
</template>

<style scoped>
.no-scrollbar::-webkit-scrollbar {
    display: none;
}
.no-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
}
</style>
