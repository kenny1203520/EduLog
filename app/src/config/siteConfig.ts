/**
 * Site-operator settings that differ per self-hosted deployment.
 * The nginx entrypoint writes them to /runtime-config.js as
 * window.__EDULOG_CONFIG__; this module is the only place that reads it.
 */
export interface SiteConfig {
    siteUrl?: string
    operatorName?: string
    contactEmail?: string
    privacyPolicyUrl?: string
    termsUrl?: string
    /** ISO date (YYYY-MM-DD) the legal pages took effect; also the consent version. */
    legalEffectiveDate?: string
}

/** Used as the consent version when the operator has not set an effective date. */
export const DEFAULT_LEGAL_EFFECTIVE_DATE = '2026-12-10'

// Dots split the domain so no two quantifiers can match the same characters.
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function text(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function httpUrl(value: unknown): string | undefined {
    const raw = text(value)
    if (!raw) return undefined
    try {
        const url = new URL(raw)
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.href.replace(/\/$/, '') : undefined
    } catch {
        return undefined
    }
}

export function parseSiteConfig(raw: unknown): SiteConfig {
    const source = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
    const email = text(source.contactEmail)
    const date = text(source.legalEffectiveDate)
    return {
        siteUrl: httpUrl(source.siteUrl),
        operatorName: text(source.operatorName),
        contactEmail: email && EMAIL.test(email) ? email : undefined,
        privacyPolicyUrl: httpUrl(source.privacyPolicyUrl),
        termsUrl: httpUrl(source.termsUrl),
        legalEffectiveDate: date && ISO_DATE.test(date) ? date : undefined,
    }
}

declare global {
    interface Window { __EDULOG_CONFIG__?: unknown }
}

export const siteConfig: Readonly<SiteConfig> = Object.freeze(
    parseSiteConfig(typeof window === 'undefined' ? undefined : window.__EDULOG_CONFIG__),
)

export const legalVersion = (config: SiteConfig = siteConfig) =>
    config.legalEffectiveDate ?? DEFAULT_LEGAL_EFFECTIVE_DATE
