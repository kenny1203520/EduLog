/**
 * Every cookie and browser-storage key EduLog writes, with its consent
 * category. The privacy policy table and the consent dialog both render from
 * this list, so adding a key here is how it gets disclosed.
 *
 * Purpose and lifetime text lives under consent.storage.<id>.purpose|lifetime.
 */
export type ConsentCategory = 'necessary' | 'functional'
export type StorageKind = 'cookie' | 'localStorage' | 'sessionStorage' | 'indexedDB'

export interface StorageEntry {
    /** Stable id used for i18n keys. */
    id: string
    /** Names as written to the browser. */
    names: readonly string[]
    kind: StorageKind
    category: ConsentCategory
}

export const CONSENT_CATEGORIES: readonly ConsentCategory[] = ['necessary', 'functional']

export const CONSENT_STORAGE_KEY = 'edulog.consent'

export const storageRegistry: readonly StorageEntry[] = [
    { id: 'session', names: ['edulog_access', 'edulog_refresh'], kind: 'cookie', category: 'necessary' },
    { id: 'csrf', names: ['edulog_csrf'], kind: 'cookie', category: 'necessary' },
    {
        id: 'sign_in_flow',
        names: ['edulog_oauth', 'edulog_oauth_return', 'edulog_setup_link', 'edulog_identity_flow', 'edulog_passwordless', 'edulog_passwordless_return'],
        kind: 'cookie',
        category: 'necessary',
    },
    { id: 'idle_sign_out', names: ['edulog:last-user-activity'], kind: 'localStorage', category: 'necessary' },
    { id: 'consent_record', names: [CONSENT_STORAGE_KEY], kind: 'localStorage', category: 'necessary' },
    { id: 'ai_oauth', names: ['edulog.aiOAuthPending'], kind: 'sessionStorage', category: 'necessary' },
    { id: 'report_drafts', names: ['edulog-report-drafts'], kind: 'indexedDB', category: 'necessary' },
    { id: 'display_preferences', names: ['locale', 'theme', 'globalFontScale', 'editorFontScale', 'editorSettings'], kind: 'localStorage', category: 'functional' },
    { id: 'time_zone', names: ['timeZone'], kind: 'localStorage', category: 'functional' },
    { id: 'panel_ui', names: ['edulog.panelUi'], kind: 'localStorage', category: 'functional' },
    { id: 'mfa_method', names: ['edulog.mfaMethod'], kind: 'localStorage', category: 'functional' },
]

/** localStorage keys that may only be written after functional consent. */
export const functionalStorageKeys: ReadonlySet<string> = new Set(
    storageRegistry
        .filter(entry => entry.category === 'functional' && entry.kind === 'localStorage')
        .flatMap(entry => entry.names),
)
