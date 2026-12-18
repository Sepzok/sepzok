import { clipShortAppName, isEnglishAppTitle } from '../agent/tools/firstWriteReveal.ts'
import type { CreatePlanItem, CreatePlan } from './createPlanTypes.ts'
import {
  MAX_GOAL,
  MAX_LABEL,
  CREATE_PLAN_STARTER_ITEM_ZH,
  CREATE_PLAN_STARTER_ITEM_EN,
  MAKE_PREF_WORDS_RE,
  ADOPT_PREFIX_RE,
  TECH_TOKEN_RE,
  PATH_RE,
  createPlanFeatureItems,
} from './createPlanTypes.ts'

export function clipPlanName(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  // Plan metadata is an explicit title, not the free-form request used to seed a draft.
  const title = sanitizeCreatePlanText(raw)
  if (/[，,、；;]/.test(title) || ([...title].length > 16 && !isEnglishAppTitle(title))) return undefined
  const name = clipShortAppName(title)
  return name || undefined
}

export function clipPlanDescription(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined
  const next = clip(sanitizeCreatePlanText(raw), MAX_LABEL)
  return next || undefined
}

export function sanitizeCreatePlanText(raw: string): string {
  return String(raw || '')
    .replace(/[`*#>]/g, ' ')
    .replace(PATH_RE, ' ')
    .replace(TECH_TOKEN_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function clip(text: string, max: number): string {
  const s = text.trim()
  if (s.length <= max) return s
  return s.slice(0, max).trim()
}

export function stripCardPrefixes(text: string): string {
  return text
    .replace(/^(点子|想法|目标|Idea|Goal|这版要有)\s*[:：]\s*/gim, '')
    .replace(/^【这版要有】\s*/gim, '')
    .replace(/大约\s*\d+(?:\s*[–-]\s*\d+)?\s*分钟/g, '')
    .replace(/about\s+\d+(?:\s*[–-]\s*\d+)?\s+min(?:ute)?s?/gi, '')
}

/** Compare labels after dropping punctuation so “记花销，看合计” matches its split items. */
export function planTextKey(text: string): string {
  return sanitizeCreatePlanText(text)
    .replace(/[、，,;；。.!！？?\s]/g, '')
    .replace(/以及/g, '')
    .replace(/和/g, '')
    .toLowerCase()
}

/** Shorter key must be at least this share of the longer to count as a restatement. */
const NEAR_DUP_MIN_RATIO = 0.7

export function labelsNearDuplicate(a: string, b: string): boolean {
  const ka = planTextKey(a)
  const kb = planTextKey(b)
  if (!ka || !kb) return false
  if (ka === kb) return true
  const [shorter, longer] = ka.length <= kb.length ? [ka, kb] : [kb, ka]
  if (!longer.includes(shorter)) return false
  return shorter.length >= longer.length * NEAR_DUP_MIN_RATIO
}

function labelsCoverText(labels: readonly string[], text: string): boolean {
  const textKey = planTextKey(text)
  if (!textKey) return false
  const keys = labels.map(planTextKey).filter(Boolean)
  if (!keys.length) return false
  const joined = keys.join('')
  if (joined === textKey) return true
  if (!keys.every((key) => textKey.includes(key))) return false
  return joined.length >= textKey.length * 0.8
}

/** Longer line already contains every other item — a wrapper, not a new line. */
function labelsContainedInText(
  labels: readonly string[],
  text: string,
): boolean {
  const textKey = planTextKey(text)
  if (!textKey) return false
  const keys = labels.map(planTextKey).filter(Boolean)
  if (keys.length < 2) return false
  return keys.every((key) => textKey.includes(key))
}

export function labelsRestateText(labels: readonly string[], text: string): boolean {
  return labelsCoverText(labels, text) || labelsContainedInText(labels, text)
}

export function createPlanItemsRestateText(
  labels: readonly string[],
  text: string | undefined,
): boolean {
  if (!text?.trim()) return false
  return labelsCoverText(labels, text)
}

export function isCreatePlanStarterItem(label: string): boolean {
  const key = planTextKey(label)
  return (
    key === planTextKey(CREATE_PLAN_STARTER_ITEM_ZH) ||
    key === planTextKey(CREATE_PLAN_STARTER_ITEM_EN)
  )
}

const BOILERPLATE_LABEL_RE = /^(空态|入口|第一版|做出可玩的第一版|ship a playable first version)$/i

export function isCreatePlanBoilerplateLabel(label: string): boolean {
  if (isCreatePlanStarterItem(label)) return true
  return BOILERPLATE_LABEL_RE.test(planTextKey(label))
}

export function isCreatePlanPlaceholderItems(
  plan: CreatePlan | null | undefined,
): boolean {
  if (!plan) return false
  const items = createPlanFeatureItems(plan)
  if (!items.length) return false
  return items.every((row) => isCreatePlanBoilerplateLabel(row.label))
}

export function createPlanQualityError(
  plan: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
  pitchTexts?: Array<string | undefined | null>,
): string | null {
  const en = locale === 'en'
  const items = createPlanFeatureItems(plan)
  const labels = items.map((row) => row.label.trim()).filter(Boolean)
  const usable = labels.filter((label) => !isCreatePlanBoilerplateLabel(label))
  if (labels.length > 0 && usable.length === 0) {
    return en
      ? 'Those items are placeholders (first version / empty state / entry). Write checkable acceptance lines for this request.'
      : '这些项是占位或套话（第一版 / 空态 / 入口）。请写成针对用户这句话的可勾验收句。'
  }
  if (usable.length < 2 || new Set(usable.map((label) => planTextKey(label))).size < 2) {
    return en
      ? 'Write at least two distinct checkable steps, then retry.'
      : '请至少写出两条互不相同、能勾的步骤，再试。'
  }
  const pitches = (pitchTexts || []).filter((text): text is string => Boolean(text?.trim()))
  if (pitches.some((text) => createPlanItemsRestateText(usable, text))) {
    return en
      ? 'Those items just restate the idea or name. Write checkable acceptance lines (one distinct outcome each).'
      : '这些项只是想法或名称的原文切片。请写成能勾的验收句（每项一件不同的事）。'
  }
  return null
}

export function stripAdoptPrefix(text: string): string {
  return text.replace(ADOPT_PREFIX_RE, '')
}

export function stripMakePrefWords(text: string): string {
  return text.replace(MAKE_PREF_WORDS_RE, ' ').replace(/\s+/g, ' ').trim()
}

export function collapseNearDuplicateLabels(labels: readonly string[]): string[] {
  const out: string[] = []
  for (const label of labels) {
    const idx = out.findIndex((row) => labelsNearDuplicate(row, label))
    if (idx < 0) {
      out.push(label)
      continue
    }
    if (label.length > out[idx].length) out[idx] = label
  }
  return out
}

/** Drop a joined restatement once the other labels already cover it. */
export function dropLabelsCoveredByOthers(labels: readonly string[]): string[] {
  if (labels.length <= 1) return labels.slice()
  return labels.filter((label, index) => {
    const others = labels.filter((_, i) => i !== index)
    return !labelsRestateText(others, label)
  })
}

export function collapsePlanLabels(labels: readonly string[]): string[] {
  return dropLabelsCoveredByOthers(collapseNearDuplicateLabels(labels))
}

export function remapItemsToCollapsedLabels(
  items: readonly CreatePlanItem[],
  labels: readonly string[],
): CreatePlanItem[] {
  const used = new Set<string>()
  const out: CreatePlanItem[] = []
  for (const label of labels) {
    const exact = items.find((row) => row.label === label && !used.has(row.id))
    if (exact) {
      used.add(exact.id)
      out.push(exact)
      continue
    }
    const near = items.find(
      (row) => labelsNearDuplicate(row.label, label) && !used.has(row.id),
    )
    if (near) {
      used.add(near.id)
      out.push({ ...near, label })
    }
  }
  return out
}

export function compactCreatePlanGoal(goal: string, itemLabels: readonly string[]): string {
  const trimmed = clip(sanitizeCreatePlanText(goal), MAX_GOAL)
  if (!trimmed) return ''
  if (!itemLabels.length) return trimmed
  const redundant =
    itemLabels.some((label) => labelsNearDuplicate(trimmed, label)) ||
    labelsRestateText(itemLabels, trimmed)
  if (redundant) return ''
  return trimmed
}

export function createPlanGoalAddsInfo(
  goal: string,
  cardLines: readonly string[],
): boolean {
  const trimmed = goal.trim()
  if (!trimmed) return false
  return (
    !cardLines.some((line) => labelsNearDuplicate(trimmed, line)) &&
    !labelsRestateText(cardLines, trimmed)
  )
}

export function collapseCreatePlanCardText(text: string): string {
  const lines = String(text || '')
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (!lines.length) return ''
  if (lines.length >= 2 && lines.length % 2 === 0) {
    const mid = lines.length / 2
    const head = lines.slice(0, mid)
    const tail = lines.slice(mid)
    if (head.join('\n') === tail.join('\n')) {
      return collapsePlanLabels(head).join('\n')
    }
  }
  return collapsePlanLabels(lines).join('\n')
}
