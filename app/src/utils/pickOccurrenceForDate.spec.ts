import { describe, expect, it } from 'vitest'
import { pickOccurrenceForDate } from './pickOccurrenceForDate'

const fmt = (d: Date) => d.toISOString().slice(0, 10)
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const morning = { id: 'morning', classSessionId: 's-am', occurrenceDate: day('2026-12-12'), effectiveStartTime: '10:00:00' }
const afternoon = { id: 'afternoon', classSessionId: 's-pm', occurrenceDate: day('2026-12-12'), effectiveStartTime: '13:30:00' }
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

    it('opens the lesson the source form names when both lessons of the day have reports', () => {
        const reports = new Set(['morning', 'afternoon'])
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: reports, currentSessionId: 's-am', requestedOccurrenceId: 'afternoon', formatDate: fmt,
        })?.id).toBe('afternoon')
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: reports, currentSessionId: 's-am', requestedSessionId: 's-pm', formatDate: fmt,
        })?.id).toBe('afternoon')
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: reports, currentSessionId: 's-am', requestedStartTime: '13:30', formatDate: fmt,
        })?.id).toBe('afternoon')
    })

    it('ignores a requested class or time that has no lesson that day', () => {
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            reportOccurrenceIds: new Set(['morning']), requestedSessionId: 's-other', requestedStartTime: '18:00', formatDate: fmt,
        })?.id).toBe('morning')
    })

    it('returns undefined when the date has no occurrence', () => {
        expect(pickOccurrenceForDate([morning], '2026-12-13', { reportOccurrenceIds: new Set(), formatDate: fmt })).toBeUndefined()
    })
})

describe('pickOccurrenceForDate with two lessons on one day', () => {
    it('ranks report, then transfer target, then current session', () => {
        const ctx = { formatDate: fmt, currentSessionId: 's-pm' }
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            ...ctx, reportOccurrenceIds: new Set(), transferTargetIds: new Set(['morning']),
        })?.id).toBe('morning')
        expect(pickOccurrenceForDate([morning, afternoon], '2026-12-12', {
            ...ctx, reportOccurrenceIds: new Set(['afternoon']), transferTargetIds: new Set(['morning']),
        })?.id).toBe('afternoon')
    })

    it('never returns an occurrence from another day even if it has the report', () => {
        expect(pickOccurrenceForDate([morning, other], '2026-12-12', {
            formatDate: fmt, reportOccurrenceIds: new Set(['other']),
        })?.id).toBe('morning')
    })
})
