export interface Page<T> {
    rows: T[]
    /** Total rows matching the query, when the API reports it. */
    total?: number
}

export interface PagingOptions {
    pageSize: number
    maxPages: number
    /** Pages requested at once, once the first page has given the total. */
    concurrency: number
}

/**
 * Reads every page of a listing and returns the rows in page order. It asks for
 * the same pages a one-by-one walk would, so it costs no extra requests. Without
 * a total it walks page by page until a short one.
 * @throws whatever `fetchPage` throws; no further pages are then requested.
 */
export async function fetchAllPages<T>(
    fetchPage: (offset: number) => Promise<Page<T>>,
    { pageSize, maxPages, concurrency }: PagingOptions,
): Promise<T[]> {
    const first = await fetchPage(0)
    const total = first.total
    if (first.rows.length < pageSize || (total !== undefined && first.rows.length >= total)) return first.rows

    if (total === undefined) {
        const rows = [...first.rows]
        for (let page = 1; page < maxPages; page++) {
            const next = await fetchPage(page * pageSize)
            rows.push(...next.rows)
            if (next.rows.length < pageSize) break
        }
        return rows
    }

    const pages: T[][] = [first.rows]
    const count = Math.min(Math.ceil(total / pageSize), maxPages)
    let nextPage = 1
    let failed = false
    const worker = async () => {
        while (!failed && nextPage < count) {
            const page = nextPage++
            try {
                pages[page] = (await fetchPage(page * pageSize)).rows
            } catch (error) {
                failed = true
                throw error
            }
        }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, count - 1) }, worker))
    return pages.flat()
}
