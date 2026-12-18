import type { AgentLocale } from '../agentLocale.ts'

const TOOL_NAME_RE =
  /\b(check_preview|write_file|edit_file|set_meta|finish|ask_user|interact_preview)\b/
const FILE_EXT_RE = /\.(js|html|css|json|mjs|ts|tsx)\b/i

export const FINISH_NEXT_STEPS_MAX = 3

/**
 * One line of the follow-up chip on a narrow phone sheet.
 * The row is the full sheet (`min(40rem, 100%)` only caps wider windows).
 * Insets match `.is-above-composer` (16px) and `.host-voice-chat-empty-chip` (14px).
 * Font is 0.9rem. A CJK glyph is one em; a Latin glyph is about half.
 */
export const NEXT_STEP_CHIP_SHEET_PX = 320
export const NEXT_STEP_CHIP_ROW_PAD_PX = 16
export const NEXT_STEP_CHIP_PAD_PX = 14
export const NEXT_STEP_CHIP_FONT_REM = 0.9

const nextStepChipTextPx =
  NEXT_STEP_CHIP_SHEET_PX - NEXT_STEP_CHIP_ROW_PAD_PX * 2 - NEXT_STEP_CHIP_PAD_PX * 2
const nextStepChipFontPx = NEXT_STEP_CHIP_FONT_REM * 16

/** Glyphs that fit on that line before the chip draws an ellipsis. */
export const FINISH_NEXT_STEP_DISPLAY_ZH = Math.floor(nextStepChipTextPx / nextStepChipFontPx)
export const FINISH_NEXT_STEP_DISPLAY_EN = Math.floor(
  nextStepChipTextPx / (nextStepChipFontPx * 0.5),
)

/** Told to the model. A little under the line, so a normal suggestion fits. */
export const FINISH_NEXT_STEP_ASK_ZH = FINISH_NEXT_STEP_DISPLAY_ZH - 2
export const FINISH_NEXT_STEP_ASK_EN = FINISH_NEXT_STEP_DISPLAY_EN - 4

export function finishNextStepContainsFilePath(text: string): boolean {
  return FILE_EXT_RE.test(text.trim())
}

export function finishNextStepContainsToolName(text: string): boolean {
  return TOOL_NAME_RE.test(text.trim())
}

/** Shared with ask_user option hygiene (tool names / file paths). */
export function finishNextStepContainsToolOrPath(text: string): boolean {
  const blob = text.trim()
  if (!blob) return false
  if (finishNextStepContainsToolName(blob)) return true
  if (finishNextStepContainsFilePath(blob)) return true
  return false
}

/**
 * Model-authored follow-up chips after a normal finish().
 * Empty / invalid → undefined (no host fallback).
 * A sentence longer than the chip line is kept; the chip ellipsizes it.
 */
export function normalizeFinishNextSteps(
  raw: unknown,
  opts?: { summary?: string; locale?: AgentLocale },
): string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const summary = opts?.summary?.trim() || ''
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (out.length >= FINISH_NEXT_STEPS_MAX) break
    const step = String(item ?? '').trim()
    if (!step) continue
    if (summary && step === summary) continue
    if (finishNextStepContainsToolOrPath(step)) continue
    const key = step.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(step)
  }
  return out.length ? out : undefined
}