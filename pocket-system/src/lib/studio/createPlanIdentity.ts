import type { AppIcon } from '../../types.ts'
import { hasAppIconId, isValidIconIdFormat } from '../appIcons/catalog.ts'
import { isKnownLucideId } from '../appIcons/lucideLocal.ts'
import { isSchemaEchoIconPaint } from '../appIcons/paintPresets.ts'
import type { CreatePlanItemStatus, CreatePlan } from './createPlanTypes.ts'
import { createPlanFeatureItems } from './createPlanTypes.ts'

export function createPlanEdition(plan: CreatePlan | null | undefined): number {
  const n = plan?.edition
  return typeof n === 'number' && n >= 1 ? Math.floor(n) : 1
}

/** Name / icon / description belong on edition 1. Later task plans are region todos. */
export function shouldShowCreatePlanMeta(
  plan: CreatePlan | null | undefined,
): boolean {
  return createPlanEdition(plan) <= 1
}

export function isCreatePlanEditionSealed(
  plan: CreatePlan | null | undefined,
): boolean {
  return Boolean(plan?.editionSealedAt)
}

export function createPlanNameStatus(
  plan: CreatePlan | null | undefined,
): CreatePlanItemStatus {
  return plan?.name?.trim() ? 'done' : 'todo'
}

export function createPlanDisplayName(
  plan: CreatePlan | null | undefined,
  appName?: string,
): string {
  return plan?.name?.trim() || appName?.trim() || ''
}

export function createPlanDisplayIcon(
  plan: CreatePlan | null | undefined,
  appIcon?: AppIcon | null,
): AppIcon | null {
  return plan?.icon || appIcon || null
}

const CREATE_PLAN_ICON_HEX = /^#[0-9a-fA-F]{6}$/

export function parseCreatePlanIconHex(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const value = raw.trim()
  return CREATE_PLAN_ICON_HEX.test(value) ? value : undefined
}

/** Catalog id plus both paint colors. Skip is not a valid create-plan icon. */
export function isCreatePlanIconReady(icon: AppIcon | null | undefined): boolean {
  return Boolean(
    icon?.id &&
      parseCreatePlanIconHex(icon.color) &&
      parseCreatePlanIconHex(icon.background),
  )
}

/** Stable key for a ready catalog icon; empty when not ready. */
export function createPlanIconPaintKey(
  icon: AppIcon | null | undefined,
): string {
  if (!isCreatePlanIconReady(icon)) return ''
  return `${icon!.id}\n${icon!.color}\n${icon!.background}`
}

/**
 * User this turn asked to change the launcher icon.
 * Broad on purpose: false positives only unlock; casual edits stay locked.
 */
export function userPromptAllowsIconChange(
  prompt: string | null | undefined,
): boolean {
  const text = typeof prompt === 'string' ? prompt.trim() : ''
  if (!text) return false
  return /图标|\bicons?\b|favicon/i.test(text)
}

export type CreatePlanIconChangeGate = {
  /** Drop unauthorized icon from the patch and continue. */
  strip: boolean
  /** Whole call was only an icon change — fail visibly. */
  rejectOnly: boolean
  message: string
}

/**
 * Ready launcher icons stay put unless the user asked to change them.
 * Incomplete icons may still be completed; same paint is a no-op.
 */
export function createPlanIconChangeGate(
  locked: AppIcon | null | undefined,
  patchIcon: AppIcon | null | undefined,
  opts: {
    allow: boolean
    locale?: 'zh-CN' | 'en'
    /** False when the tool call also updates plan body / name / etc. */
    iconOnly: boolean
  },
): CreatePlanIconChangeGate | null {
  if (patchIcon === undefined) return null
  if (!isCreatePlanIconReady(locked)) return null
  if (opts.allow) return null
  const next =
    patchIcon === null
      ? null
      : mergeCreatePlanIcon(locked, patchIcon) ?? null
  if (createPlanIconPaintKey(locked) === createPlanIconPaintKey(next)) {
    return null
  }
  const en = opts.locale === 'en'
  const message = en
    ? `Launcher icon ${locked!.id} is already set — leave it. Do not pass icon on update_create_plan unless the user asked to change the icon.`
    : `目录图标 ${locked!.id} 已有，请保持。用户没有要换图标时，不要在 update_create_plan 里传 icon。`
  if (opts.iconOnly) {
    return { strip: false, rejectOnly: true, message }
  }
  return { strip: true, rejectOnly: false, message }
}

export function mergeCreatePlanIcon(
  current: AppIcon | null | undefined,
  patch: AppIcon | null | undefined,
): AppIcon | null | undefined {
  if (patch === undefined) return current
  if (patch === null) return null
  const sameId = Boolean(current?.id && current.id === patch.id)
  const color =
    parseCreatePlanIconHex(patch.color) ??
    (sameId ? parseCreatePlanIconHex(current?.color) : undefined)
  const background =
    parseCreatePlanIconHex(patch.background) ??
    (sameId ? parseCreatePlanIconHex(current?.background) : undefined)
  return {
    kind: 'catalog',
    id: patch.id,
    ...(color ? { color } : {}),
    ...(background ? { background } : {}),
  }
}

export function shouldShowCreatePlanGoal(
  plan: CreatePlan | null | undefined,
  appName?: string,
): boolean {
  const goal = plan?.goal.trim() || ''
  if (!goal) return false
  const name = createPlanDisplayName(plan, appName)
  if (name && goal === name) return false
  if ((createPlanFeatureItems(plan) ?? []).some((row) => row.label.trim() === goal)) return false
  return true
}

export function createPlanIconTickStatus(
  plan: CreatePlan | null | undefined,
): CreatePlanItemStatus {
  return isCreatePlanIconReady(plan?.icon) ? 'done' : 'todo'
}

/**
 * Contract: when the app already has a ready launcher icon (`locked`) and the
 * plan has no ready icon, the plan's icon IS that existing icon. Keeps the
 * icon tick consistent with the update_create_plan icon lock, so the finish
 * gate does not demand an icon the lock forbids changing.
 * Returns `plan` by reference when nothing needs seeding.
 */
export function seedCreatePlanLockedIcon<T extends CreatePlan | null | undefined>(
  plan: T,
  locked: AppIcon | null | undefined,
): T {
  if (!plan) return plan
  if (isCreatePlanIconReady(plan.icon)) return plan
  if (!isCreatePlanIconReady(locked)) return plan
  return { ...plan, icon: locked! }
}

export function createPlanPreviewTickStatus(
  plan: CreatePlan | null | undefined,
  previewPassed = false,
): CreatePlanItemStatus {
  if (plan?.previewStatus === 'dropped') return 'dropped'
  if (previewPassed) return 'done'
  if (plan?.previewStatus === 'done' && !previewPassed) return 'todo'
  return plan?.previewStatus === 'doing' ? 'doing' : 'todo'
}

/** Seed / cached / bundled Lucide — same bar as accepting search_icons hits. */
export function isCreatePlanIconIdAllowed(id: string): boolean {
  const nid = id.trim()
  if (!nid) return false
  if (hasAppIconId(nid)) return true
  return isValidIconIdFormat(nid) && isKnownLucideId(nid)
}

export function parseCreatePlanIcon(raw: unknown): AppIcon | null | undefined {
  if (raw === undefined) return undefined
  if (raw === null) return null
  let id = ''
  let color: string | undefined
  let background: string | undefined
  if (typeof raw === 'string') id = raw.trim()
  else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>
    if (typeof rec.id === 'string') id = rec.id.trim()
    else if (typeof rec.icon === 'string') id = rec.icon.trim()
    else if (typeof rec.iconId === 'string') id = rec.iconId.trim()
    color = parseCreatePlanIconHex(rec.color)
    background = parseCreatePlanIconHex(rec.background)
  }
  if (!id || !isCreatePlanIconIdAllowed(id)) return undefined
  return {
    kind: 'catalog',
    id,
    ...(color ? { color } : {}),
    ...(background ? { background } : {}),
  }
}

/**
 * Tool passed `icon` but it did not parse (unknown id / bad shape).
 * Null clears; undefined means omit. Never silent-drop a provided icon.
 */
export function createPlanIconArgError(
  raw: unknown,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  if (raw === undefined || raw === null) return null
  if (parseCreatePlanIcon(raw) !== undefined) return null
  let id = ''
  if (typeof raw === 'string') id = raw.trim()
  else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>
    if (typeof rec.id === 'string') id = rec.id.trim()
    else if (typeof rec.icon === 'string') id = rec.icon.trim()
    else if (typeof rec.iconId === 'string') id = rec.iconId.trim()
  }
  if (locale === 'en') {
    return id
      ? `Unknown icon id "${id}". Use list_icons or search_icons, then pass a listed id with color and background.`
      : 'icon needs a catalog id (list_icons / search_icons), plus color and background.'
  }
  return id
    ? `未知图标 id「${id}」。先 list_icons 或 search_icons，再写入存在的 id，并设 color 与 background。`
    : 'icon 需要目录图标 id（list_icons / search_icons），并设 color 与 background。'
}

function createPlanIconPaintPair(
  raw: unknown,
): { color: string; background: string } | null {
  if (raw === undefined || raw === null) return null
  if (
    raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'kind' in raw &&
    (raw as AppIcon).kind === 'catalog'
  ) {
    const icon = raw as AppIcon
    if (typeof icon.color !== 'string' || typeof icon.background !== 'string') {
      return null
    }
    return { color: icon.color, background: icon.background }
  }
  const parsed = parseCreatePlanIcon(raw)
  if (!parsed?.color || !parsed.background) return null
  return { color: parsed.color, background: parsed.background }
}

/**
 * Soft reminder when the model reuses the frozen schema-example paint pair.
 * Does not block the write — append to the tool receipt.
 */
export function createPlanIconSchemaEchoNote(
  raw: unknown,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  const pair = createPlanIconPaintPair(raw)
  if (!pair) return null
  if (!isSchemaEchoIconPaint(pair.color, pair.background)) return null
  if (locale === 'en') {
    return (
      'Note: #1d3a2d on #e8f0ec is the old schema example and often collides. ' +
      'Prefer a different color+background from list_icons paintPresets next time.'
    )
  }
  return (
    '提醒：#1d3a2d / #e8f0ec 是旧文档示例配色，容易和其他应用撞色。' +
    '下次可从 list_icons 的 paintPresets 另选一对。'
  )
}

/** @deprecated use createPlanIconSchemaEchoNote */
export function createPlanIconSchemaEchoError(
  raw: unknown,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  return createPlanIconSchemaEchoNote(raw, locale)
}
