import { hostStorageGet, hostStorageSet } from '../../hostStorage.ts'
import { OnDeviceImageError } from './inferErrors.ts'

export const ONDEVICE_IMAGE_GEN_STEPS_MIN = 1
export const ONDEVICE_IMAGE_GEN_STEPS_MAX = 20
export const ONDEVICE_IMAGE_GEN_STEPS_DEFAULT = 4
export const ONDEVICE_IMAGE_GEN_CFG_MIN = 0
export const ONDEVICE_IMAGE_GEN_CFG_MAX = 8
export const ONDEVICE_IMAGE_GEN_CFG_DEFAULT = 1
export const ONDEVICE_IMAGE_GEN_SEED_RANDOM = -1
export const ONDEVICE_IMAGE_ALLOWED_SIZES = [512, 768] as const

const STORAGE_KEY = 'sepzok.image.ondevice.genParams.v1'

export type OnDeviceImageGenDraft = {
  prompt: string
  negativePrompt: string
  steps: number
  cfg: number
  seed: number
  size: number
}

export function normalizeOnDeviceImageSize(size: unknown): number {
  const n = typeof size === 'number' ? size : Number(size)
  if (!Number.isFinite(n)) return 512
  const rounded = Math.round(n)
  if (!(ONDEVICE_IMAGE_ALLOWED_SIZES as readonly number[]).includes(rounded)) {
    throw new OnDeviceImageError('出图尺寸只支持 512 或 768。', 'size_unsupported')
  }
  return rounded
}

export function normalizeOnDeviceImageSteps(steps: unknown): number {
  if (steps == null || steps === '') return ONDEVICE_IMAGE_GEN_STEPS_DEFAULT
  const n = typeof steps === 'number' ? steps : Number(steps)
  if (!Number.isFinite(n)) {
    throw new OnDeviceImageError('出图步数只支持 1 到 20。', 'steps_unsupported')
  }
  const rounded = Math.round(n)
  if (rounded < ONDEVICE_IMAGE_GEN_STEPS_MIN || rounded > ONDEVICE_IMAGE_GEN_STEPS_MAX) {
    throw new OnDeviceImageError('出图步数只支持 1 到 20。', 'steps_unsupported')
  }
  return rounded
}

export function normalizeOnDeviceImageCfg(cfg: unknown): number {
  if (cfg == null || cfg === '') return ONDEVICE_IMAGE_GEN_CFG_DEFAULT
  const n = typeof cfg === 'number' ? cfg : Number(cfg)
  if (!Number.isFinite(n)) {
    throw new OnDeviceImageError('引导系数只支持 0 到 8。', 'cfg_unsupported')
  }
  const snapped = Math.round(n * 2) / 2
  if (snapped < ONDEVICE_IMAGE_GEN_CFG_MIN || snapped > ONDEVICE_IMAGE_GEN_CFG_MAX) {
    throw new OnDeviceImageError('引导系数只支持 0 到 8。', 'cfg_unsupported')
  }
  return snapped
}

export function normalizeOnDeviceImageSeed(seed: unknown): number {
  if (seed == null || seed === '') return ONDEVICE_IMAGE_GEN_SEED_RANDOM
  const n = typeof seed === 'number' ? seed : Number(seed)
  if (!Number.isFinite(n)) {
    throw new OnDeviceImageError('种子无效。', 'seed_unsupported')
  }
  const rounded = Math.trunc(n)
  if (rounded < ONDEVICE_IMAGE_GEN_SEED_RANDOM) {
    throw new OnDeviceImageError('种子无效。', 'seed_unsupported')
  }
  return rounded
}

export function normalizeOnDeviceImageNegative(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function defaultOnDeviceImageGenDraft(): OnDeviceImageGenDraft {
  return {
    prompt: '',
    negativePrompt: '',
    steps: ONDEVICE_IMAGE_GEN_STEPS_DEFAULT,
    cfg: ONDEVICE_IMAGE_GEN_CFG_DEFAULT,
    seed: ONDEVICE_IMAGE_GEN_SEED_RANDOM,
    size: 512,
  }
}

export function loadOnDeviceImageGenDraft(): OnDeviceImageGenDraft {
  const fallback = defaultOnDeviceImageGenDraft()
  try {
    const raw = hostStorageGet(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<OnDeviceImageGenDraft>
    if (!parsed || typeof parsed !== 'object') return fallback
    return {
      prompt: typeof parsed.prompt === 'string' ? parsed.prompt : '',
      negativePrompt:
        typeof parsed.negativePrompt === 'string' ? parsed.negativePrompt : '',
      steps: normalizeOnDeviceImageSteps(parsed.steps ?? fallback.steps),
      cfg: normalizeOnDeviceImageCfg(parsed.cfg ?? fallback.cfg),
      seed: normalizeOnDeviceImageSeed(parsed.seed ?? fallback.seed),
      size: normalizeOnDeviceImageSize(parsed.size ?? fallback.size),
    }
  } catch {
    return fallback
  }
}

export function saveOnDeviceImageGenDraft(
  draft: OnDeviceImageGenDraft,
): OnDeviceImageGenDraft {
  const next: OnDeviceImageGenDraft = {
    prompt: draft.prompt,
    negativePrompt: draft.negativePrompt,
    steps: normalizeOnDeviceImageSteps(draft.steps),
    cfg: normalizeOnDeviceImageCfg(draft.cfg),
    seed: normalizeOnDeviceImageSeed(draft.seed),
    size: normalizeOnDeviceImageSize(draft.size),
  }
  hostStorageSet(STORAGE_KEY, JSON.stringify(next))
  return next
}
