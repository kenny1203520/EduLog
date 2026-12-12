import { usePreferencesStore } from '@/stores/usePreferencesStore'

type Instant = Date | string | number | null | undefined

/** A date and a time, e.g. 2026年12月12日 下午3:04 / Dec 12, 2026, 3:04 PM. */
export const DATE_TIME: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }
/** A date alone, e.g. 2026年12月12日 / Dec 12, 2026. */
export const DATE: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }

const cache = new Map<string, Intl.DateTimeFormat>()
function formatter(locale: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
    const key = `${locale}|${timeZone}|${JSON.stringify(options)}`
    let cached = cache.get(key)
    if (!cached) {
        try {
            cached = new Intl.DateTimeFormat(locale, { ...options, timeZone })
        } catch {
            // An unknown zone (an old stored preference) falls back to the browser's.
            cached = new Intl.DateTimeFormat(locale, options)
        }
        cache.set(key, cached)
    }
    return cached
}

/**
 * Formats a moment in time (a server timestamp) in the user's language and
 * chosen time zone, not the browser's. Reads both from the preferences store,
 * so text built from it in a template or computed updates when either changes.
 *
 * Calendar days stored as YYYY-MM-DD are not instants: format them with
 * DateUtils.displayDate, which never shifts them across a time zone.
 */
export function useDateFormat() {
    const preferences = usePreferencesStore()
    function formatInstant(value: Instant, options: Intl.DateTimeFormatOptions = DATE_TIME, empty = '-'): string {
        if (value === null || value === undefined || value === '') return empty
        const date = value instanceof Date ? value : new Date(value)
        if (Number.isNaN(date.getTime())) return empty
        return formatter(preferences.locale, preferences.timeZone, options).format(date)
    }
    return { formatInstant }
}
