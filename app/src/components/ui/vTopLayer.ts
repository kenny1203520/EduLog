import type { Directive } from 'vue'

/**
 * Shows a `popover="manual"` element in the top layer as soon as it mounts.
 *
 * Menus render where they are declared instead of teleporting to <body>: the
 * top layer already escapes clipping by scroll containers, and staying inside
 * the DOM of an open modal <dialog> keeps them clickable (the rest of the page
 * is inert while a modal is open). Position still comes from inline
 * `top`/`left`/`bottom`; the `.top-layer-menu` rule clears the popover's
 * default centring. Where the Popover API is missing the element is shown as a
 * plain fixed-position box.
 */
export const vTopLayer: Directive<HTMLElement> = {
    mounted(element) {
        if (typeof element.showPopover !== 'function' || !element.isConnected) return
        if (!element.matches(':popover-open')) element.showPopover()
    },
}
