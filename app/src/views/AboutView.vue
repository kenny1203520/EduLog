<script setup lang="ts">
const version = __APP_VERSION__
</script>

<template>
    <div class="max-w-4xl mx-auto space-y-8 animate-in">
        <!-- Header -->
        <div class="text-center space-y-4">
            <div class="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-brand-soft text-brand-ink shadow-inner mb-2">
                <img src="/pwa-192x192.png" alt="" width="64" height="64" class="w-16 h-16 rounded-xl shadow-md" />
            </div>
            <h1 class="text-4xl font-extrabold text-ink tracking-tight">
                EduLog
            </h1>
            <p class="text-lg text-ink-muted max-w-2xl mx-auto">
                {{ $t('about.description') }}
            </p>
        </div>

        <!-- Info Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <!-- Version Card -->
            <div class="bg-surface-raised p-6 rounded-2xl shadow-sm border border-line hover:shadow-md transition-shadow">
                <div class="flex items-center gap-4">
                    <div class="p-3 bg-info-soft text-info-ink rounded-xl">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                        </svg>
                    </div>
                    <div>
                        <h3 class="text-sm font-medium text-ink-muted">{{ $t('about.version') }}</h3>
                        <p class="text-xl font-bold text-ink">v{{ version }}</p>
                    </div>
                </div>
            </div>

            <!-- Developer Card -->
            <div class="bg-surface-raised p-6 rounded-2xl shadow-sm border border-line hover:shadow-md transition-shadow">
                <div class="flex items-center gap-4">
                    <div class="p-3 bg-info-soft text-info-ink rounded-xl">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                        </svg>
                    </div>
                    <div>
                        <h3 class="text-sm font-medium text-ink-muted">{{ $t('about.developer') }}</h3>
                        <a href="https://github.com/kenny1203520" target="_blank" rel="noopener noreferrer" class="text-xl font-bold text-ink">Kenny</a>
                    </div>
                </div>
            </div>
        </div>

        <!-- Links Section -->
        <div class="bg-surface-raised rounded-2xl shadow-sm border border-line overflow-hidden">
            <div class="p-6 border-b border-line">
                <h2 class="text-lg font-bold text-ink">{{ $t('about.resources') }}</h2>
            </div>
            <div class="divide-y divide-line">
                <router-link to="/dashboard/about/changelog" class="flex items-center justify-between p-4 hover:bg-surface transition-colors group">
                    <div class="flex items-center gap-3">
                        <div class="p-2 bg-brand-soft text-brand-ink rounded-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                        </div>
                        <span class="font-medium text-ink-muted">{{ $t('about.changelog') }}</span>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-ink-muted group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                </router-link>
                <a href="https://github.com/kenny1203520/EduLog" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between p-4 hover:bg-surface transition-colors group">
                    <div class="flex items-center gap-3">
                        <div class="p-2 bg-surface text-ink-muted rounded-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"></path><path d="M9 18c-4.51 2-5-2-7-2"></path>
                            </svg>
                        </div>
                        <span class="font-medium text-ink-muted">{{ $t('about.github') }}</span>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-ink-muted group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                </a>
                <a href="https://github.com/kenny1203520/EduLog/releases" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between p-4 hover:bg-surface transition-colors group">
                    <div class="flex items-center gap-3">
                        <div class="p-2 bg-info-soft text-info-ink rounded-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <!-- Geometric whale body -->
                                <path d="M2 13c0 4 3 6 8 6h6c3 0 5-2 5-5s-2-4-4-4" />
                                <path d="M19 10c1.5 0 2-1 2-2s-1-2-3-2" />
                                <!-- 1-3-5 Container Layout -->
                                <rect x="3" y="10" width="2" height="2" rx="0.5" />
                                <rect x="6" y="10" width="2" height="2" rx="0.5" />
                                <rect x="9" y="10" width="2" height="2" rx="0.5" />
                                <rect x="12" y="10" width="2" height="2" rx="0.5" />
                                <rect x="15" y="10" width="2" height="2" rx="0.5" />
                                <rect x="6" y="7" width="2" height="2" rx="0.5" />
                                <rect x="9" y="7" width="2" height="2" rx="0.5" />
                                <rect x="12" y="7" width="2" height="2" rx="0.5" />
                                <rect x="9" y="4" width="2" height="2" rx="0.5" />
                            </svg>
                        </div>
                        <span class="font-medium text-ink-muted">{{ $t('about.docker') }}</span>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-ink-muted group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                </a>
                <a href="mailto:support@kenny945.tk" class="flex items-center justify-between p-4 hover:bg-surface transition-colors group">
                    <div class="flex items-center gap-3">
                        <div class="p-2 bg-warning-soft text-warning-ink rounded-lg">
                            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                        </div>
                        <span class="font-medium text-ink-muted">{{ $t('about.contact') }}</span>
                    </div>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-ink-muted group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                </a>
            </div>
        </div>

        <!-- Footer -->
        <div class="text-center pt-8">
            <p class="text-sm text-ink-muted">
                {{ $t('about.copyright') }}
            </p>
        </div>
    </div>
</template>

<style scoped>
.animate-in {
    animation: animate-in 0.5s ease-out;
}

@media (prefers-reduced-motion: reduce) {
    .animate-in {
        animation: none;
    }
}

@keyframes animate-in {
    from {
        opacity: 0;
        transform: translateY(1rem);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
}
</style>
