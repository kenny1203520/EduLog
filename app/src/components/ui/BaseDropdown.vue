<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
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
            text: 'text-indigo-600',
            ring: 'focus:ring-indigo-500/10',
            bg: 'bg-indigo-50',
            border: 'border-indigo-50',
            hoverText: 'hover:text-indigo-600'
        },
        emerald: {
            text: 'text-emerald-600',
            ring: 'focus:ring-emerald-500/10',
            bg: 'bg-emerald-50',
            border: 'border-emerald-50',
            hoverText: 'hover:text-emerald-600'
        },
        amber: {
            text: 'text-amber-600',
            ring: 'focus:ring-amber-500/10',
            bg: 'bg-amber-50',
            border: 'border-amber-50',
            hoverText: 'hover:text-amber-600'
        },
        gray: {
            text: 'text-gray-900',
            ring: 'focus:ring-gray-500/10',
            bg: 'bg-gray-100',
            border: 'border-gray-100',
            hoverText: 'hover:text-gray-900'
        },
        red: {
            text: 'text-red-600',
            ring: 'focus:ring-red-500/10',
            bg: 'bg-red-50',
            border: 'border-red-50',
            hoverText: 'hover:text-red-600'
        }
    }
    return themes[props.theme]
})

function toggle() {
    if (!isOpen.value) {
        updatePosition()
        window.addEventListener('scroll', updatePosition, true)
        window.addEventListener('resize', updatePosition)
        document.addEventListener('pointerdown', onPointerDownOutside, true)
    } else {
        cleanup()
    }
    isOpen.value = !isOpen.value
}

function close() {
    cleanup()
    isOpen.value = false
}

function cleanup() {
    window.removeEventListener('scroll', updatePosition, true)
    window.removeEventListener('resize', updatePosition)
    document.removeEventListener('pointerdown', onPointerDownOutside, true)
}

/** Closes on a press outside the trigger and the menu. */
function onPointerDownOutside(event: PointerEvent) {
    const target = event.target
    if (!(target instanceof Node)) return
    if (containerRef.value?.contains(target) || menuRef.value?.contains(target)) return
    close()
}

/** Escape closes the open menu only, not a dialog around it. */
function onEscape(event: KeyboardEvent) {
    if (!isOpen.value) return
    event.preventDefault()
    event.stopPropagation()
    close()
}

function select(value: any) {
    emit('update:modelValue', value)
    emit('change', value)
    close()
}

onUnmounted(() => {
    cleanup()
})
</script>

<template>
    <div class="relative" :class="widthClass" ref="containerRef" @keydown.esc="onEscape">
        <button :id="id" :aria-label="ariaLabel ? `${ariaLabel}: ${triggerText || $t('common.select_placeholder')}` : undefined" @click="toggle" type="button" :disabled="disabled"
            class="w-full flex items-center justify-between gap-2 font-bold border border-gray-100 rounded-xl px-3 py-2.5 bg-white hover:bg-gray-50 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50"
            :class="[themeClasses.ring, isOpen ? 'ring-4' : '', fontSizeClass]">
            <span class="truncate" :class="modelValue !== '' && modelValue !== null && !disabled ? themeClasses.text : 'text-gray-500'">
                {{ triggerText || $t('common.select_placeholder') }}
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" 
                class="h-3.5 w-3.5 transition-transform duration-300 text-gray-400" 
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
                    class="top-layer-menu p-1.5 bg-white text-gray-900 border rounded-2xl shadow-2xl overflow-y-auto no-scrollbar"
                    :style="menuStyle"
                    :class="[
                        themeClasses.border,
                        maxHeightClass,
                    ]">
                    <div v-for="opt in options" :key="String(opt.value)" 
                        @click="select(opt.value)"
                        class="px-3 py-2.5 rounded-xl font-bold cursor-pointer transition-colors flex items-center justify-between group"
                        :class="[
                            modelValue === opt.value ? [themeClasses.bg, themeClasses.text] : ['text-gray-600', 'hover:bg-gray-50', themeClasses.hoverText],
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
