<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRouter } from 'vue-router'
import { useRoute } from 'vue-router'
import { getSafePostLoginTarget } from '@/router/authRedirect'
import { useI18n } from 'vue-i18n'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher.vue'
import PasswordInput from '@/components/ui/PasswordInput.vue'
import { authService } from '@/services/auth/AuthService'
import { providerLabel } from '@/utils/oauthProviders'
import { additionalAuth, type AuthCapabilities } from '@/services/auth/AdditionalAuthService'
import AdditionalLogin from '@/components/settings/AdditionalLogin.vue'
import LegalLink from '@/components/site/LegalLink.vue'

const { t } = useI18n()

const email = ref('')
const password = ref('')
const errorMsg = ref('')
/** OAuth providers GoTrue has enabled; each is a full-page link to the API. */
const providers = ref<string[]>([])
const providerError = ref(false)
const providersLoading = ref(false)
const capabilities = ref<AuthCapabilities>()
async function loadProviders() {
    providersLoading.value = true
    providerError.value = false
    try {
        capabilities.value = await additionalAuth.capabilities()
        providers.value = capabilities.value.providers
        providerError.value = capabilities.value.unavailable.length > 0
    }
    catch { providerError.value = true }
    finally { providersLoading.value = false }
}
const loading = ref(false)
const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
function onOnline() { isOnline.value = true }
function onOffline() { isOnline.value = false }

const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()
const needsMfa = computed(() => authStore.mfaRequired || route.query.mfa === '1')
const consentReturn = computed(() => {
    const target = getSafePostLoginTarget(route.query.redirect, router)
    return target.startsWith('/oauth/consent?') ? target : undefined
})
const displayProvider = (provider: string) => capabilities.value?.providerLabels?.[provider] || providerLabel(provider)

function oauthLoginUrl(provider: string) {
    const path = `/api/auth/oauth/${encodeURIComponent(provider)}`
    const target = getSafePostLoginTarget(route.query.redirect, router)
    return router.resolve(target).name === 'oauth-consent' ? `${path}?${new URLSearchParams({ return_to: target })}` : path
}

async function acceptLogin(redirect: string) {
    if (redirect === '/login?mfa=1') {
        authStore.mfaRequired = true
        return
    }
    await authStore.initialize()
    const target = redirect === '/account-pending' ? redirect : getSafePostLoginTarget(route.query.redirect, router)
    await router.replace(target)
}

async function cancelMfa() {
    await authService.logout()
    authStore.clearSession()
    await router.replace({ path: '/login', query: { redirect: route.query.redirect } })
}

onMounted(() => {
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    // A failed OAuth sign-in or an expired email link comes back here.
    if (route.query.error === 'oauth') errorMsg.value = t('auth.error_oauth')
    else if (route.query.error === 'link') errorMsg.value = t('auth.error_link')
    else if (route.query.reason === 'idle') errorMsg.value = t('auth.idle_signed_out')
    void loadProviders()
})
onUnmounted(() => {
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
})

/**
 * A fixed, translated message for a failed sign-in. The server's own message
 * is never shown: it is English, may change, and must not hint at whether an
 * account exists.
 */
function loginErrorMessage(error: unknown): string {
    const code = (error as { code?: string; status?: number } | null)?.code
    const status = (error as { status?: number } | null)?.status
    if (code === 'MFA_REQUIRED') return ''
    if (code === 'AUTH_INVALID' || status === 401) return t('auth.error_invalid_credentials')
    if (code === 'ACCOUNT_DISABLED') return t('auth.account_disabled_message')
    if (code === 'RATE_LIMITED' || status === 429) return t('errors.rate_limited')
    return t('auth.error_unexpected')
}

async function handleLogin() {
    loading.value = true
    errorMsg.value = ''

    try {
        await authStore.signIn(email.value, password.value)
        await router.replace(getSafePostLoginTarget(route.query.redirect, router))
    } catch (e: unknown) {
        errorMsg.value = loginErrorMessage(e)
        if ((e as { code?: string } | null)?.code === 'MFA_REQUIRED') authStore.mfaRequired = true
    } finally {
        loading.value = false
    }
}
</script>


<template>
    <div data-theme="auto"
        class="relative isolate flex min-h-dvh items-center justify-center overflow-x-hidden overflow-y-auto bg-surface p-4 font-sans text-ink sm:p-6">
        <div v-if="!isOnline" class="fixed left-3 right-3 top-3 z-30 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-bold text-amber-900 sm:left-auto sm:right-5 sm:max-w-md" role="status" aria-live="polite">{{ $t('common.offline_notice') }}</div>
        <!-- Static decorative tint behind the card. -->
        <div class="pointer-events-none absolute -left-40 -top-40 -z-10 h-96 w-96 rounded-full bg-brand-soft blur-3xl" aria-hidden="true"></div>
        <div class="pointer-events-none absolute -bottom-40 -right-40 -z-10 h-96 w-96 rounded-full bg-accent/10 blur-3xl" aria-hidden="true"></div>

        <!-- The MFA step renders shared settings components that are not themed yet, so it stays light. -->
        <div :data-theme="needsMfa ? 'light' : undefined"
            class="relative flex w-full max-w-md flex-col items-center rounded-[2rem] border border-line bg-surface-raised p-8 text-ink shadow-xl shadow-brand-900/5 md:p-12">
            <router-link to="/"
                class="mb-6 flex h-20 w-20 items-center justify-center overflow-hidden rounded-[1.75rem] border border-line bg-surface-raised shadow-lg transition-shadow duration-200 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-ink">
                <img src="/pwa-192x192.png" :alt="$t('site.home_link')" width="80" height="80" class="h-full w-full object-cover" />
            </router-link>
            <div class="mb-6">
                <LanguageSwitcher align="left" />
            </div>

            <h1 class="mb-2 text-center text-4xl font-extrabold tracking-tight text-balance">{{ $t('auth.login_title') }}</h1>
            <p class="mb-10 text-center font-medium text-ink-muted">{{ $t('auth.welcome_subtitle') }}</p>

            <form v-if="!needsMfa && capabilities?.methods.password !== false" @submit.prevent="handleLogin" class="w-full space-y-6">
                <div class="space-y-2">
                    <label class="ml-1 block text-sm font-bold text-brand-ink" for="edulog-loginview-28-1916">{{ $t('auth.email') }}</label>
                    <input v-model="email" type="email" required autocomplete="username"
                        class="w-full rounded-2xl border border-line-strong bg-surface-raised px-5 py-4 font-medium text-ink placeholder-ink-muted outline-none transition-shadow duration-200 focus:border-brand-ink focus:ring-4 focus:ring-brand-ink/25"
                        :placeholder="$t('auth.email_placeholder')" id="edulog-loginview-28-1916">
                </div>

                <div class="space-y-2">
                    <label for="login-password" class="ml-1 block text-sm font-bold text-brand-ink">{{ $t('auth.password') }}</label>
                    <PasswordInput id="login-password" v-model="password" required purpose="current"
                        input-class="w-full rounded-2xl border border-line-strong bg-surface-raised px-5 py-4 font-medium text-ink placeholder-ink-muted outline-none transition-shadow duration-200 focus:border-brand-ink focus:ring-4 focus:ring-brand-ink/25"
                        :placeholder="$t('auth.password_placeholder')">
                    </PasswordInput>
                </div>

                <div v-if="errorMsg"
                    class="flex items-center gap-2 rounded-2xl border border-current p-4 text-sm font-semibold text-danger-ink">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fill-rule="evenodd"
                            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
                            clip-rule="evenodd" />
                    </svg>
                    {{ $t('auth.error_login', { msg: errorMsg }) }}
                </div>

                <div class="-mt-2 flex justify-end">
                    <router-link to="/forgot-password" class="inline-flex min-h-11 items-center rounded-lg text-sm font-bold text-brand-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink">{{ $t('auth.forgot_link') }}</router-link>
                </div>

                <div>
                    <button type="submit" :disabled="loading || !isOnline"
                        class="flex w-full items-center justify-center gap-3 rounded-2xl border border-transparent bg-accent py-4.5 font-extrabold text-white shadow-lg shadow-accent/20 transition-colors duration-200 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink disabled:cursor-not-allowed disabled:opacity-50">
                        <svg v-if="loading" class="h-5 w-5 animate-spin text-white motion-reduce:animate-none" xmlns="http://www.w3.org/2000/svg"
                            fill="none" viewBox="0 0 24 24" aria-hidden="true">
                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                            <path class="opacity-75" fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        <span>{{ loading ? $t('auth.loading') : $t('auth.submit') }}</span>
                    </button>
                    <i18n-t keypath="site.signin_agreement" tag="p" scope="global" class="mt-3 text-center text-xs leading-5 text-ink-muted">
                        <template #terms><LegalLink page="terms" class="font-semibold text-brand-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-ink">{{ $t('site.links.terms') }}</LegalLink></template>
                        <template #privacy><LegalLink page="privacy" class="font-semibold text-brand-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-ink">{{ $t('site.links.privacy') }}</LegalLink></template>
                    </i18n-t>
                </div>
            </form>

            <AdditionalLogin :methods="capabilities?.methods" :mfa-required="needsMfa" :online="isOnline" :return-to="consentReturn"
                @verified="acceptLogin" @cancel="cancelMfa" />
            <p role="status" class="mt-4 text-sm text-ink-muted">{{ !needsMfa && providerError ? $t('auth.providers_unavailable') : '' }}</p>
            <button v-if="!needsMfa && providerError" type="button" :disabled="providersLoading" class="mt-2 min-h-11 rounded-lg px-3 py-2 font-semibold text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-ink" @click="loadProviders">{{ $t('auth.retry_providers') }}</button>
            <div v-if="!needsMfa && providers.length" class="mt-8 w-full" data-testid="oauth-providers">
                <div class="mb-4 flex items-center gap-3 text-xs font-bold text-ink-muted" aria-hidden="true">
                    <span class="h-px flex-1 bg-line"></span>{{ $t('auth.or_continue_with') }}<span class="h-px flex-1 bg-line"></span>
                </div>
                <div class="grid gap-3">
                    <a v-for="provider in providers" :key="provider" :href="oauthLoginUrl(provider)"
                        class="flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl border border-line-strong bg-surface-raised px-4 py-3 font-bold text-ink transition-colors duration-200 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink"
                        :aria-disabled="!isOnline || undefined" :class="{ 'pointer-events-none opacity-50': !isOnline }">
                        <span class="flex h-6 w-6 items-center justify-center rounded-full bg-brand-soft text-xs font-black text-brand-ink" aria-hidden="true">{{ displayProvider(provider).charAt(0) }}</span>
                        {{ $t('auth.continue_with', { provider: displayProvider(provider) }) }}
                    </a>
                </div>
            </div>
        </div>
    </div>
</template>
