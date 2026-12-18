/**
 * Markdown codec for task plans (`plans/<n>.md`) and the blueprint (`plan.md`).
 * Structured fields use YAML + task lists with stable ids; prose is preserved.
 */
import type { AppIcon } from '../../types.ts'
import { clipDocumentTitle } from '../agent/tools/firstWriteReveal.ts'
import {
  parseCreatePlanInvokeActions,
  type CreatePlanInvokeAction,
} from '../createGuide/ideaAppActions.ts'
import type { AppSpec } from './appSpec.ts'
import { parseAppSpec } from './appSpec.ts'
import {
  CREATE_PLAN_FEATURES_GROUP_ID,
  CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
  createPlanEdition,
  createPlanRegionGroups,
  shouldShowCreatePlanMeta,
  isCreatePlanItemStatus,
  isCreatePlanNeedKind,
  parseCreatePlanIconHex,
  sanitizeCreatePlanText,
  sealCreatePlanExecuteIfReady,
  type CreatePlan,
  type CreatePlanGroup,
  type CreatePlanItem,
  type CreatePlanItemStatus,
  type CreatePlanNeed,
} from './createPlan.ts'

const ID_COMMENT_RE = /<!--\s*id:([a-zA-Z0-9._-]+)(?:\s+(todo|doing|done|dropped))?\s*-->/
const TASK_RE = /^(\s*)[-*]\s+\[([ xX])\]\s+(.*)$/
const SKIP_RE = /^(?:跳过|Skip)\s*[:：]\s*(.+)$/i
const NEEDS_RE = /^needs\s*[:：]\s*(.+)$/i
const OUT_OF_SCOPE_TITLE_RE = /^(先不做|Out of scope)$/i

type YamlMap = Record<string, string>

function clip(text: string, max: number): string {
  const s = text.trim()
  if (s.length <= max) return s
  return s.slice(0, max).trim()
}

function yamlEscape(value: string): string {
  if (/[:#\n"']/.test(value) || value !== value.trim()) {
    return JSON.stringify(value)
  }
  return value
}

function yamlUnquote(raw: string): string {
  const s = raw.trim()
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    try {
      return JSON.parse(s.replace(/^'/, '"').replace(/'$/, '"'))
    } catch {
      return s.slice(1, -1)
    }
  }
  return s
}

export function splitYamlFrontmatter(text: string): { yaml: YamlMap; body: string } {
  const src = String(text || '').replace(/^\uFEFF/, '')
  if (!src.startsWith('---')) return { yaml: {}, body: src }
  const end = src.indexOf('\n---', 3)
  if (end < 0) return { yaml: {}, body: src }
  const raw = src.slice(3, end).replace(/^\n/, '')
  const rest = src.slice(end + 4).replace(/^\n/, '')
  const yaml: YamlMap = {}
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const colon = trimmed.indexOf(':')
    if (colon <= 0) continue
    const key = trimmed.slice(0, colon).trim()
    const value = yamlUnquote(trimmed.slice(colon + 1))
    if (key) yaml[key] = value
  }
  return { yaml, body: rest }
}

function parseIdComment(text: string): {
  id?: string
  status?: CreatePlanItemStatus
  rest: string
} {
  const match = text.match(ID_COMMENT_RE)
  if (!match) return { rest: text.trim() }
  const status = isCreatePlanItemStatus(match[2]) ? match[2] : undefined
  const rest = text.replace(match[0], '').trim()
  return { id: match[1], status, rest }
}

function parseNeedsLine(raw: string): CreatePlanNeed[] {
  const parts = raw
    .split(/[,，;；·]/)
    .map((part) => part.trim())
    .filter(Boolean)
  const used = new Set<string>()
  const out: CreatePlanNeed[] = []
  for (const part of parts) {
    const perm = /\((?:permission|权限)\)\s*$/i.test(part)
    const label = clip(
      part.replace(/\((?:permission|权限|capability|能力)\)\s*$/i, '').trim(),
      80,
    )
    if (!label) continue
    let id = label.replace(/\s+/g, '-').slice(0, 32) || `n${out.length + 1}`
    if (used.has(id)) id = `${id}-${out.length + 1}`
    used.add(id)
    out.push({
      id,
      label,
      kind: perm ? 'permission' : 'capability',
    })
  }
  return out
}

function headingLevel(line: string): { level: number; title: string } | null {
  const match = line.match(/^(#{1,6})\s+(.+)$/)
  if (!match) return null
  return { level: match[1].length, title: match[2].trim() }
}

function iconFromYaml(yaml: YamlMap, current?: CreatePlan | null): AppIcon | null | undefined {
  if (yaml.icon === undefined) return current?.icon
  const id = yaml.icon.trim()
  if (!id) return null
  const color = parseCreatePlanIconHex(yaml.iconColor)
  const background = parseCreatePlanIconHex(yaml.iconBackground)
  return {
    kind: 'catalog',
    id,
    ...(color ? { color } : {}),
    ...(background ? { background } : {}),
  }
}

function numberFromYaml(raw: string | undefined): number | undefined {
  if (!raw?.trim()) return undefined
  const n = Number(raw)
  return Number.isFinite(n) ? n : undefined
}

function statusFromYaml(
  raw: string | undefined,
  fallback?: CreatePlanItemStatus,
): CreatePlanItemStatus | undefined {
  const v = raw?.trim()
  if (isCreatePlanItemStatus(v)) return v
  return fallback
}

function boolFromYaml(raw: string | undefined): boolean | undefined {
  if (raw === undefined) return undefined
  const v = raw.trim().toLowerCase()
  if (v === 'true' || v === 'yes' || v === '1') return true
  if (v === 'false' || v === 'no' || v === '0') return false
  return undefined
}

function invokeActionsFromYaml(
  raw: string | undefined,
): CreatePlanInvokeAction[] | undefined {
  if (raw === undefined) return undefined
  try {
    return parseCreatePlanInvokeActions(JSON.parse(raw))
  } catch {
    return []
  }
}

export function parseCreatePlanMarkdown(
  text: string,
  current?: CreatePlan | null,
): CreatePlan {
  const { yaml, body } = splitYamlFrontmatter(text)
  const groups: CreatePlanGroup[] = []
  const outOfScope: string[] = []
  let goalParts: string[] = []
  let currentGroup: CreatePlanGroup | null = null
  let scopeMode: 'goal' | 'group' | 'out' = 'goal'
  let lastItem: CreatePlanItem | null = null
  let groupProse: string[] = []

  const flushGroupProse = () => {
    if (!currentGroup || !groupProse.length) return
    const desc = groupProse.join('\n\n').trim()
    if (desc) currentGroup.description = desc
    groupProse = []
  }

  const ensureGroup = (): CreatePlanGroup => {
    if (currentGroup) return currentGroup
    currentGroup = {
      id: CREATE_PLAN_FEATURES_GROUP_ID,
      kind: 'region',
      title: CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
      items: [],
    }
    groups.push(currentGroup)
    return currentGroup
  }

  const lines = body.split('\n')
  let itemSeq = 0
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const heading = headingLevel(line.trim())
    if (heading && heading.level <= 2) {
      flushGroupProse()
      lastItem = null
      const parsedTitle = parseIdComment(heading.title)
      if (OUT_OF_SCOPE_TITLE_RE.test(parsedTitle.rest)) {
        currentGroup = null
        scopeMode = 'out'
        continue
      }
      if (heading.level === 1) {
        if (parsedTitle.rest && scopeMode === 'goal') {
          goalParts.push(parsedTitle.rest)
        }
        continue
      }
      currentGroup = {
        id: parsedTitle.id || `g${groups.length + 1}`,
        kind: 'region',
        title: parsedTitle.rest || `区域${groups.length + 1}`,
        items: [],
      }
      groups.push(currentGroup)
      scopeMode = 'group'
      groupProse = []
      continue
    }

    const task = line.match(TASK_RE)
    if (task) {
      const checked = task[2].toLowerCase() === 'x'
      const parsed = parseIdComment(task[3])
      const label = clip(parsed.rest, 80)
      if (!label) continue
      if (scopeMode === 'out') {
        outOfScope.push(label)
        lastItem = null
        continue
      }
      const group = ensureGroup()
      const status: CreatePlanItemStatus =
        parsed.status || (checked ? 'done' : 'todo')
      itemSeq += 1
      const item: CreatePlanItem = {
        id: parsed.id || `i${itemSeq}`,
        label,
        status,
      }
      group.items.push(item)
      lastItem = item
      continue
    }

    const bullet = line.match(/^\s*[-*]\s+(.*)$/)
    if (bullet && scopeMode === 'out') {
      const label = clip(parseIdComment(bullet[1]).rest, 80)
      if (label) outOfScope.push(label)
      lastItem = null
      continue
    }

    const trimmed = line.trim()
    if (!trimmed) continue
    const skip = trimmed.match(SKIP_RE)
    if (skip && lastItem) {
      lastItem.skipReason = clip(skip[1], 80)
      if (lastItem.status !== 'dropped') lastItem.status = 'dropped'
      continue
    }
    const needs = trimmed.match(NEEDS_RE)
    if (needs && lastItem) {
      const parsedNeeds = parseNeedsLine(needs[1]).filter((need) =>
        isCreatePlanNeedKind(need.kind),
      )
      if (parsedNeeds.length) lastItem.needs = parsedNeeds
      continue
    }

    if (scopeMode === 'out') continue
    if (scopeMode === 'group' && currentGroup) {
      groupProse.push(trimmed)
      lastItem = null
      continue
    }
    goalParts.push(trimmed)
    lastItem = null
  }
  flushGroupProse()

  const items = groups.flatMap((group) => group.items)
  const name =
    yaml.name !== undefined
      ? clipDocumentTitle(sanitizeCreatePlanText(yaml.name)) || undefined
      : current?.name
  const description =
    yaml.description !== undefined
      ? clip(sanitizeCreatePlanText(yaml.description), 200) || undefined
      : current?.description
  const icon = iconFromYaml(yaml, current)
  const iconStatusRaw = statusFromYaml(yaml.iconStatus, current?.iconStatus)
  const iconStatus = iconStatusRaw === 'dropped' ? undefined : iconStatusRaw
  const previewStatus = statusFromYaml(yaml.previewStatus, current?.previewStatus)
  const edition = numberFromYaml(yaml.edition) ?? current?.edition ?? 1
  const confirmedAt = numberFromYaml(yaml.confirmedAt) ?? current?.confirmedAt
  const executeRequestedAt =
    numberFromYaml(yaml.executeRequestedAt) ?? current?.executeRequestedAt
  const editionSealedAt =
    numberFromYaml(yaml.editionSealedAt) ?? current?.editionSealedAt
  const rewriteRaw = boolFromYaml(yaml.editionRewritePending)
  const editionRewritePending =
    rewriteRaw === true
      ? true
      : rewriteRaw === false
        ? false
        : Boolean(current?.editionRewritePending)
  const provideActions =
    boolFromYaml(yaml.provideActions) ?? current?.provideActions
  const invokeActions =
    yaml.invokeActions !== undefined
      ? invokeActionsFromYaml(yaml.invokeActions)
      : current?.invokeActions
  const now = Date.now()
  const goal = goalParts.join('\n\n').trim() || current?.goal || ''

  const next: CreatePlan = {
    goal,
    items,
    ...(groups.length ? { groups } : {}),
    ...(outOfScope.length ? { outOfScope } : current?.outOfScope?.length
      ? { outOfScope: current.outOfScope }
      : {}),
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
    ...(iconStatus ? { iconStatus } : {}),
    ...(previewStatus ? { previewStatus } : { previewStatus: current?.previewStatus ?? 'todo' }),
    ...(provideActions !== undefined ? { provideActions } : {}),
    ...(invokeActions !== undefined ? { invokeActions } : {}),
    edition,
    ...(editionSealedAt ? { editionSealedAt } : {}),
    ...(editionRewritePending ? { editionRewritePending: true } : {}),
    ...(confirmedAt ? { confirmedAt } : {}),
    ...(executeRequestedAt ? { executeRequestedAt } : {}),
    revision: (current?.revision ?? 0) + 1,
    updatedAt: now,
    seenRevision: current?.seenRevision,
    submittedRevision: current?.submittedRevision,
  }
  return sealCreatePlanExecuteIfReady(next)
}

function formatNeeds(needs: CreatePlanNeed[] | undefined): string | null {
  if (!needs?.length) return null
  return needs
    .map((need) =>
      need.kind === 'permission' ? `${need.label} (permission)` : need.label,
    )
    .join('、')
}

function formatItemLine(item: CreatePlanItem): string[] {
  const checked = item.status === 'done' ? 'x' : ' '
  const extra =
    item.status === 'doing' || item.status === 'dropped' ? ` ${item.status}` : ''
  const lines = [`- [${checked}] ${item.label} <!-- id:${item.id}${extra} -->`]
  const needs = formatNeeds(item.needs)
  if (needs) lines.push(`  needs: ${needs}`)
  if (item.status === 'dropped' && item.skipReason?.trim()) {
    lines.push(`  跳过：${item.skipReason.trim()}`)
  }
  return lines
}

export function serializeCreatePlanMarkdown(plan: CreatePlan): string {
  const yamlLines = ['---']
  if (shouldShowCreatePlanMeta(plan)) {
    if (plan.name) yamlLines.push(`name: ${yamlEscape(plan.name)}`)
    if (plan.icon?.id) yamlLines.push(`icon: ${yamlEscape(plan.icon.id)}`)
    const iconColor = parseCreatePlanIconHex(plan.icon?.color)
    if (iconColor) yamlLines.push(`iconColor: ${yamlEscape(iconColor)}`)
    const iconBackground = parseCreatePlanIconHex(plan.icon?.background)
    if (iconBackground) yamlLines.push(`iconBackground: ${yamlEscape(iconBackground)}`)
    if (plan.iconStatus && plan.iconStatus !== 'dropped') {
      yamlLines.push(`iconStatus: ${plan.iconStatus}`)
    }
    if (plan.description) yamlLines.push(`description: ${yamlEscape(plan.description)}`)
  }
  yamlLines.push(`edition: ${createPlanEdition(plan)}`)
  if (plan.provideActions !== undefined) {
    yamlLines.push(`provideActions: ${plan.provideActions ? 'true' : 'false'}`)
  }
  if (plan.invokeActions !== undefined) {
    yamlLines.push(
      `invokeActions: ${yamlEscape(JSON.stringify(plan.invokeActions))}`,
    )
  }
  if (plan.previewStatus) yamlLines.push(`previewStatus: ${plan.previewStatus}`)
  if (plan.confirmedAt) yamlLines.push(`confirmedAt: ${plan.confirmedAt}`)
  if (plan.executeRequestedAt) {
    yamlLines.push(`executeRequestedAt: ${plan.executeRequestedAt}`)
  }
  if (plan.editionSealedAt) yamlLines.push(`editionSealedAt: ${plan.editionSealedAt}`)
  if (plan.editionRewritePending) yamlLines.push('editionRewritePending: true')
  yamlLines.push('---', '')
  if (plan.goal.trim()) {
    yamlLines.push(plan.goal.trim(), '')
  }
  const groups = createPlanRegionGroups(plan)
  for (const group of groups) {
    yamlLines.push(`## ${group.title} <!-- id:${group.id} -->`, '')
    if (group.description?.trim()) {
      yamlLines.push(group.description.trim(), '')
    }
    for (const item of group.items) {
      yamlLines.push(...formatItemLine(item))
    }
    if (group.items.length) yamlLines.push('')
  }
  if (plan.outOfScope?.length) {
    yamlLines.push('## 先不做', '')
    for (const row of plan.outOfScope) {
      yamlLines.push(`- ${row}`)
    }
    yamlLines.push('')
  }
  return yamlLines.join('\n').replace(/\n+$/, '\n')
}

export function serializeAppSpecMarkdown(spec: AppSpec): string {
  const lines = ['---']
  if (spec.name) lines.push(`name: ${yamlEscape(spec.name)}`)
  if (spec.icon?.id) lines.push(`icon: ${yamlEscape(spec.icon.id)}`)
  lines.push('---', '')
  if (spec.purpose) lines.push(spec.purpose, '')
  if (spec.features?.length) {
    lines.push('## 已有能力', '')
    for (const row of spec.features) lines.push(`- ${row}`)
    lines.push('')
  }
  if (spec.usage) {
    lines.push('## 用法', '', spec.usage, '')
  }
  if (spec.data) {
    lines.push('## 数据', '', spec.data, '')
  }
  if (spec.outOfScope?.length) {
    lines.push('## 先不做', '')
    for (const row of spec.outOfScope) lines.push(`- ${row}`)
    lines.push('')
  }
  return lines.join('\n').replace(/\n+$/, '\n')
}

export function parseAppSpecMarkdown(text: string): AppSpec | undefined {
  const { yaml, body } = splitYamlFrontmatter(text)
  const features: string[] = []
  const outOfScope: string[] = []
  let purposeParts: string[] = []
  let usage = ''
  let data = ''
  let section: 'purpose' | 'features' | 'usage' | 'data' | 'out' = 'purpose'
  for (const line of body.split('\n')) {
    const heading = headingLevel(line.trim())
    if (heading && heading.level <= 2) {
      const title = parseIdComment(heading.title).rest
      if (/已有能力|Features/i.test(title)) section = 'features'
      else if (/用法|Usage/i.test(title)) section = 'usage'
      else if (/数据|Data/i.test(title)) section = 'data'
      else if (OUT_OF_SCOPE_TITLE_RE.test(title)) section = 'out'
      else section = 'purpose'
      continue
    }
    const task = line.match(TASK_RE)
    const bullet = line.match(/^\s*[-*]\s+(.*)$/)
    const itemText = task
      ? parseIdComment(task[3]).rest
      : bullet
        ? parseIdComment(bullet[1]).rest
        : ''
    if (itemText && (section === 'features' || section === 'out')) {
      if (section === 'features') features.push(clip(itemText, 80))
      else outOfScope.push(clip(itemText, 80))
      continue
    }
    const trimmed = line.trim()
    if (!trimmed) continue
    if (section === 'usage') usage = usage ? `${usage}\n${trimmed}` : trimmed
    else if (section === 'data') data = data ? `${data}\n${trimmed}` : trimmed
    else if (section === 'purpose') purposeParts.push(trimmed)
  }
  return parseAppSpec({
    name: yaml.name,
    purpose: purposeParts.join('\n\n') || yaml.purpose,
    usage: usage || yaml.usage,
    data: data || yaml.data,
    features,
    outOfScope,
    icon: yaml.icon ? { kind: 'catalog', id: yaml.icon } : undefined,
  })
}
