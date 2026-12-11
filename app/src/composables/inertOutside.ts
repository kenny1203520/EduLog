/**
 * Makes everything on the page outside `root` inert, the way a native modal
 * dialog does, for a modal surface that cannot be a <dialog> (the sidebar is a
 * drawer on phones and an in-flow column on desktops).
 *
 * Elements marked `data-over-modal` stay usable: the toast region and the
 * tutorial card guide the user through the open surface. Elements that were
 * already inert are left alone. Returns a function that restores the page.
 */
export function inertOutside(root: HTMLElement): () => void {
    const changed: HTMLElement[] = []
    for (let node: HTMLElement | null = root; node && node !== document.body; node = node.parentElement) {
        for (const sibling of Array.from(node.parentElement?.children ?? [])) {
            if (sibling === node || !(sibling instanceof HTMLElement) || sibling.hasAttribute('inert')) continue
            if (sibling.hasAttribute('data-over-modal') || sibling.matches('script, style, template')) continue
            sibling.setAttribute('inert', '')
            changed.push(sibling)
        }
    }
    return () => {
        for (const element of changed) element.removeAttribute('inert')
    }
}
