import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { pushOverlayBack } from '../../lib/overlayBack.ts'
import './context-sheet.css'

export type ContextSheetShellProps = {
  /** Accessible name for the sheet dialog. */
  label: string
  /** Optional title shown in the head row (left of segment / close). */
  title?: ReactNode
  /** Main content for the active peer page. */
  children: ReactNode
  /** Sticky foot (composer / confirm). Measured into --context-sheet-foot. */
  foot?: ReactNode
  /** Extra trail controls in the head (before close). */
  headTrail?: ReactNode
  onDismiss: () => void
  /** Close control label (must be product copy from caller). */
  dismissLabel: string
  /** Optional class on the panel (e.g. host vs library). */
  panelClassName?: string
  testId?: string
}

/**
 * Single-layer bottom sheet over a live scene. Scrim + panel; one content
 * face at a time. Peer switching belongs in the foot, not head segments.
 * Portals to document.body so position:fixed is not trapped by shell-pager
 * (or other) transform ancestors — same escape hatch as HostModalBackdrop.
 */
export function ContextSheetShell({
  label,
  title,
  children,
  foot,
  headTrail,
  onDismiss,
  dismissLabel,
  panelClassName,
  testId = 'context-sheet',
}: ContextSheetShellProps) {
  const headRef = useRef<HTMLDivElement | null>(null)
  const footRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  // System back / edge swipe must close the sheet, not exit the host.
  // Shared here so CompanionFaceSheet (AI organize) and host chat both register.
  useEffect(
    () =>
      pushOverlayBack(() => {
        onDismissRef.current()
        return true
      }, testId),
    [testId],
  )

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const apply = () => {
      const headH = headRef.current?.offsetHeight ?? 0
      const footH = footRef.current?.offsetHeight ?? 0
      panel.style.setProperty('--context-sheet-head', `${headH}px`)
      panel.style.setProperty('--context-sheet-foot', `${footH}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    if (headRef.current) ro.observe(headRef.current)
    if (footRef.current) ro.observe(footRef.current)
    return () => ro.disconnect()
  }, [Boolean(foot), title])

  const panelStyle = {
    ['--context-sheet-head' as string]: '0px',
    ['--context-sheet-foot' as string]: '0px',
  } as CSSProperties

  return createPortal(
    <div
      className="context-sheet-backdrop"
      role="presentation"
      data-testid={`${testId}-backdrop`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss()
      }}
    >
      <div
        ref={panelRef}
        className={
          panelClassName
            ? `context-sheet-panel ${panelClassName}`
            : 'context-sheet-panel'
        }
        role="dialog"
        aria-modal="true"
        aria-label={typeof label === 'string' ? label : undefined}
        data-testid={testId}
        style={panelStyle}
      >
        <div ref={headRef} className="context-sheet-head">
          <div className="context-sheet-head-main">
            {title != null ? (
              <div className="context-sheet-title">{title}</div>
            ) : null}
          </div>
          <div className="context-sheet-head-trail">
            {headTrail}
            <button
              type="button"
              className="context-sheet-dismiss"
              data-testid={`${testId}-dismiss`}
              onClick={onDismiss}
            >
              {dismissLabel}
            </button>
          </div>
        </div>
        <div className="context-sheet-body" data-testid={`${testId}-body`}>
          {children}
        </div>
        {foot != null ? (
          <div ref={footRef} className="context-sheet-foot" data-testid={`${testId}-foot`}>
            {foot}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}