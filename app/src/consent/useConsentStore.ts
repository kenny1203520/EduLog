import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { legalVersion } from '@/config/siteConfig'
import { readConsentRecord, type ConsentRecord } from './consentRecord'
import { applyFunctionalConsent } from './preferenceStorage'
import { CONSENT_STORAGE_KEY } from './storageRegistry'

export type { ConsentRecord }

export interface ConsentChoice {
    functional: boolean
}

export const useConsentStore = defineStore('consent', () => {
    const version = legalVersion()
    const record = ref<ConsentRecord | null>(readConsentRecord(version))
    const settingsOpen = ref(false)

    const decided = computed(() => record.value !== null)
    /** Functional storage is off until the visitor opts in. */
    const functional = computed(() => record.value?.functional === true)

    function save(choice: ConsentChoice) {
        const next: ConsentRecord = { version, functional: choice.functional, decidedAt: new Date().toISOString() }
        record.value = next
        try {
            localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next))
        } catch {
            // Storage blocked: the choice still applies for this page load.
        }
        applyFunctionalConsent(choice.functional)
        settingsOpen.value = false
    }

    return {
        version,
        record,
        decided,
        functional,
        settingsOpen,
        save,
        acceptAll: () => save({ functional: true }),
        necessaryOnly: () => save({ functional: false }),
        openSettings: () => { settingsOpen.value = true },
        closeSettings: () => { settingsOpen.value = false },
    }
})
