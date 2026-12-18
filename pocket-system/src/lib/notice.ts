/** In-flow host notice. Occupies document flow (unlike {@link HostToast}). */

export const NOTICE_CLASS = 'notice'

export const NOTICE_TONE_CLASS = {
  neutral: '',
  ok: 'is-ok',
  warn: 'is-warn',
  error: 'is-error',
} as const

export const NOTICE_LAYOUT_CLASS = {
  /** Bordered inset block (legacy `.banner`). */
  inset: '',
  /** Full-width strip, typically under chrome / above a runner. */
  bar: 'notice--bar',
  /** Absolutely positioned strip over a relative shell. */
  overlay: 'notice--overlay',
  /** Titled block that asks the user to act (legal reconsent, etc.). */
  callout: 'notice--callout',
} as const

export type NoticeTone = keyof typeof NOTICE_TONE_CLASS
export type NoticeLayout = keyof typeof NOTICE_LAYOUT_CLASS

/**
 * Host information surfaces — pick one, do not invent a fourth:
 *
 * 1. **Notice** (this module) — embedded, in-flow. Default stays until the
 *    condition clears. Pass `onDismiss` only when the user may hide it.
 * 2. **Toast** (`HostToast`) — floating, no document flow, auto-dismiss,
 *    not manually closable.
 * 3. **Callout** (`layout: 'callout'`) — embedded titled block for a required
 *    action. Does not auto-dismiss.
 *
 * Not this family: `field-hint` / `field-error`, CallAlertHost, screenshot
 * feedback chip, Studio HUD background tip, light-app preset toasts.
 */
export function noticeClassName(opts: {
  tone?: NoticeTone
  layout?: NoticeLayout
  /** Opt-in. Only for long-scrolling transcripts, not short forms. */
  sticky?: boolean
  compact?: boolean
  flush?: boolean
  className?: string
} = {}): string {
  const tone = opts.tone ?? 'neutral'
  const layout = opts.layout ?? 'inset'
  return [
    NOTICE_CLASS,
    NOTICE_TONE_CLASS[tone],
    NOTICE_LAYOUT_CLASS[layout],
    opts.sticky ? 'notice--sticky' : '',
    opts.compact ? 'notice--compact' : '',
    opts.flush ? 'notice--flush' : '',
    opts.className ?? '',
  ]
    .filter(Boolean)
    .join(' ')
}
