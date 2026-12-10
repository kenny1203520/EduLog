<script setup lang="ts">
/**
 * A product collage built from HTML so it follows the language and color
 * scheme. It is one image to assistive technology: the wrapper's label
 * summarizes it and the parts inside are presentational.
 */
const schedule = [
    { time: '16:00', key: 'landing.visual.schedule_1', current: true },
    { time: '17:30', key: 'landing.visual.schedule_2', current: false },
    { time: '19:00', key: 'landing.visual.schedule_3', current: false },
]
const attendance = [
    { initial: 'A', present: true },
    { initial: 'B', present: true },
    { initial: 'C', present: false },
    { initial: 'D', present: true },
]
</script>

<template>
    <div role="img" :aria-label="$t('landing.visual.label')" class="hero-visual relative mx-auto w-full max-w-xl select-none lg:max-w-none">
        <!-- Report editor window -->
        <div class="relative z-10 overflow-hidden rounded-3xl border border-line bg-surface-raised shadow-2xl shadow-brand-950/15">
            <div class="flex items-center gap-3 border-b border-line px-4 py-3">
                <span class="flex gap-1.5" aria-hidden="true">
                    <span class="h-2.5 w-2.5 rounded-full bg-line"></span>
                    <span class="h-2.5 w-2.5 rounded-full bg-line"></span>
                    <span class="h-2.5 w-2.5 rounded-full bg-line"></span>
                </span>
                <span class="min-w-0 flex-1 truncate text-sm font-bold">
                    {{ $t('landing.visual.editor_title') }}
                    <span class="font-medium text-ink-muted">· {{ $t('landing.visual.student') }}</span>
                </span>
                <span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-ink">
                    <svg class="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>
                    {{ $t('landing.visual.autosaved') }}
                </span>
            </div>
            <div class="grid sm:grid-cols-[0.85fr_1fr]">
                <div class="border-b border-line bg-surface p-4 sm:border-b-0 sm:border-e">
                    <p class="text-xs font-bold text-ink-muted">{{ $t('landing.visual.past_label') }}</p>
                    <p class="mt-2 text-sm leading-6 text-ink-muted">{{ $t('landing.visual.past_text') }}</p>
                    <div class="mt-3 space-y-2" aria-hidden="true">
                        <div class="h-2 w-11/12 rounded-full bg-line"></div>
                        <div class="h-2 w-3/4 rounded-full bg-line"></div>
                    </div>
                </div>
                <div class="p-4">
                    <p class="text-xs font-bold text-brand-ink">{{ $t('landing.visual.today_label') }}</p>
                    <p class="mt-2 text-sm leading-6">{{ $t('landing.visual.today_text') }}</p>
                    <p class="mt-2 text-sm leading-6">
                        {{ $t('landing.visual.today_next') }}<span class="caret ms-0.5 inline-block h-4 w-0.5 translate-y-0.5 bg-accent"></span>
                    </p>
                    <div class="mt-4 flex gap-1.5" aria-hidden="true">
                        <span class="rounded-md border border-line px-2 py-0.5 text-xs font-extrabold text-ink-muted">B</span>
                        <span class="rounded-md border border-line px-2 py-0.5 text-xs italic text-ink-muted">I</span>
                        <span class="rounded-md border border-line px-2 py-0.5 text-xs text-ink-muted">•≡</span>
                    </div>
                </div>
            </div>
        </div>

        <!-- Floating cards overlap only the editor's toolbar strip, so they never hide the report text. -->
        <div class="relative z-20 -mt-5 grid grid-cols-2 gap-3 px-3 sm:-mt-8 sm:grid-cols-3 sm:px-5">
            <div class="float-card sm:translate-y-3">
                <p class="text-xs font-bold text-ink-muted">{{ $t('landing.visual.schedule_title') }}</p>
                <ul class="mt-2 space-y-1.5">
                    <li v-for="item in schedule" :key="item.time" class="flex items-center gap-2 text-xs"
                        :class="item.current ? 'font-bold text-ink' : 'text-ink-muted'">
                        <span class="w-10 shrink-0 tabular-nums" :class="item.current ? 'text-brand-ink' : ''">{{ item.time }}</span>
                        <span class="truncate">{{ $t(item.key) }}</span>
                    </li>
                </ul>
            </div>

            <div class="float-card sm:-translate-y-1">
                <p class="text-xs font-bold text-ink-muted">{{ $t('landing.visual.attendance_title') }}</p>
                <ul class="mt-2 grid grid-cols-2 gap-1.5">
                    <li v-for="student in attendance" :key="student.initial" class="flex items-center gap-1.5 text-xs">
                        <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-extrabold"
                            :class="student.present ? 'bg-brand-soft text-brand-ink' : 'border border-dashed border-line-strong text-ink-muted'">{{ student.initial }}</span>
                        <span :class="student.present ? 'text-ink' : 'text-ink-muted'">{{ student.present ? $t('landing.visual.present') : $t('landing.visual.leave') }}</span>
                    </li>
                </ul>
            </div>

            <div class="float-card float-card-ai col-span-2 sm:col-span-1 sm:translate-y-5">
                <p class="flex items-center gap-1.5 text-xs font-bold text-accent-ink">
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.8 15.9L9 18.8l-.8-2.9a4.5 4.5 0 00-3.1-3.1L2.3 12l2.8-.8a4.5 4.5 0 003.1-3.1L9 5.3l.8 2.8a4.5 4.5 0 003.1 3.1l2.8.8-2.8.8a4.5 4.5 0 00-3.1 3.1zM18.3 8.7L18 9.8l-.3-1a3.4 3.4 0 00-2.4-2.5L14.3 6l1-.3a3.4 3.4 0 002.4-2.4l.3-1 .3 1a3.4 3.4 0 002.4 2.4l1 .3-1 .3a3.4 3.4 0 00-2.4 2.4z" /></svg>
                    {{ $t('landing.visual.ai_title') }}
                </p>
                <p class="mt-2 text-xs leading-5">
                    <span class="rounded bg-brand-soft px-1 font-bold text-brand-ink">{{ $t('landing.visual.ai_student') }}</span>
                    {{ $t('landing.visual.ai_text') }}
                </p>
                <p class="mt-2 inline-flex items-center gap-1 rounded-full border border-line-strong px-2 py-0.5 text-[0.7rem] font-bold text-ink-muted">
                    {{ $t('landing.visual.ai_review') }}
                </p>
            </div>
        </div>
    </div>
</template>

<style scoped>
.float-card {
    border: 1px solid var(--color-line);
    border-radius: 1.25rem;
    padding: 0.875rem 1rem;
    background: var(--color-surface-raised);
    color: var(--color-ink);
    box-shadow: 0 18px 40px -16px rgb(4 47 46 / 0.35);
}

.float-card-ai {
    border-inline-start: 4px solid var(--color-accent);
}

/* One gentle settle when the page opens; never loops. */
@media (prefers-reduced-motion: no-preference) {
    .float-card {
        animation: settle 600ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
    }

    .float-card:nth-child(2) {
        animation-delay: 120ms;
    }

    .float-card:nth-child(3) {
        animation-delay: 240ms;
    }

    @keyframes settle {
        from {
            opacity: 0;
            translate: 0 0.75rem;
        }
    }
}
</style>
