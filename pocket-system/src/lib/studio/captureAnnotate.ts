/** Geometry helpers for Studio screenshot annotation. */

export interface CapturePoint {
  x: number
  y: number
}

export interface CaptureStroke {
  points: CapturePoint[]
}

export interface CaptureTextMark {
  x: number
  y: number
  text: string
}

export function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(1, Math.max(0, n))
}

export function imageContainRect(
  boxW: number,
  boxH: number,
  imgW: number,
  imgH: number,
): { x: number; y: number; w: number; h: number } {
  if (boxW <= 0 || boxH <= 0 || imgW <= 0 || imgH <= 0) {
    return { x: 0, y: 0, w: 0, h: 0 }
  }
  const scale = Math.min(boxW / imgW, boxH / imgH)
  const w = imgW * scale
  const h = imgH * scale
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h }
}

export function clientToNorm(
  clientX: number,
  clientY: number,
  box: { left: number; top: number },
  contain: { x: number; y: number; w: number; h: number },
): CapturePoint | null {
  if (contain.w <= 0 || contain.h <= 0) return null
  const lx = clientX - box.left - contain.x
  const ly = clientY - box.top - contain.y
  if (lx < 0 || ly < 0 || lx > contain.w || ly > contain.h) return null
  return { x: clamp01(lx / contain.w), y: clamp01(ly / contain.h) }
}

export function captureModifyNote(note: string, fallback: string): string {
  const trimmed = note.trim()
  return trimmed || fallback.trim()
}

export function hasCaptureMarks(
  strokes: readonly CaptureStroke[],
  texts: readonly CaptureTextMark[],
): boolean {
  return (
    texts.some((row) => row.text.trim().length > 0) ||
    strokes.some((row) => row.points.length >= 2)
  )
}

/** Overlay words that must appear verbatim in the agent user prompt. */
export const CAPTURE_OVERLAY_TEXT_HEADING_ZH = '图上写的字'
export const CAPTURE_OVERLAY_TEXT_HEADING_EN = 'Text on the screenshot'

/** Include typed overlay that the user has not yet placed. */
export function finalizeCaptureMarks(
  texts: readonly CaptureTextMark[],
  pending: CaptureTextMark | null,
): CaptureTextMark[] {
  const extra =
    pending && pending.text.trim()
      ? [{ ...pending, text: pending.text.trim() }]
      : []
  return [...texts, ...extra]
}

/**
 * Note sent to the model: composer text plus overlay words as text (not
 * pixels-only). Pen strokes stay on the attached JPEG.
 */
export function composeCaptureAgentNote(opts: {
  note: string
  fallback: string
  texts: readonly CaptureTextMark[]
  locale?: 'zh-CN' | 'en'
}): string {
  const base = captureModifyNote(opts.note, opts.fallback)
  const overlay = opts.texts.map((row) => row.text.trim()).filter(Boolean)
  if (!overlay.length) return base
  const heading =
    opts.locale === 'en'
      ? CAPTURE_OVERLAY_TEXT_HEADING_EN
      : CAPTURE_OVERLAY_TEXT_HEADING_ZH
  return `${base}\n\n${heading}：\n${overlay.map((row) => `- ${row}`).join('\n')}`
}
