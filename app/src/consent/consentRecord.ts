import { legalVersion } from '@/config/siteConfig'
import { CONSENT_STORAGE_KEY } from './storageRegistry'

export interface ConsentRecord {
    version: string
    functional: boolean
    decidedAt: string
}

/** The stored choice for this policy version, or null when there is none (an older version counts as none). */
export function readConsentRecord(version: string = legalVersion()): ConsentRecord | null {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(CONSENT_STORAGE_KEY) ?? 'null')
        if (!parsed || typeof parsed !== 'object') return null
        const record = parsed as Partial<ConsentRecord>
        if (record.version !== version || typeof record.functional !== 'boolean' || typeof record.decidedAt !== 'string') return null
        return record as ConsentRecord
    } catch {
        return null
    }
}
