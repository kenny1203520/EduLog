// A lesson date alone can match several occurrences: a student can have lessons in two classes on
// one day, and a bookable slot can sit beside the session that holds the report. The extension
// names the lesson it is filling when it can (the synced report, the mapped class, the class's
// start time); otherwise prefer the one that already has a report, then an effective transfer
// target, then the enrollment's current session, then the earliest.
export interface DatedOccurrence {
    id?: string
    classSessionId?: string
    occurrenceDate: Date
    effectiveStartTime?: string
}

export interface PickOccurrenceContext {
    reportOccurrenceIds: ReadonlySet<string>
    transferTargetIds?: ReadonlySet<string>
    currentSessionId?: string | null
    // From the extension: the occurrence of the source report's synced copy, the mapped class, and the class's start time (HH:MM).
    requestedOccurrenceId?: string | null
    requestedSessionId?: string | null
    requestedStartTime?: string | null
    formatDate: (date: Date) => string
}

export function pickOccurrenceForDate<T extends DatedOccurrence>(
    occurrences: readonly T[],
    date: string,
    context: PickOccurrenceContext
): T | undefined {
    const rank = (occ: T) => {
        if (context.requestedOccurrenceId && occ.id === context.requestedOccurrenceId) return 0
        if (context.requestedSessionId && occ.classSessionId === context.requestedSessionId) return 1
        if (context.requestedStartTime && occ.effectiveStartTime?.slice(0, 5) === context.requestedStartTime) return 2
        if (occ.id && context.reportOccurrenceIds.has(occ.id)) return 3
        if (occ.id && context.transferTargetIds?.has(occ.id)) return 4
        if (context.currentSessionId && occ.classSessionId === context.currentSessionId) return 5
        return 6
    }
    let best: T | undefined
    for (const occ of occurrences) {
        if (context.formatDate(occ.occurrenceDate) !== date) continue
        // Strict comparison keeps the earlier occurrence on ties (input is already time-sorted).
        if (!best || rank(occ) < rank(best)) best = occ
    }
    return best
}
