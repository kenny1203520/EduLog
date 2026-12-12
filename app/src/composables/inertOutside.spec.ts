import { afterEach, describe, expect, it } from 'vitest'
import { inertOutside } from './inertOutside'

describe('inertOutside', () => {
    afterEach(() => { document.body.innerHTML = '' })

    it('makes the rest of the page inert, keeps marked overlays usable and restores the page', () => {
        document.body.innerHTML = `
            <div id="app">
                <header id="header"></header>
                <div id="layout"><aside id="drawer"><a href="#">Link</a></aside><main id="main"></main></div>
                <div id="banner"></div>
            </div>
            <section id="toasts" data-over-modal></section>
            <div id="already" inert></div>`
        const byId = (id: string) => document.getElementById(id)!

        const restore = inertOutside(byId('drawer'))

        expect(byId('drawer').hasAttribute('inert')).toBe(false)
        expect(byId('layout').hasAttribute('inert')).toBe(false)
        expect(byId('app').hasAttribute('inert')).toBe(false)
        expect(byId('main').hasAttribute('inert')).toBe(true)
        expect(byId('header').hasAttribute('inert')).toBe(true)
        expect(byId('banner').hasAttribute('inert')).toBe(true)
        expect(byId('toasts').hasAttribute('inert')).toBe(false)

        restore()

        for (const id of ['main', 'header', 'banner']) expect(byId(id).hasAttribute('inert')).toBe(false)
        // An element that was inert before stays inert.
        expect(byId('already').hasAttribute('inert')).toBe(true)
    })
})
