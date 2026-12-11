import { onUnmounted, type Ref } from 'vue'

/**
 * Open/close behaviour shared by menus anchored to a trigger (dropdown, date picker).
 * While open, the menu follows the trigger on scroll and resize, closes on a press
 * outside both, and Escape closes only the menu, not a dialog around it.
 */
export function useAnchoredMenu(options: {
    isOpen: Ref<boolean>
    containerRef: Ref<HTMLElement | null>
    menuRef: Ref<HTMLElement | null>
    updatePosition: () => void
}) {
    const { isOpen, containerRef, menuRef, updatePosition } = options

    function onPointerDownOutside(event: PointerEvent) {
        const target = event.target
        if (!(target instanceof Node)) return
        if (containerRef.value?.contains(target) || menuRef.value?.contains(target)) return
        close()
    }

    function stopListening() {
        window.removeEventListener('scroll', updatePosition, true)
        window.removeEventListener('resize', updatePosition)
        document.removeEventListener('pointerdown', onPointerDownOutside, true)
    }

    function open() {
        updatePosition()
        window.addEventListener('scroll', updatePosition, true)
        window.addEventListener('resize', updatePosition)
        document.addEventListener('pointerdown', onPointerDownOutside, true)
        isOpen.value = true
    }

    function close() {
        stopListening()
        isOpen.value = false
    }

    function toggle() {
        if (isOpen.value) close()
        else open()
    }

    function onEscape(event: KeyboardEvent) {
        if (!isOpen.value) return
        event.preventDefault()
        event.stopPropagation()
        close()
    }

    onUnmounted(stopListening)

    return { open, close, toggle, onEscape }
}
