import { withGuideConstraint } from '../createGuide/guideConstraints.ts'
import { studioSendKind, type StudioSendKind } from './sendKind.ts'

/** Transcript / ask fallback when the user only attached images. */
export const STUDIO_IMAGE_ONLY_FALLBACK = '（见附图）'
export const STUDIO_IMAGE_ONLY_FALLBACK_EN = '(see attached image)'

export function studioImageOnlyFallback(locale: 'zh-CN' | 'en'): string {
  return locale === 'en' ? STUDIO_IMAGE_ONLY_FALLBACK_EN : STUDIO_IMAGE_ONLY_FALLBACK
}

export type StudioSendGuidePhase =
  | 'pickExample'
  | 'awaitSend'
  | 'awaitBuild'
  | 'suggestModify'
  | null

export type StudioSendPlan =
  | { kind: 'empty' }
  | {
      kind: StudioSendKind
      text: string
      display: string
      attachGuide: boolean
      agentUserPrompt: string
      phaseAtSend: StudioSendGuidePhase
    }

/** Pure send routing used by Studio composer / capture / guide. */
export function planStudioSend(input: {
  raw: string
  imageCount: number
  locale?: 'zh-CN' | 'en'
  skipCustomWrap?: boolean
  asModify?: boolean
  pickerCustomActive: boolean
  hasUserMessages: boolean
  allowHeavy: boolean
  createGuidePhase: StudioSendGuidePhase
  awaitingUser: boolean
  hasPendingAsk: boolean
  hasPendingContinue: boolean
  /** Start-making only: attach the light-app build tail. */
  forceAttachGuide?: boolean
  /** Idea prompts: never attach the light-app build tail. */
  skipGuide?: boolean
}): StudioSendPlan {
  const raw = input.raw.trim()
  const text = raw
  if (!text && input.imageCount === 0) return { kind: 'empty' }

  const kind = studioSendKind({
    asModify: input.asModify,
    awaitingAsk: Boolean(input.hasPendingAsk),
  })
  const locale = input.locale ?? 'zh-CN'
  const display = text || studioImageOnlyFallback(locale)
  const attachGuide = !input.skipGuide && Boolean(input.forceAttachGuide)
  const agentUserPrompt = attachGuide
    ? withGuideConstraint(display, {
        allowHeavy: input.allowHeavy,
        locale,
      })
    : display
  return {
    kind,
    text,
    display,
    attachGuide,
    agentUserPrompt,
    phaseAtSend: input.createGuidePhase,
  }
}

/** Only a blank draft with no images is dropped. Busy / error / overlays never veto. */
export function shouldIgnoreStudioSend(
  plan: StudioSendPlan,
): plan is { kind: 'empty' } {
  return plan.kind === 'empty'
}
