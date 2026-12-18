import {
  FINISH_NEXT_STEP_DISPLAY_EN,
  FINISH_NEXT_STEP_DISPLAY_ZH,
} from '../agent/tools/finishNextSteps.ts'
import { CATALOGS } from '../i18n/catalog.ts'
import { interpolate } from '../i18n/interpolate.ts'
import { DIRECTION_NODES } from './directionTaxonomy/catalog.data.ts'

const LEGACY_ZH_PREFIX = '往'
const LEGACY_ZH_SUFFIX = '方向改'
const LEGACY_EN_PREFIX = 'Toward '

const legacyZh = new Set(
  (DIRECTION_NODES as { labelZh: string }[]).map((node) => node.labelZh),
)
const legacyEn = new Set(
  (DIRECTION_NODES as { labelEn: string }[]).map((node) => node.labelEn),
)

/** Chip sentence. The stored value is the theme word, not this sentence. */
export function directionChipLabel(locale: 'zh-CN' | 'en', label: string): string {
  const word = label.trim()
  if (!word) return ''
  const template = CATALOGS[locale]['studio.createIm.directionChip']
  if (!template) return ''
  return interpolate(template, { label: word })
}

export function directionChipFits(locale: 'zh-CN' | 'en', label: string): boolean {
  const chip = directionChipLabel(locale, label)
  if (!chip) return false
  const limit =
    locale === 'en' ? FINISH_NEXT_STEP_DISPLAY_EN : FINISH_NEXT_STEP_DISPLAY_ZH
  return chip.length <= limit
}

/**
 * Cards saved before `directionOffer` stored the chip sentence itself
 * (`往露营方向改` / `Toward Camping`). Only an exact catalog word counts.
 */
export function legacyDirectionLabel(step: string): string | null {
  const trimmed = step.trim()
  if (!trimmed) return null
  if (trimmed.startsWith(LEGACY_ZH_PREFIX) && trimmed.endsWith(LEGACY_ZH_SUFFIX)) {
    const label = trimmed
      .slice(LEGACY_ZH_PREFIX.length, trimmed.length - LEGACY_ZH_SUFFIX.length)
      .trim()
    return label && legacyZh.has(label) ? label : null
  }
  if (trimmed.toLowerCase().startsWith(LEGACY_EN_PREFIX.toLowerCase())) {
    const label = trimmed.slice(LEGACY_EN_PREFIX.length).trim()
    return label && legacyEn.has(label) ? label : null
  }
  return null
}

export type DirectionOfferCarrier = {
  directionOffer?: string
  nextSteps?: string[]
}

export function directionOfferLabel(message: DirectionOfferCarrier): string {
  const stored = message.directionOffer?.trim() ?? ''
  if (stored) return stored
  for (const step of message.nextSteps ?? []) {
    const legacy = legacyDirectionLabel(step)
    if (legacy) return legacy
  }
  return ''
}

export function nextStepsWithoutLegacyDirection(steps: string[] | undefined): string[] {
  return (steps ?? []).filter((step) => !legacyDirectionLabel(step))
}

/** Move a saved chip sentence onto `directionOffer` and drop it from next steps. */
export function adoptLegacyDirectionOffer<T extends DirectionOfferCarrier>(
  message: T,
): T | null {
  const steps = message.nextSteps ?? []
  const legacySteps = steps.filter((step) => legacyDirectionLabel(step))
  if (!legacySteps.length) return null
  const stored = message.directionOffer?.trim() ?? ''
  const label = stored || legacyDirectionLabel(legacySteps[0]!) || ''
  if (!label) return null
  const cleaned = steps.filter((step) => !legacyDirectionLabel(step))
  return {
    ...message,
    directionOffer: label,
    nextSteps: cleaned.length ? cleaned : undefined,
  }
}
