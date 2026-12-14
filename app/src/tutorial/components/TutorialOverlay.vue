<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useTutorialStore } from '../useTutorialStore'
import { TUTORIAL_WRITE_EVENT, type TutorialWriteDetail } from '../events'

const tutorial = useTutorialStore()
const router = useRouter()
const { t } = useI18n()

const card = ref<HTMLElement | null>(null)
const heading = ref<HTMLElement | null>(null)
const target = ref<HTMLElement | null>(null)
/**
 * The open modal dialog holding the target, if any. Everything outside a modal
 * dialog is inert, so the dimming, the ring and the card move into it while
 * the step points inside it.
 */
const host = ref<HTMLDialogElement | null>(null)
const rect = ref<DOMRect | null>(null)
/** The step's element is not on the page (yet); the card is shown on its own. */
const targetMissing = ref(false)
const viewport = ref({ width: window.innerWidth, height: window.innerHeight })
const PAD = 6

const step = computed(() => tutorial.step)
const anchor = computed(() => step.value?.anchor ?? null)
const isAction = computed(() => step.value?.kind === 'action')
const hole = computed(() => {
  const r = rect.value
  if (!r || targetMissing.value) return null
  return { top: Math.max(0, r.top - PAD), left: Math.max(0, r.left - PAD), width: r.width + PAD * 2, height: r.height + PAD * 2 }
})
// A target that overflows the viewport leaves no reliable side to anchor to, so the card becomes a bottom sheet.
const floating = computed(() => {
  const r = rect.value
  return !!hole.value && !!r && r.top >= 0 && r.bottom <= viewport.value.height
})
const SUPPORTS_ANCHOR = typeof CSS !== 'undefined' && CSS.supports?.('position-area: block-end') === true
/** The card is a bottom sheet rather than floating beside the target (see the styles). */
const sheet = computed(() => !floating.value || viewport.value.width < 768 || !SUPPORTS_ANCHOR)
/**
 * A sheet can hide part of a dialog the step asks the user to fill in, and a
 * dialog cannot be scrolled out from under it. The card then shrinks to a bar
 * at the top with the step title; the user can expand it again.
 */
const minimized = ref(false)
const compact = computed(() => minimized.value && sheet.value && isAction.value)
function inFixedLayer(element: HTMLElement) {
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).position === 'fixed') return true
  }
  return false
}
const blockers = computed(() => {
  const h = hole.value
  const { width, height } = viewport.value
  if (!h) return [{ top: 0, left: 0, width, height }]
  return [
    { top: 0, left: 0, width, height: h.top },
    { top: h.top + h.height, left: 0, width, height: Math.max(0, height - h.top - h.height) },
    { top: h.top, left: 0, width: h.left, height: h.height },
    { top: h.top, left: h.left + h.width, width: Math.max(0, width - h.left - h.width), height: h.height },
  ]
})
const px = (box: { top: number; left: number; width: number; height: number }) => ({ top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px` })

let observer: MutationObserver | null = null
let resizeObserver: ResizeObserver | null = null
let missingTimer: number | undefined
let frame = 0
// Pages keep loading after the target appears and can push it off-screen; until then, keep it in view.
const SETTLE_MS = 2000
let settleUntil = 0

/**
 * Short targets are centred. A target taller than most of the screen starts at
 * the top, under the sticky header and banner, so its heading and the controls
 * near it (often the Save button) are in view.
 */
function bringIntoView(element: HTMLElement, behavior: ScrollBehavior) {
  const tall = element.getBoundingClientRect().height > window.innerHeight * 0.6
  const margin = element.style.scrollMarginTop
  if (tall) element.style.scrollMarginTop = '9rem'
  element.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest', behavior })
  element.style.scrollMarginTop = margin
}

function measure() {
  frame = 0
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
  rect.value = target.value?.isConnected ? target.value.getBoundingClientRect() : null
  if (target.value && !target.value.isConnected) { findTarget(); return }
  const r = rect.value
  if (target.value && r && Date.now() < settleUntil && (r.bottom < 0 || r.top > window.innerHeight)) {
    bringIntoView(target.value, 'auto')
  }
}
function scheduleMeasure() { if (!frame) frame = requestAnimationFrame(measure) }

function attach(element: HTMLElement) {
  target.value = element
  host.value = element.closest<HTMLDialogElement>('dialog[open]')
  targetMissing.value = false
  window.clearTimeout(missingTimer)
  resizeObserver?.disconnect()
  resizeObserver = new ResizeObserver(scheduleMeasure)
  resizeObserver.observe(element)
  if (isAction.value && inFixedLayer(element)) minimized.value = true
  settleUntil = Date.now() + SETTLE_MS
  for (const delay of [300, 800, 1400, SETTLE_MS - 50]) window.setTimeout(scheduleMeasure, delay)
  bringIntoView(element, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
  scheduleMeasure()
}

function findTarget() {
  observer?.disconnect()
  target.value = null
  host.value = null
  rect.value = null
  if (!anchor.value) { targetMissing.value = false; return }
  const query = `[data-tour="${CSS.escape(anchor.value)}"]`
  const found = document.querySelector<HTMLElement>(query)
  if (found) { attach(found); return }
  // Pages load their data first; wait for the element to appear.
  observer = new MutationObserver(() => {
    const element = document.querySelector<HTMLElement>(query)
    if (element) { observer?.disconnect(); attach(element) }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  window.clearTimeout(missingTimer)
  missingTimer = window.setTimeout(() => { if (!target.value) targetMissing.value = true }, 4000)
}

async function showCard() {
  await nextTick()
  const element = card.value
  if (!element) return
  // Re-adding keeps the card above anything that entered the top layer since.
  if (element.matches(':popover-open')) element.hidePopover()
  element.showPopover()
  heading.value?.focus({ preventScroll: true })
}

function focusTarget() {
  const element = target.value
  if (!element) return
  const focusable = element.matches('a,button,input,select,textarea,[tabindex]') ? element : element.querySelector<HTMLElement>('a,button,input,select,textarea,[tabindex]:not([tabindex="-1"])')
  focusable?.focus()
}

/** Esc inside the card asks before leaving, so a stray key press never ends a lesson. */
const confirmingLeave = ref(false)
const keepButton = ref<HTMLButtonElement | null>(null)
async function onCardKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || tutorial.finished) return
  event.preventDefault()
  if (confirmingLeave.value) { await cancelLeave(); return }
  confirmingLeave.value = true
  await nextTick()
  keepButton.value?.focus()
}
async function cancelLeave() {
  confirmingLeave.value = false
  await nextTick()
  heading.value?.focus({ preventScroll: true })
}

function onWrite(event: Event) {
  const detail = (event as CustomEvent<TutorialWriteDetail>).detail
  tutorial.noticeWrite(detail.method, detail.path)
}
function onDocumentClick(event: MouseEvent) {
  if (target.value && event.target instanceof Node && target.value.contains(event.target)) tutorial.noticeClick()
}
const removeAfterEach = router.afterEach(to => { tutorial.noticeRoute(typeof to.name === 'string' ? to.name : null) })

watch(() => [tutorial.lesson?.id, tutorial.stepIndex, tutorial.finished] as const, () => {
  confirmingLeave.value = false
  minimized.value = false
  if (tutorial.finished) { observer?.disconnect(); target.value = null; rect.value = null; targetMissing.value = false }
  else findTarget()
  void showCard()
})

// Moving the card in or out of a dialog takes it out of the top layer; show it again.
watch(host, () => { void showCard() }, { flush: 'post' })

onMounted(() => {
  window.addEventListener(TUTORIAL_WRITE_EVENT, onWrite)
  window.addEventListener('scroll', scheduleMeasure, true)
  window.addEventListener('resize', scheduleMeasure)
  document.addEventListener('click', onDocumentClick, true)
  findTarget()
  void showCard()
})
onBeforeUnmount(() => {
  window.removeEventListener(TUTORIAL_WRITE_EVENT, onWrite)
  window.removeEventListener('scroll', scheduleMeasure, true)
  window.removeEventListener('resize', scheduleMeasure)
  document.removeEventListener('click', onDocumentClick, true)
  observer?.disconnect()
  resizeObserver?.disconnect()
  window.clearTimeout(missingTimer)
  if (frame) cancelAnimationFrame(frame)
  removeAfterEach()
})

function restart() {
  if (tutorial.lesson) tutorial.start(tutorial.lesson.id, tutorial.session?.returnTo ?? '/dashboard/tutorials')
}
</script>

<template>
  <Teleport :to="host ?? 'body'" :disabled="!host">
    <div class="tutorial-layer" aria-hidden="true" data-over-modal>
      <!-- Dims the page around the highlighted element and stops clicks outside it. -->
      <div v-for="(box, index) in blockers" :key="index" class="tutorial-blocker" :style="px(box)"></div>
      <!-- In a "read this" step the highlighted element itself is not clickable either. -->
      <div v-if="hole && !isAction" class="tutorial-shield" :style="px(hole)"></div>
      <div v-if="hole" class="tutorial-ring" :class="{ 'tutorial-ring--action': isAction }" :style="px(hole)"></div>
    </div>

    <div
      ref="card"
      data-over-modal
      popover="manual"
      role="dialog"
      aria-modal="false"
      aria-labelledby="tutorial-card-title"
      aria-describedby="tutorial-card-body"
      class="tutorial-card"
      :class="{ 'tutorial-card--floating': floating && !compact, 'tutorial-card--compact': compact }"
      data-testid="tutorial-card"
      @keydown="onCardKeydown"
    >
      <template v-if="confirmingLeave && !tutorial.finished">
        <h2 id="tutorial-card-title" ref="heading" tabindex="-1" class="tutorial-card__title">{{ t('tour.card.leave_confirm_title') }}</h2>
        <p id="tutorial-card-body" class="tutorial-card__body">{{ t('tour.card.leave_confirm_body') }}</p>
        <div class="tutorial-card__actions">
          <button type="button" class="tutorial-button tutorial-button--ghost" data-testid="tutorial-leave-confirm" @click="tutorial.leave()">{{ t('tour.card.leave') }}</button>
          <span class="flex-1"></span>
          <button ref="keepButton" type="button" class="tutorial-button tutorial-button--primary" @click="cancelLeave">{{ t('tour.card.keep_practicing') }}</button>
        </div>
      </template>
      <template v-else-if="tutorial.finished && tutorial.lesson">
        <p class="tutorial-card__meta">{{ t('tour.card.lesson_done_meta') }}</p>
        <h2 id="tutorial-card-title" ref="heading" tabindex="-1" class="tutorial-card__title">{{ t('tour.card.lesson_done_title', { lesson: t(tutorial.lesson.titleKey) }) }}</h2>
        <p id="tutorial-card-body" class="tutorial-card__body">{{ t('tour.card.lesson_done_body') }}</p>
        <div class="tutorial-card__actions">
          <button type="button" class="tutorial-button tutorial-button--secondary" @click="restart">{{ t('tour.card.practice_again') }}</button>
          <button type="button" class="tutorial-button tutorial-button--primary" data-testid="tutorial-finish" @click="tutorial.leave('/dashboard/tutorials')">{{ t('tour.card.back_to_center') }}</button>
        </div>
      </template>
      <template v-else-if="step && tutorial.lesson && compact">
        <h2 id="tutorial-card-title" ref="heading" tabindex="-1" class="tutorial-card__title tutorial-card__title--compact">{{ t(step.titleKey) }}</h2>
        <button type="button" class="tutorial-button tutorial-button--secondary" data-testid="tutorial-expand" @click="minimized = false">{{ t('tour.card.expand') }}</button>
      </template>
      <template v-else-if="step && tutorial.lesson">
        <p class="tutorial-card__meta">
          <span>{{ t(tutorial.lesson.titleKey) }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ t('tour.card.step_of', { current: tutorial.stepIndex + 1, total: tutorial.stepCount }) }}</span>
          <button v-if="isAction && sheet" type="button" class="tutorial-card__minimize" data-testid="tutorial-minimize" @click="minimized = true">{{ t('tour.card.minimize') }}</button>
        </p>
        <h2 id="tutorial-card-title" ref="heading" tabindex="-1" class="tutorial-card__title">{{ t(step.titleKey) }}</h2>
        <p id="tutorial-card-body" class="tutorial-card__body">{{ t(step.bodyKey) }}</p>
        <p v-if="targetMissing" class="tutorial-card__hint" role="status">{{ t('tour.card.target_missing') }}</p>
        <p v-else-if="isAction" class="tutorial-card__waiting" role="status">
          <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" /></svg>
          {{ t('tour.card.waiting') }}
        </p>
        <div class="tutorial-card__actions">
          <button type="button" class="tutorial-button tutorial-button--ghost" data-testid="tutorial-leave" @click="tutorial.leave()">{{ t('tour.card.leave') }}</button>
          <span class="flex-1"></span>
          <button v-if="tutorial.stepIndex > 0" type="button" class="tutorial-button tutorial-button--secondary" @click="tutorial.back()">{{ t('tour.card.back') }}</button>
          <button v-if="isAction && target" type="button" class="tutorial-button tutorial-button--secondary" @click="focusTarget">{{ t('tour.card.go_to_target') }}</button>
          <button v-if="!isAction || targetMissing" type="button" class="tutorial-button tutorial-button--primary" data-testid="tutorial-next" @click="tutorial.next()">
            {{ tutorial.stepIndex === tutorial.stepCount - 1 ? t('tour.card.finish') : (isAction ? t('tour.card.skip') : t('tour.card.next')) }}
          </button>
        </div>
      </template>
    </div>
  </Teleport>
</template>

<style scoped>
.tutorial-layer { position: fixed; inset: 0; z-index: 140; pointer-events: none; }
.tutorial-blocker { position: fixed; background: color-mix(in srgb, var(--color-scrim) 55%, transparent); pointer-events: auto; }
.tutorial-shield { position: fixed; pointer-events: auto; cursor: default; }
.tutorial-ring {
  position: fixed;
  anchor-name: --tutorial-target;
  border-radius: 0.75rem;
  box-shadow: 0 0 0 3px var(--color-brand-400), 0 0 0 6px color-mix(in srgb, var(--color-surface-raised) 85%, transparent);
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  .tutorial-ring--action { animation: tutorial-pulse 1.6s ease-in-out infinite; }
  .tutorial-card { transition: opacity 160ms ease, translate 160ms ease; }
}
@keyframes tutorial-pulse {
  50% { box-shadow: 0 0 0 3px var(--color-brand-500), 0 0 0 9px color-mix(in srgb, var(--color-brand-500) 25%, transparent); }
}

.tutorial-card {
  /* Without anchor positioning (and on small screens) the card is a bottom sheet. */
  position: fixed;
  inset: auto 0.75rem 0.75rem 0.75rem;
  margin: 0;
  width: auto;
  max-width: 28rem;
  margin-inline: auto;
  max-height: min(60dvh, 28rem);
  overflow: auto;
  border: 1px solid var(--color-line);
  border-radius: 1rem;
  background: var(--color-surface-raised);
  color: var(--color-ink);
  padding: 1rem 1.25rem;
  box-shadow: 0 20px 45px -12px rgb(15 23 42 / 0.35);
}
@supports (position-area: block-end) {
  @media (min-width: 768px) {
    .tutorial-card--floating {
      position-anchor: --tutorial-target;
      inset: auto;
      margin: 0.75rem;
      width: 22rem;
      max-width: calc(100vw - 1.5rem);
      position-area: block-end span-inline-end;
      position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline, inline-end, inline-start;
    }
  }
}
.tutorial-card__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.375rem; font-size: 0.8125rem; font-weight: 600; color: var(--color-success-ink); }
.tutorial-card__minimize { margin-left: auto; min-height: 2.75rem; padding-inline: 0.5rem; border-radius: 0.5rem; font-weight: 700; color: var(--color-ink-muted); }
.tutorial-card__minimize:hover { background: var(--color-surface-muted); }
.tutorial-card--compact {
  inset: 0.75rem 0.75rem auto 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.5rem 0.5rem 0.5rem 1rem;
}
.tutorial-card__title--compact { margin-top: 0; flex: 1; min-width: 0; font-size: 1rem; }
.tutorial-card__title { margin-top: 0.25rem; font-size: 1.125rem; font-weight: 700; line-height: 1.35; outline: none; }
.tutorial-card__body { margin-top: 0.5rem; font-size: 0.875rem; line-height: 1.6; color: var(--color-ink-muted); }
.tutorial-card__hint { margin-top: 0.75rem; border-radius: 0.5rem; background: var(--color-warning-soft); padding: 0.5rem 0.75rem; font-size: 0.8125rem; color: var(--color-warning-ink); }
.tutorial-card__waiting { margin-top: 0.75rem; display: flex; align-items: center; gap: 0.5rem; font-size: 0.8125rem; font-weight: 600; color: var(--color-success-ink); }
.tutorial-card__actions { margin-top: 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.tutorial-button { min-height: 2.75rem; border-radius: 0.75rem; padding: 0 1rem; font-size: 0.875rem; font-weight: 700; cursor: pointer; }
.tutorial-button:focus-visible { outline: 2px solid var(--color-brand-ink); outline-offset: 2px; }
.tutorial-button--primary { background: var(--color-brand-700); color: white; }
.tutorial-button--primary:hover { background: var(--color-brand-800); }
.tutorial-button--secondary { border: 1px solid var(--color-line-strong); background: var(--color-surface-raised); color: var(--color-ink); }
.tutorial-button--secondary:hover { background: var(--color-surface-muted); }
.tutorial-button--ghost { color: var(--color-ink-muted); padding: 0 0.5rem; }
.tutorial-button--ghost:hover { color: var(--color-ink); text-decoration: underline; }
@media (min-width: 768px) { .tutorial-button { min-height: 2.25rem; } }
</style>
