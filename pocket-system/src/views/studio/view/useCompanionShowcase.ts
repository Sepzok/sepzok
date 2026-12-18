import { useCallback, useEffect, useRef } from 'react'
import { morphCollapseToAnchor } from '../../../lib/studio/companionMorph.ts'
import {
  createPlanChapters,
  planChaptersLineCount,
  enqueueShowcase,
  peekShowcase,
  planRevealDurationMs,
  previewRevealDurationMs,
  resolveShowcaseAnchor,
  SHOWCASE_PREVIEW_DWELL_MS,
  SHOWCASE_PREVIEW_NATIVE_GRACE_MS,
  shiftShowcase,
  peekSeamlessPreviewHandoff,
  showcaseKindForPage,
  type ShowcaseKind,
  type ShowcaseOpenSource,
  type ShowcaseQueueItem,
} from '../../../lib/studio/companionShowcase.ts'
import {
  bindCompanionShowcaseQueue,
  patchCompanionShowcase,
  requestPreviewDeviceScan,
  getCompanionShowcaseState,
  subscribeCompanionShowcase,
  takeCompanionShowcasePendingQueue,
} from '../../../lib/studio/companionShowcaseStore.ts'
import {
  setCreatePageOpenSource,
  takeCreatePageOpenSource,
} from '../../../lib/studio/createPageOpenSource.ts'
import type { CreatePlan } from '../../../lib/studio/createPlan.ts'
import type { CreatePageId } from '../../../lib/studio/createSurfaces.ts'

function panelSelector(kind: ShowcaseKind): string {
  const testId = kind === 'plan' ? 'create-plan-page' : 'create-preview-page'
  return `[data-testid="${testId}"]:not([hidden])`
}

/**
 * Orchestrates system showcase queue (plan then preview), reveal timing,
 * and morph-collapse to bubble/chrome anchors. Manual opens only play
 * reveal chrome and never auto-collapse.
 */
export function useCompanionShowcase({
  createPage,
  plan,
  previewReady,
  onClosePage,
  onOpenPage,
}: {
  createPage: CreatePageId
  plan: CreatePlan | null | undefined
  previewReady: boolean
  onClosePage: () => void
  /** Open plan/preview for the next queued system showcase. */
  onOpenPage: (page: 'plan' | 'preview') => void
}) {
  const queueRef = useRef<ShowcaseQueueItem[]>([])
  const runningRef = useRef(false)
  const timersRef = useRef<number[]>([])
  const sleepResolversRef = useRef<Array<() => void>>([])
  const runGenRef = useRef(0)
  const createPageRef = useRef(createPage)
  createPageRef.current = createPage
  const planRef = useRef(plan)
  planRef.current = plan
  const onCloseRef = useRef(onClosePage)
  onCloseRef.current = onClosePage
  const onOpenRef = useRef(onOpenPage)
  onOpenRef.current = onOpenPage
  const previewReadyRef = useRef(previewReady)
  previewReadyRef.current = previewReady
  const runQueueRef = useRef<() => void>(() => {})
  /** Revisions already system-showcased this session. */
  const donePlanRevRef = useRef<number | null>(null)
  const donePreviewRef = useRef(false)
  const thinkingShownRef = useRef(false)

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id)
    timersRef.current = []
    const resolvers = sleepResolversRef.current
    sleepResolversRef.current = []
    for (const resolve of resolvers) resolve()
  }, [])

  const sleepMs = useCallback((ms: number) => {
    return new Promise<void>((resolve) => {
      const id = window.setTimeout(() => {
        timersRef.current = timersRef.current.filter((row) => row !== id)
        sleepResolversRef.current = sleepResolversRef.current.filter(
          (row) => row !== resolve,
        )
        resolve()
      }, ms)
      timersRef.current.push(id)
      sleepResolversRef.current.push(resolve)
    })
  }, [])

  /** Resolves when the preview device reports its scan finished (or after maxMs). */
  const waitPreviewScanEnd = useCallback((maxMs: number) => {
    return new Promise<void>((resolve) => {
      let unsub: () => void = () => {}
      const settle = () => {
        unsub()
        window.clearTimeout(id)
        timersRef.current = timersRef.current.filter((row) => row !== id)
        sleepResolversRef.current = sleepResolversRef.current.filter(
          (row) => row !== settle,
        )
        resolve()
      }
      const id = window.setTimeout(settle, maxMs)
      timersRef.current.push(id)
      sleepResolversRef.current.push(settle)
      unsub = subscribeCompanionShowcase(() => {
        if (!getCompanionShowcaseState().previewScanActive) settle()
      })
      if (!getCompanionShowcaseState().previewScanActive) settle()
    })
  }, [])

  const bumpRunGeneration = useCallback(() => {
    runGenRef.current += 1
    clearTimers()
  }, [clearTimers])

  const finishCollapse = useCallback(async (kind: ShowcaseKind) => {
    patchCompanionShowcase({ phase: 'collapsing' })
    const panel = document.querySelector(panelSelector(kind))
    const anchor = resolveShowcaseAnchor(kind)
    if (anchor && typeof anchor.scrollIntoView === 'function') {
      try {
        anchor.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      } catch {
        /* ignore */
      }
    }
    // Freeze rect, then close the page before animating so syncFromHost does
    // not re-enter the companion while requestedPage is still plan/preview.
    const fromRect =
      panel instanceof HTMLElement ? panel.getBoundingClientRect() : null
    runningRef.current = false
    onCloseRef.current()
    patchCompanionShowcase({
      activeKind: null,
      source: null,
      phase: 'done',
      previewScanActive: false,
    })
    await morphCollapseToAnchor(fromRect, anchor)
    window.setTimeout(() => {
      runQueueRef.current()
    }, 40)
  }, [])

  const runOne = useCallback(
    async (item: ShowcaseQueueItem) => {
      const gen = ++runGenRef.current
      runningRef.current = true
      const { kind, source } = item
      // Only the first system plan reveal is the model's real thinking pass.
      const planThinking =
        kind === 'plan' && source === 'system' && !thinkingShownRef.current
      if (planThinking) thinkingShownRef.current = true
      patchCompanionShowcase({
        activeKind: kind,
        source,
        phase: 'revealing',
        planViewMode: 'steps',
        planThinking,
        planRevealToken:
          kind === 'plan'
            ? getCompanionShowcaseState().planRevealToken + 1
            : getCompanionShowcaseState().planRevealToken,
        previewScanActive: false,
      })
      if (kind === 'preview') requestPreviewDeviceScan()

      if (kind === 'plan') {
        await sleepMs(
          planRevealDurationMs(
            planChaptersLineCount(createPlanChapters(planRef.current)),
          ),
        )
      } else {
        // The preview device owns the skeleton/scan clock and clears the flag.
        await waitPreviewScanEnd(previewRevealDurationMs() + SHOWCASE_PREVIEW_NATIVE_GRACE_MS)
        if (gen === runGenRef.current) await sleepMs(SHOWCASE_PREVIEW_DWELL_MS)
      }

      if (gen !== runGenRef.current) {
        runningRef.current = false
        return
      }

      if (createPageRef.current !== kind) {
        runningRef.current = false
        patchCompanionShowcase({
          activeKind: null,
          phase: 'idle',
          previewScanActive: false,
        })
        return
      }

      patchCompanionShowcase({ phase: 'dwell' })

      // A system reveal never closes the page it opened: the user reads the
      // plan or the first version where it landed and leaves by their own tap.
      if (gen !== runGenRef.current) {
        runningRef.current = false
        return
      }
      if (kind === 'plan' && planRef.current) {
        donePlanRevRef.current = planRef.current.revision
      }
      if (kind === 'preview') donePreviewRef.current = true
      const handoffPreview = peekSeamlessPreviewHandoff(
        queueRef.current,
        source,
        kind,
      )
      if (handoffPreview) {
        runningRef.current = false
        if (!previewReadyRef.current) {
          return
        }
        if (createPageRef.current !== 'preview') {
          setCreatePageOpenSource('system')
          onOpenRef.current('preview')
        }
        return
      }
      runningRef.current = false
      patchCompanionShowcase({
        activeKind: null,
        source: null,
        phase: 'done',
        previewScanActive: false,
      })
      window.setTimeout(() => {
        runQueueRef.current()
      }, 0)
    },
    [finishCollapse, sleepMs, waitPreviewScanEnd],
  )

  const runQueue = useCallback(() => {
    if (runningRef.current) return
    const head = peekShowcase(queueRef.current)
    if (!head) return
    if (head.kind === 'preview' && !previewReadyRef.current) return
    if (createPageRef.current !== head.kind) {
      // After a prior showcase collapsed to process, open the next page.
      if (head.source === 'system') {
        setCreatePageOpenSource('system')
        onOpenRef.current(head.kind)
      }
      return
    }
    const { next, rest } = shiftShowcase(queueRef.current)
    queueRef.current = rest
    if (!next) return
    void runOne(next)
  }, [runOne])
  runQueueRef.current = runQueue

  const enqueue = useCallback(
    (kind: ShowcaseKind, source: ShowcaseOpenSource) => {
      if (source === 'system') {
        if (kind === 'plan' && planRef.current) {
          if (donePlanRevRef.current === planRef.current.revision) return
        }
        if (kind === 'preview' && donePreviewRef.current) return
      }
      queueRef.current = enqueueShowcase(queueRef.current, { kind, source })
      runQueue()
    },
    [runQueue],
  )

  useEffect(() => {
    if (previewReady) runQueueRef.current()
  }, [previewReady])

  useEffect(() => {
    const pending = takeCompanionShowcasePendingQueue()
    if (pending.length) {
      for (const item of pending) {
        queueRef.current = enqueueShowcase(queueRef.current, item)
      }
      runQueueRef.current()
    }
    return bindCompanionShowcaseQueue((queue) => {
      for (const item of queue) {
        queueRef.current = enqueueShowcase(queueRef.current, item)
      }
      takeCompanionShowcasePendingQueue()
      runQueueRef.current()
    })
  }, [])

  const prevPageRef = useRef<CreatePageId>(createPage)
  useEffect(() => {
    const prev = prevPageRef.current
    prevPageRef.current = createPage
    if (prev === createPage) return
    const kind = showcaseKindForPage(createPage)
    if (!kind) {
      bumpRunGeneration()
      runningRef.current = false
      patchCompanionShowcase({
        activeKind: null,
        source: null,
        phase: 'idle',
        previewScanActive: false,
      })
      return
    }
    const source = takeCreatePageOpenSource()
    enqueue(kind, source)
  }, [createPage, bumpRunGeneration, enqueue])

  useEffect(() => () => bumpRunGeneration(), [bumpRunGeneration])

  const isShowcasing = useCallback(() => runningRef.current, [])

  const collapsingRef = useRef(false)
  const requestManualCollapse = useCallback(async () => {
    if (collapsingRef.current) return
    const kind = showcaseKindForPage(createPageRef.current)
    if (!kind) {
      onCloseRef.current()
      return
    }
    collapsingRef.current = true
    bumpRunGeneration()
    try {
      await finishCollapse(kind)
    } finally {
      collapsingRef.current = false
    }
  }, [bumpRunGeneration, finishCollapse])

  return { isShowcasing, requestManualCollapse, enqueue }
}
