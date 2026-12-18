/** Create-guide Agent constraint tails — no direction taxonomy catalog. */

import { GUIDE_TAILS_EN } from '../agent/constraints/constraintCopy.en.ts'
import { getBuiltinConstraintPack } from '../agent/constraints/index.ts'

/** Shared tail constraint appended / included in every prompt (from constraint pack). */
export const LIGHT_APP_CONSTRAINT =
  getBuiltinConstraintPack().guideTails.light

/** Used for custom goals / 3D chips when Studio allowHeavyProjects is on. */
export const HEAVY_APP_CONSTRAINT =
  getBuiltinConstraintPack().guideTails.heavy

function guideLocale(opts?: { locale?: 'zh-CN' | 'en' }): 'zh-CN' | 'en' {
  return opts?.locale === 'en' ? 'en' : 'zh-CN'
}

/** Constraint pack guideTail for light or heavy create-guide sends. */
export function guideConstraintTail(opts?: {
  allowHeavy?: boolean
  locale?: 'zh-CN' | 'en'
}): string {
  const en = guideLocale(opts) === 'en'
  if (opts?.allowHeavy === true) {
    return en ? GUIDE_TAILS_EN.heavy : HEAVY_APP_CONSTRAINT
  }
  return en ? GUIDE_TAILS_EN.light : LIGHT_APP_CONSTRAINT
}

/**
 * Append create-guide constraint tail for the Agent only.
 * Composer / transcript keep the natural-language `goal`.
 */
export function withGuideConstraint(
  goal: string,
  opts?: { allowHeavy?: boolean; locale?: 'zh-CN' | 'en' },
): string {
  const trimmed = goal.trim()
  if (!trimmed) {
    throw new Error('goal required')
  }
  const tail = guideConstraintTail(opts)
  if (
    trimmed.includes(LIGHT_APP_CONSTRAINT) ||
    trimmed.includes(HEAVY_APP_CONSTRAINT) ||
    trimmed.includes(GUIDE_TAILS_EN.light) ||
    trimmed.includes(GUIDE_TAILS_EN.heavy)
  ) {
    return trimmed
  }
  const en = guideLocale(opts) === 'en'
  const joiner = en
    ? /[.!?]\s*$/.test(trimmed)
      ? ' '
      : '. '
    : /[。.!！？?]\s*$/.test(trimmed)
      ? ''
      : '。'
  return `${trimmed}${joiner}${tail}`
}

/** MiniCPM / standalone HTML: drop the light-app skeleton tail before the model sees it. */
export function stripGuideConstraintTail(prompt: string): string {
  let text = String(prompt || '')
  const tails = [
    LIGHT_APP_CONSTRAINT,
    HEAVY_APP_CONSTRAINT,
    GUIDE_TAILS_EN.light,
    GUIDE_TAILS_EN.heavy,
  ]
  for (const tail of tails) {
    if (!tail || !text.includes(tail)) continue
    text = text.split(tail).join('')
  }
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}