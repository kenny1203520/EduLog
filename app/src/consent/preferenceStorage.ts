import { readConsentRecord } from './consentRecord'
import { functionalStorageKeys } from './storageRegistry'

/**
 * The only way app code reads or writes functional (preference) keys.
 *
 * Every value set this page load is held in memory. It reaches localStorage only
 * after the visitor allowed functional storage. Before any decision, values a
 * previous visit already left in localStorage are still read, so nobody loses
 * their language or font size while the banner is up; nothing new is written.
 * Refusing removes every functional key from localStorage and keeps the current
 * values in memory, so the page does not change under the visitor.
 */
type Mode = 'undecided' | 'granted' | 'refused'

const memory = new Map<string, string>()
let mode: Mode | null = null

function currentMode(): Mode {
    if (mode === null) {
        const record = readConsentRecord()
        mode = record === null ? 'undecided' : record.functional ? 'granted' : 'refused'
        // Converge on the refused state even if keys were left behind (another tab, an older build).
        if (mode === 'refused') moveStoredValuesToMemory()
    }
    return mode
}

function moveStoredValuesToMemory() {
    for (const key of functionalStorageKeys) {
        try {
            const stored = localStorage.getItem(key)
            if (stored !== null && !memory.has(key)) memory.set(key, stored)
            localStorage.removeItem(key)
        } catch { /* Storage blocked: nothing was stored. */ }
    }
}

function writeThrough(key: string, value: string) {
    try { localStorage.setItem(key, value) } catch { /* Storage blocked or full: kept in memory for this page load. */ }
}

export const preferenceStorage = {
    getItem(key: string): string | null {
        const refused = currentMode() === 'refused'
        const held = memory.get(key)
        if (held !== undefined) return held
        if (refused) return null
        try { return localStorage.getItem(key) } catch { return null }
    },
    setItem(key: string, value: string) {
        memory.set(key, value)
        if (currentMode() === 'granted') writeThrough(key, value)
    },
}

/** Called by the consent store whenever the visitor saves a choice. */
export function applyFunctionalConsent(allowed: boolean) {
    if (allowed) {
        mode = 'granted'
        for (const [key, value] of memory) writeThrough(key, value)
    } else {
        mode = 'refused'
        moveStoredValuesToMemory()
    }
}

/** Test hook: forget held values and re-read the consent record on next use. */
export function resetPreferenceStorageForTests() {
    memory.clear()
    mode = null
}
