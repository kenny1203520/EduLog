// A lesson date alone can match several occurrences of one enrollment (a bookable slot plus the
// session that actually holds the report). Prefer the one that already has a report, then an
// effective transfer target, then the enrollment's current session, then the earliest.
export interface DatedOccurrence {
    id?: string
    classSessionId?: string
    occurrenceDate: Date
}

export interface PickOccurrenceContext {
    reportOccurrenceIds: ReadonlySet<string>
    transferTargetIds?: ReadonlySet<string>
    currentSessionId?: string | null
    formatDate: (date: Date) => string
}

export function pickOccurrenceForDate<T extends DatedOccurrence>(
    occurrences: readonly T[],
    date: string,
    context: PickOccurrenceContext
): T | undefined {
    const rank = (occ: T) => {
        if (occ.id && context.reportOccurrenceIds.has(occ.id)) return 0
        if (occ.id && context.transferTargetIds?.has(occ.id)) return 1
        if (context.currentSessionId && occ.classSessionId === context.currentSessionId) return 2
        return 3
    }
    let best: T | undefined
    for (const occ of occurrences) {
        if (context.formatDate(occ.occurrenceDate) !== date) continue
        // Strict comparison keeps the earlier occurrence on ties (input is already time-sorted).
        if (!best || rank(occ) < rank(best)) best = occ
    }
    return best
}
