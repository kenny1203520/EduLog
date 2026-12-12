import { describe, expect, it } from 'vitest'
import { pickOccurrenceForDate } from './pickOccurrenceForDate'

const fmt = (d: Date) => d.toISOString().slice(0, 10)
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const morning = { id: 'morning', classSessionId: 's-am', occurrenceDate: day('2026-12-12') }
const afternoon = { id: 'afternoon', classSessionId: 's-pm', occurrenceDate: day('2026-12-12') }
const other = { id: 'other', classSessionId: 's-am', occurrenceDate: day('2026-12-19') }

describe('pickOccurrenceForDate', () => {
    it('prefers the same-day occurrence that already has a report', () => {
        const picked = pickOccurrenceForDate([morning, afternoon, other], '2026-12-12', {
            reportOccurrenceIds: new Set(['afternoon']), currentSessionId: 's-am', formatDate: fmt,
        })
        expect(picked?.id).toBe('afternoon')
    })

    it('falls back to the current session, then the earliest', () => {
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: new Set(), currentSessionId: 's-pm', formatDate: fmt,
        })?.id).toBe('afternoon')
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: new Set(), formatDate: fmt,
        })?.id).toBe('morning')
    })

    it('returns undefined when the date has no occurrence', () => {
        expect(pickOccurrenceForDate([morning], '2026-12-13', { reportOccurrenceIds: new Set(), formatDate: fmt })).toBeUndefined()
    })
})
