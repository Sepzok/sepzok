import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { CreatePlan } from '../../lib/studio/createPlan.ts'
import {
  createPlanChapters,
  createPlanGoalLead,
  planChapterIndexForItemId,
  planChapterIndexForVisibleCount,
  planChaptersLineCount,
  SHOWCASE_PLAN_LINE_MS,
} from '../../lib/studio/companionShowcase.ts'
import {
  createPlanQuoteMatches,
  type CreatePlanQuote,
} from '../../lib/studio/createPlanQuote.ts'
import {
  planChapterLineIsActive,
  planItemWorkActiveLabels,
  planItemWorkFocus,
} from '../../lib/studio/planItemLive.ts'
import { displayPlanGroup } from '../../lib/studio/createPlanTypes.ts'
import { useT } from '../../lib/i18n/react'

/**
 * Corp「说得出，造得出」think panel, one plan region (chapter) at a time.
 * Chapter chips switch immersion; reveal / quote / busy work follow the
 * active chapter. The logo lives in the plan's making line (CreatePlanPin).
 */
export function CreatePlanChaptersView({
  plan,
  reveal = true,
  thinking = false,
  busy = false,
  onQuote,
  quote = null,
}: {
  plan: CreatePlan | null | undefined
  reveal?: boolean
  thinking?: boolean
  /** Agent making — host live stream under the current chapter line. */
  busy?: boolean
  onQuote?: (next: CreatePlanQuote) => void
  quote?: CreatePlanQuote | null
}) {
  const tr = useT()
  const features = tr('studio.createPlan.featuresGroup')
  const chapters = useMemo(() => createPlanChapters(plan).map(group =>
    displayPlanGroup(group, features),
  ), [
    features,
    plan?.revision,
    plan?.updatedAt,
    plan?.goal,
    plan?.groups,
    plan?.items,
  ])
  const goal = useMemo(() => createPlanGoalLead(plan, chapters), [plan, chapters])
  const workFocus = planItemWorkFocus(plan, Boolean(busy))
  const activeLabels = planItemWorkActiveLabels(plan, workFocus)
  const quoteable = Boolean(onQuote)
  const total = planChaptersLineCount(chapters)
  const [visibleCount, setVisibleCount] = useState(reveal ? 0 : total)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [scrollHint, setScrollHint] = useState(false)
  const signature = useMemo(
    () =>
      chapters
        .map(
          (chapter) =>
            `${chapter.id}:${chapter.lines.map((line) => line.label).join('\n')}`,
        )
        .join('\n\n'),
    [chapters],
  )

  const lineOffsets = useMemo(() => {
    const starts: number[] = []
    let offset = 0
    for (const chapter of chapters) {
      starts.push(offset)
      offset += chapter.lines.length
    }
    return starts
  }, [chapters])

  useEffect(() => {
    if (!reveal) {
      setVisibleCount(total)
      return
    }
    setVisibleCount(0)
    if (total === 0) return
    let cancelled = false
    let i = 0
    let timer = 0
    const tick = () => {
      if (cancelled) return
      i += 1
      setVisibleCount(i)
      if (i >= total) return
      timer = window.setTimeout(tick, SHOWCASE_PLAN_LINE_MS)
    }
    timer = window.setTimeout(tick, SHOWCASE_PLAN_LINE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [reveal, signature, total])

  useEffect(() => {
    if (chapters.length === 0) {
      setActiveIndex(0)
      return
    }
    setActiveIndex((current) =>
      Math.min(Math.max(0, current), chapters.length - 1),
    )
  }, [chapters.length, signature])

  useEffect(() => {
    if (!reveal || chapters.length < 2) return
    setActiveIndex(planChapterIndexForVisibleCount(chapters, visibleCount))
  }, [reveal, visibleCount, signature, chapters])

  useEffect(() => {
    if (!quote || quote.source !== 'plan') return
    const target = quote.target
    if (target.kind !== 'item') return
    const index = chapters.findIndex((chapter) => chapter.id === target.groupId)
    if (index >= 0) setActiveIndex(index)
  }, [quote, signature, chapters])

  useEffect(() => {
    if (!busy || workFocus.activeIds.length === 0 || chapters.length < 2) {
      return
    }
    const index = planChapterIndexForItemId(
      chapters,
      workFocus.activeIds[0] ?? '',
    )
    if (index >= 0) setActiveIndex(index)
  }, [busy, workFocus.activeIds, signature, chapters])

  useEffect(() => {
    const root = rootRef.current
    if (!root) {
      setScrollHint(false)
      return
    }
    const update = () => {
      const canScroll = root.scrollHeight > root.clientHeight + 4
      const atBottom =
        root.scrollTop + root.clientHeight >= root.scrollHeight - 12
      setScrollHint(canScroll && !atBottom)
    }
    update()
    root.addEventListener('scroll', update, { passive: true })
    const ro =
      typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    ro?.observe(root)
    return () => {
      root.removeEventListener('scroll', update)
      ro?.disconnect()
    }
  }, [activeIndex, signature, visibleCount])

  if (chapters.length === 0) {
    return (
      <p className="studio-create-page-empty" data-testid="create-plan-chapters-empty">
        {tr('studio.createPlan.empty')}
      </p>
    )
  }

  const safeIndex = Math.min(activeIndex, chapters.length - 1)
  const chapter = chapters[safeIndex]!
  const start = lineOffsets[safeIndex] ?? 0
  const hasNextChapter = safeIndex < chapters.length - 1
  const showNext = hasNextChapter

  return (
    <div
      className={
        scrollHint || showNext
          ? 'studio-plan-chapters-wrap has-more-below'
          : 'studio-plan-chapters-wrap'
      }
    >
      {chapters.length >= 2 ? (
        <div
          className="studio-plan-chapter-nav"
          role="tablist"
          aria-label={tr('studio.createPlan.chapterNav')}
          data-testid="create-plan-chapter-nav"
        >
          {chapters.map((row, index) => (
            <button
              key={row.id}
              type="button"
              role="tab"
              className={
                index === safeIndex
                  ? 'studio-plan-chapter-tab is-active'
                  : 'studio-plan-chapter-tab'
              }
              aria-selected={index === safeIndex}
              data-testid="create-plan-chapter-tab"
              data-chapter-id={row.id}
              onClick={() => setActiveIndex(index)}
            >
              {row.title || tr('studio.createPlan.chapterUntitled')}
            </button>
          ))}
        </div>
      ) : null}
      <div
        ref={rootRef}
        className="studio-plan-chapters is-immersive"
        data-testid="create-plan-chapters"
        data-reveal={reveal ? '1' : '0'}
        data-chapter-index={safeIndex}
      >
        <section
          key={chapter.id}
          className="studio-plan-chapter"
          data-testid="create-plan-chapter"
          data-chapter-id={chapter.id}
        >
          <header className="studio-plan-chapter-head">
            <b className="studio-plan-chapter-title">{chapter.title}</b>
            {safeIndex === 0 && thinking ? (
              <span
                className="studio-plan-chapter-status"
                data-testid="create-plan-thinking"
              >
                {tr('studio.createPlan.thinking')}
              </span>
            ) : null}
          </header>
          {safeIndex === 0 && goal ? (
            <p className="studio-plan-chapter-goal">{goal}</p>
          ) : null}
          <ul className="studio-plan-chapter-lines">
            {chapter.lines.map((line, index) => {
              const revealed = start + index < visibleCount
              const label = line.label
              const active = planChapterLineIsActive(label, activeLabels)
              const pulseIndex = active
                ? activeLabels.findIndex(
                    (row) => row.trim() === label.trim(),
                  )
                : -1
              const pulseStyle: CSSProperties | undefined =
                active && pulseIndex >= 0
                  ? ({ ['--plan-pulse-i']: pulseIndex } as CSSProperties)
                  : undefined
              const target = {
                kind: 'item' as const,
                groupId: chapter.id,
                itemId: line.itemId,
                index: line.index,
                groupTitle: chapter.title,
              }
              const selected =
                quoteable && createPlanQuoteMatches(quote, 'plan', target)
              const canQuote = quoteable && revealed
              return (
                <li
                  key={`${line.itemId}:${index}:${label}`}
                  className={[
                    revealed ? 'on' : '',
                    active ? 'is-active' : '',
                    selected ? 'is-selected' : '',
                    canQuote ? 'is-quoteable' : '',
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined}
                  data-line-index={start + index}
                  data-item-id={line.itemId}
                  data-testid="create-plan-chapter-line"
                  aria-current={active ? 'step' : undefined}
                  style={pulseStyle}
                >
                  {canQuote ? (
                    <button
                      type="button"
                      className="studio-plan-chapter-line-label"
                      data-testid="create-plan-chapter-line-quote"
                      onClick={() =>
                        onQuote?.({
                          source: 'plan',
                          label,
                          target,
                        })
                      }
                    >
                      {label}
                    </button>
                  ) : (
                    <span className="studio-plan-chapter-line-label">
                      {label}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      </div>
      {showNext ? (
        <button
          type="button"
          className="studio-plan-chapter-next"
          data-testid="create-plan-next-chapter"
          aria-label={tr('studio.createPlan.nextChapter')}
          onClick={() => setActiveIndex((current) => current + 1)}
        >
          <span className="studio-plan-chapter-next-chevron" aria-hidden>
            <svg
              className="studio-plan-chapter-next-chevron-mark"
              viewBox="0 0 24 24"
              focusable="false"
            >
              <path
                d="M6 9l6 6 6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
      ) : null}
    </div>
  )
}
