#!/usr/bin/env node
/**
 * Renders the social share image (app/public/og-image.png, 1200x630) from the
 * live landing page, so the image always matches the current hero.
 *
 *   npm ci                                   # root devDependencies (Playwright)
 *   npm --prefix app run dev -- --port 5174  # in another terminal
 *   node scripts/render-og-image.mjs [url]   # default http://localhost:5174/
 */
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const url = process.argv[2] ?? 'http://localhost:5174/'
const out = fileURLToPath(new URL('../app/public/og-image.png', import.meta.url))

const browser = await chromium.launch()
try {
    const page = await browser.newPage({
        viewport: { width: 1200, height: 630 },
        deviceScaleFactor: 1,
        colorScheme: 'light',
        locale: 'zh-TW',
        reducedMotion: 'reduce',
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    // Decline optional storage so the consent banner is not in the picture.
    const necessaryOnly = page.getByRole('button', { name: '僅必要' })
    if (await necessaryOnly.isVisible()) await necessaryOnly.click()
    await page.evaluate(async () => {
        await document.fonts.ready
        window.scrollTo(0, 0)
        await new Promise(requestAnimationFrame)
    })
    await page.screenshot({ path: out })
    console.log(`wrote ${out}`)
} finally {
    await browser.close()
}
