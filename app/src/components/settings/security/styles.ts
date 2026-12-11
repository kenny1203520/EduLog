/** Shared Tailwind class strings for the sign-in and authentication settings UI. */
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2'
const base = `inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-black transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`

export const ui = {
    primary: `${base} bg-brand-700 text-white hover:bg-brand-700`,
    secondary: `${base} border border-line bg-surface-raised text-ink-muted hover:border-brand-300 hover:bg-brand-soft hover:text-brand-ink`,
    ghost: `${base} text-ink-muted hover:bg-surface-muted hover:text-ink`,
    danger: `${base} text-rose-700 hover:bg-rose-50`,
    dangerSolid: `${base} bg-rose-600 text-white hover:bg-rose-700`,
    input: 'mt-1 block min-h-11 w-full rounded-xl border border-line-strong bg-surface-raised px-3 py-2 text-ink transition-colors duration-200 placeholder:text-ink-muted focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30 disabled:bg-surface',
    label: 'block text-sm font-bold text-ink-muted',
    card: 'rounded-3xl border border-line bg-surface-raised p-6 shadow-sm',
    alert: 'flex flex-wrap items-center gap-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700',
    notice: 'rounded-2xl bg-brand-soft px-4 py-3 text-sm font-bold text-brand-ink',
} as const
