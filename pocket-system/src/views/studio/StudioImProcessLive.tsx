import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../../lib/i18n/react'
import type { ImRowStatus } from '../../lib/studio/imRows.ts'
import { ideaFreezeNoteApply } from '../../lib/studio/ideaFreezeDebug.ts'
import { useStudioLlmLive } from './useStudioLlmLive.ts'
import { speakForLive } from '../../lib/chat/userSpeakDisplay.ts'
import {
  LIVE_LINE_ROLL_MS,
  LIVE_WAIT_STALL_MS,
  LIVE_WAIT_TIP_MS,
  PROCESS_WAIT_TIP_KEYS,
  isLiveLineReplace,
  liveLineMarqueeDurationSec,
  liveLineNeedsMarquee,
  processDisplayedLiveText,
  processLiveActivityKey,
  processStalledRunningLiveText,
  processWaitFillerActive,
  processWaitLeadLabel,
  processWaitLeadVisible,
} from './processLiveLine.ts'

export function processStatusKey(
  status: ImRowStatus,
): `studio.createIm.status.${ImRowStatus}` {
  return `studio.createIm.status.${status}`
}

function PendingDots() {
  return (
    <span className="studio-im-pending-dots" aria-hidden>
      <span />
      <span />
      <span />
    </span>
  )
}

function prefersReducedLiveMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function ProcessLiveLine({
  text,
  announce = true,
  tip = false,
  pending = true,
}: {
  text: string
  announce?: boolean
  tip?: boolean
  pending?: boolean
}) {
  const tr = useT()
  const liveRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLSpanElement>(null)
  const dotsRef = useRef<HTMLSpanElement>(null)
  const markRef = useRef<HTMLSpanElement>(null)
  const prevTextRef = useRef(text)
  const [shown, setShown] = useState(text)
  const [outgoing, setOutgoing] = useState<string | null>(null)
  const [overflow, setOverflow] = useState(false)
  const [marqueeSec, setMarqueeSec] = useState(6)
  const overflowRef = useRef(overflow)
  const marqueeSecRef = useRef(marqueeSec)

  useLayoutEffect(() => {
    const prev = prevTextRef.current
    if (prev === text) return
    const roll =
      !prefersReducedLiveMotion() && isLiveLineReplace(prev, text)
    setOutgoing(roll ? prev : null)
    setShown(text)
    prevTextRef.current = text
  }, [text])

  useEffect(() => {
    if (!outgoing) return
    const id = window.setTimeout(() => setOutgoing(null), LIVE_LINE_ROLL_MS)
    return () => window.clearTimeout(id)
  }, [outgoing])

  useLayoutEffect(() => {
    const live = liveRef.current
    const measure = measureRef.current
    const dots = dotsRef.current
    const mark = markRef.current
    if (!live || !measure) return
    const apply = () => {
      const width = measure.scrollWidth
      const gap = Number.parseFloat(getComputedStyle(live).columnGap) || 8
      const markWidth = tip ? (mark?.getBoundingClientRect().width ?? 0) : 0
      const extra =
        (dots?.getBoundingClientRect().width ?? 0) +
        markWidth +
        gap * (tip ? 2 : 1)
      const available = Math.max(0, live.clientWidth - extra)
      const nextOverflow = liveLineNeedsMarquee(
        width,
        available,
        overflowRef.current,
      )
      const nextSec = liveLineMarqueeDurationSec(width)
      ideaFreezeNoteApply({
        width,
        available,
        overflow: overflowRef.current,
        nextOverflow,
      })
      if (overflowRef.current !== nextOverflow) {
        overflowRef.current = nextOverflow
        setOverflow(nextOverflow)
      }
      if (marqueeSecRef.current !== nextSec) {
        marqueeSecRef.current = nextSec
        setMarqueeSec(nextSec)
      }
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(measure)
    if (mark) ro.observe(mark)
    return () => ro.disconnect()
  }, [shown, tip, pending])

  return (
    <div
      ref={liveRef}
      className={`studio-im-live${overflow ? ' is-overflow' : ''}${
        tip ? ' is-tip' : ''
      }`}
      aria-live={announce ? 'polite' : 'off'}
      aria-atomic="true"
    >
      {tip ? (
        <span ref={markRef} className="studio-im-live-tip-mark" aria-hidden>
          {tr('studio.hud.wait.tipLabel')}
        </span>
      ) : null}
      <div className="studio-im-live-clip">
        <span ref={measureRef} className="studio-im-live-measure" aria-hidden>
          {shown}
        </span>
        <div className="studio-im-live-viewport">
          <div
            className={`studio-im-live-roll${outgoing ? ' is-rolling' : ''}`}
            style={
              outgoing
                ? { animationDuration: `${LIVE_LINE_ROLL_MS}ms` }
                : undefined
            }
          >
            {outgoing ? (
              <div className="studio-im-live-line" aria-hidden>
                <span className="studio-im-live-text">{outgoing}</span>
              </div>
            ) : null}
            <div className="studio-im-live-line">
              <div
                className="studio-im-live-marquee"
                style={
                  overflow
                    ? { animationDuration: `${marqueeSec}s` }
                    : undefined
                }
              >
                <span className="studio-im-live-copy">
                  <span className="studio-im-live-text">{shown}</span>
                </span>
                {overflow ? (
                  <span className="studio-im-live-copy" aria-hidden>
                    <span className="studio-im-live-text">{shown}</span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
      {pending ? (
        <span ref={dotsRef}>
          <PendingDots />
        </span>
      ) : null}
    </div>
  )
}

export function ProcessOpenIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6" />
      <path d="m21 3-9 9" />
      <path d="M15 3h6v6" />
    </svg>
  )
}

function useProcessWaitTip(active: boolean): string {
  const tr = useT()
  const count = PROCESS_WAIT_TIP_KEYS.length
  const [index, setIndex] = useState(() =>
    count > 0 ? Math.floor(Math.random() * count) : 0,
  )
  useEffect(() => {
    if (!active || count <= 1) return
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % count)
    }, LIVE_WAIT_TIP_MS)
    return () => window.clearInterval(id)
  }, [active, count])
  const key = PROCESS_WAIT_TIP_KEYS[index] ?? PROCESS_WAIT_TIP_KEYS[0]
  return key ? tr(key) : ''
}

function useProcessRunningText(lastLine: string): {
  runningText: string
  waitText: string
  rawRunning: string
  waitFiller: boolean
} {
  const tr = useT()
  const { liveLine, liveKind } = useStudioLlmLive()
  const waitText = tr('studio.hud.plain.thinking')
  const activity = processLiveActivityKey(lastLine, liveLine, liveKind, waitText)
  const [stalled, setStalled] = useState(false)
  useEffect(() => {
    setStalled(false)
    const id = window.setTimeout(() => setStalled(true), LIVE_WAIT_STALL_MS)
    return () => window.clearTimeout(id)
  }, [activity])
  const rawRunning = processStalledRunningLiveText({
    lastLine,
    liveLine,
    liveKind,
    waitText,
    stalled,
  })
  const waitFiller = processWaitFillerActive(rawRunning, waitText)
  const tip = useProcessWaitTip(waitFiller)
  const displayed = processDisplayedLiveText(rawRunning, waitText, tip)
  return {
    waitText,
    rawRunning,
    waitFiller,
    runningText: speakForLive(displayed, tr),
  }
}

export function ProcessRunningLive({ lastLine }: { lastLine: string }) {
  const { runningText, waitFiller } = useProcessRunningText(lastLine)
  return <ProcessLiveLine text={runningText} announce={!waitFiller} />
}

export function ProcessRunningStack({
  lastLine,
  statusLabel,
  allowLead,
}: {
  lastLine: string
  statusLabel: string
  allowLead: boolean
}) {
  const { runningText, waitText, rawRunning, waitFiller } =
    useProcessRunningText(lastLine)
  const showLead = processWaitLeadVisible(rawRunning, waitText, allowLead)
  const leadLabel = processWaitLeadLabel(rawRunning, waitText, statusLabel)
  return (
    <span className="studio-im-process-stack">
      {showLead ? (
        <span className="studio-im-process-lead">{leadLabel}</span>
      ) : null}
      <ProcessLiveLine text={runningText} announce={!waitFiller} />
    </span>
  )
}

export function ProcessModalLiveTail({ lastLine }: { lastLine: string }) {
  return <ProcessRunningLive lastLine={lastLine} />
}
