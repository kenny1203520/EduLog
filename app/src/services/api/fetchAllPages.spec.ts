import { describe, expect, it, vi } from 'vitest'
import { fetchAllPages, type Page } from './fetchAllPages'

const options = { pageSize: 2, maxPages: 10, concurrency: 3 }
const listing = (count: number) => Array.from({ length: count }, (_, i) => i)
const pageOf = (count: number, offset: number, withTotal = true): Page<number> => ({
    rows: listing(count).slice(offset, offset + 2),
    total: withTotal ? count : undefined,
})
const tick = () => new Promise(resolve => setTimeout(resolve))

describe('fetchAllPages', () => {
    it('reads the rest at most three at a time and keeps page order', async () => {
        const offsets: number[] = []
        const waiting: Array<() => void> = []
        let active = 0
        let peak = 0
        const result = fetchAllPages<number>(async offset => {
            offsets.push(offset)
            if (offset === 0) return pageOf(11, 0)
            peak = Math.max(peak, ++active)
            await new Promise<void>(resolve => waiting.push(resolve))
            active--
            return pageOf(11, offset)
        }, options)
        await tick()
        expect(offsets).toEqual([0, 2, 4, 6])
        while (waiting.length) {
            waiting.pop()!() // newest first, so answers arrive out of order
            await tick()
        }
        expect(await result).toEqual(listing(11))
        expect(offsets).toEqual([0, 2, 4, 6, 8, 10])
        expect(peak).toBe(3)
    })

    it('stops at one request when the first page is enough', async () => {
        for (const count of [1, 2]) {
            const fetch = vi.fn(async (offset: number) => pageOf(count, offset))
            expect(await fetchAllPages(fetch, options)).toEqual(listing(count))
            expect(fetch).toHaveBeenCalledTimes(1)
        }
    })

    it('walks page by page without a total', async () => {
        const fetch = vi.fn(async (offset: number) => pageOf(5, offset, false))
        expect(await fetchAllPages(fetch, options)).toEqual(listing(5))
        expect(fetch.mock.calls.map(call => call[0])).toEqual([0, 2, 4])
    })

    it('never reads past maxPages', async () => {
        const fetch = vi.fn(async (offset: number) => pageOf(100, offset))
        expect(await fetchAllPages(fetch, { ...options, maxPages: 3 })).toEqual(listing(6))
        expect(fetch).toHaveBeenCalledTimes(3)
    })

    it('fails and requests no more pages after one fails', async () => {
        const fetch = vi.fn(async (offset: number) => {
            if (offset === 2) throw new Error('nope')
            if (offset) await tick()
            return pageOf(20, offset)
        })
        await expect(fetchAllPages(fetch, options)).rejects.toThrow('nope')
        await tick()
        await tick()
        expect(fetch).toHaveBeenCalledTimes(4)
    })
})
