import { parseCreatePlanInvokeActions } from '../createGuide/ideaAppActions.ts'
import type {
  CreatePlanPatchItem,
  CreatePlanPatchGroup,
  CreatePlanPatch,
} from './createPlanTypes.ts'
import { MAX_LABEL } from './createPlanTypes.ts'
import { clip, stripCardPrefixes, sanitizeCreatePlanText } from './createPlanText.ts'
import { parseCreatePlanIcon } from './createPlanIdentity.ts'
import { parsePlanStatus } from './createPlanState.ts'

export type CreatePlanToolArgs = {
  goal?: unknown
  items?: unknown
  groups?: unknown
  outOfScope?: unknown
  replace?: unknown
  plan?: unknown
  text?: unknown
  name?: unknown
  description?: unknown
  icon?: unknown
  preview?: unknown
  previewStatus?: unknown
  iconStatus?: unknown
  provideActions?: unknown
  invokeActions?: unknown
}

/** Normalize model envelopes before validating or persisting a checklist.
 * Only numbered task groups can be confused with the synthesized meta card. */
export function normalizeChecklistArgs(args: CreatePlanToolArgs): CreatePlanToolArgs {
  const groups = Array.isArray(args.groups) ? args.groups : []
  const group = groups.length === 1 ? groups[0] : null
  let next = args
  if (group?.kind === 'meta' && typeof group.id === 'string' && /^g[1-9]\d*$/.test(group.id) &&
      args.items == null && Array.isArray(group.items) && group.items.length >= 2 &&
      (args.plan == null || (Array.isArray(args.plan) && args.plan.length === group.items.length &&
        args.plan.every((label, i) => typeof label === 'string' && label === group.items[i]?.label)))) {
    const ids = new Set<string>()
    const labels = new Set<string>()
    const valid = group.items.every((row: { id?: unknown; label?: unknown }) => {
      if (typeof row?.id !== 'string' || !/^i[1-9]\d*$/.test(row.id) ||
          typeof row.label !== 'string' || !row.label.trim()) return false
      ids.add(row.id)
      labels.add(row.label.trim())
      return true
    })
    if (valid && ids.size === group.items.length && labels.size === group.items.length) {
      next = { ...args, groups: [{ ...group, kind: 'region' }] }
      delete next.plan
    }
  }
  if (Array.isArray(args.plan) && !args.plan.length && Array.isArray(args.items) &&
      args.items.length && args.items.every(row => typeof row?.label === 'string' && row.label.trim())) {
    next = { ...next }
    delete next.plan
  }
  return next
}

/** True when the tool call writes/replaces labels. Id-only ticks skip the quality gate. */
export function createPlanArgsReplaceStructure(args: CreatePlanToolArgs): boolean {
  if (args.replace === true) return true
  if (args.plan != null || args.groups != null || args.text != null) return true
  if (!Array.isArray(args.items)) return false
  return args.items.some((row) => {
    if (typeof row === 'string') return true
    if (!row || typeof row !== 'object' || Array.isArray(row)) return false
    const rec = row as { id?: unknown; label?: unknown }
    const hasLabel = typeof rec.label === 'string' && rec.label.trim().length > 0
    const hasId = typeof rec.id === 'string' && rec.id.trim().length > 0
    return hasLabel && !hasId
  })
}

export function createPlanPatchReplacesStructure(patch: CreatePlanPatch): boolean {
  if (patch.replace === true) return true
  if (patch.groups != null) return true
  if (!Array.isArray(patch.items)) return false
  return patch.items.some((row) => {
    const hasLabel = typeof row.label === 'string' && row.label.trim().length > 0
    const hasId = typeof row.id === 'string' && row.id.trim().length > 0
    return hasLabel && !hasId
  })
}

function statusFromUnknown(row: Record<string, unknown>): string | undefined {
  if (row.done === true || row.completed === true) return 'done'
  if (typeof row.status === 'string') return row.status
  return undefined
}

function parseChecklistLine(line: string): CreatePlanPatchItem | null {
  const raw = stripCardPrefixes(line.replace(/^\s*[-•*]\s*/, '')).trim()
  if (!raw) return null
  const checked = raw.match(/^\[([xX ])\]\s*(.*)$/)
  if (checked) {
    const label = checked[2].trim()
    if (!label) return null
    return {
      label,
      status: checked[1].toLowerCase() === 'x' ? 'done' : 'todo',
    }
  }
  return { label: raw }
}

function expandProseItem(row: CreatePlanPatchItem): CreatePlanPatchItem[] {
  const label = row.label?.trim() || ''
  if (!label) return []
  return [row]
}

function itemsFromUnknown(raw: unknown): CreatePlanPatchItem[] {
  if (typeof raw === 'string' && raw.trim()) {
    const lines = raw
      .split(/\n+/)
      .map((line) => parseChecklistLine(line))
      .filter((row): row is CreatePlanPatchItem => Boolean(row))
    if (lines.length === 1) return expandProseItem(lines[0])
    return lines
  }
  if (!Array.isArray(raw)) return []
  const items: CreatePlanPatchItem[] = []
  for (const row of raw) {
    if (typeof row === 'string') {
      const next = parseChecklistLine(row)
      if (next) items.push(next)
      continue
    }
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    const label = [
      rec.label,
      rec.title,
      rec.name,
      rec.text,
      rec.content,
    ].find(
      (value): value is string =>
        typeof value === 'string' && value.trim().length > 0,
    )
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    if (!label && !id) continue
    const skipReason =
      typeof rec.skipReason === 'string'
        ? rec.skipReason
        : typeof rec.reason === 'string'
          ? rec.reason
          : undefined
    const needs = Array.isArray(rec.needs)
      ? rec.needs
          .filter((need): need is Record<string, unknown> =>
            Boolean(need && typeof need === 'object' && !Array.isArray(need)),
          )
          .map((need) => ({
            id: typeof need.id === 'string' ? need.id : undefined,
            label:
              typeof need.label === 'string'
                ? need.label
                : typeof need.name === 'string'
                  ? need.name
                  : undefined,
            kind: typeof need.kind === 'string' ? need.kind : undefined,
          }))
      : undefined
    const opinions = Array.isArray(rec.opinions)
      ? rec.opinions
          .filter((op): op is Record<string, unknown> =>
            Boolean(op && typeof op === 'object' && !Array.isArray(op)),
          )
          .map((op) => ({
            id: typeof op.id === 'string' ? op.id : undefined,
            label:
              typeof op.label === 'string'
                ? op.label
                : typeof op.text === 'string'
                  ? op.text
                  : undefined,
          }))
      : undefined
    const groupId = typeof rec.groupId === 'string' ? rec.groupId : undefined
    const groupTitle =
      typeof rec.groupTitle === 'string'
        ? rec.groupTitle
        : typeof rec.group === 'string'
          ? rec.group
          : undefined
    items.push({
      id: id || undefined,
      label,
      status: statusFromUnknown(rec),
      skipReason,
      needs,
      opinions,
      groupId,
      groupTitle,
    })
  }
  if (items.length === 1 && items[0].label?.trim()) {
    return expandProseItem(items[0])
  }
  return items
}

function groupsFromUnknown(raw: unknown): CreatePlanPatchGroup[] {
  if (!Array.isArray(raw)) return []
  const groups: CreatePlanPatchGroup[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    const title =
      typeof rec.title === 'string'
        ? rec.title
        : typeof rec.name === 'string'
          ? rec.name
          : typeof rec.label === 'string'
            ? rec.label
            : undefined
    const id = typeof rec.id === 'string' ? rec.id : undefined
    const kind = typeof rec.kind === 'string' ? rec.kind : undefined
    const items = itemsFromUnknown(rec.items)
    if (!title && !id && !items.length) continue
    groups.push({
      id,
      kind,
      title,
      items: items.length ? items : undefined,
      opinions: Array.isArray(rec.opinions)
        ? rec.opinions
            .filter((op): op is Record<string, unknown> =>
              Boolean(op && typeof op === 'object' && !Array.isArray(op)),
            )
            .map((op) => ({
              id: typeof op.id === 'string' ? op.id : undefined,
              label: typeof op.label === 'string' ? op.label : undefined,
            }))
        : undefined,
    })
  }
  return groups
}

function looksLikeToolJunk(text: string): boolean {
  const folded = text.replace(/\s+/g, ' ').trim()
  if (!folded) return true
  return /^(write_file|edit_file|delete_file|check_preview|ask_user|finish)\b/i.test(
    folded,
  )
}

// Match the native tool: a plan replaces the checklist, so reject a
// damaged structured row instead of accepting the remaining subset.
function parsePlanRows(raw: unknown): CreatePlanPatchItem[] {
  let source = raw
  if (typeof source === 'string') {
    const text = source.trim()
    if (text.startsWith('[') && !/^\[[ xX]\]/.test(text)) {
      try { source = JSON.parse(text) } catch { return [] }
    } else source = text.split(/\n+/)
  }
  if (!Array.isArray(source)) return []
  const rows: CreatePlanPatchItem[] = []
  for (let row of source) {
    if (typeof row === 'string') {
      const line = row.trim().replace(/^[-•*]\s+/, '').trim()
      if (!stripCardPrefixes(line).trim()) continue
      if (line.startsWith('{')) {
        try { row = JSON.parse(line) } catch { return [] }
      } else if (line.startsWith('[') && !/^\[[ xX]\]/.test(line)) return []
    }
    const [item] = itemsFromUnknown([row])
    if (!item?.label?.trim()) return []
    rows.push(item)
  }
  return rows
}

/** Tool schema asks for a string array; host still maps older shapes if they arrive. */
export function createPlanPatchFromToolArgs(
  args: CreatePlanToolArgs,
): CreatePlanPatch {
  const fromItems = itemsFromUnknown(args.items)
  const fromPlan = args.plan != null ? parsePlanRows(args.plan) : itemsFromUnknown(args.text)
  if (args.plan != null && !fromPlan.length) return {}
  const fromGroups = groupsFromUnknown(args.groups)
  const items = fromItems.length ? fromItems : fromPlan
  const goal =
    typeof args.goal === 'string' && args.goal.trim()
      ? args.goal
      : items[0]?.label || fromGroups[0]?.items?.[0]?.label
  const outOfScope = Array.isArray(args.outOfScope)
    ? args.outOfScope.filter((row): row is string => typeof row === 'string')
    : undefined
  const name = typeof args.name === 'string' ? args.name : undefined
  const description =
    typeof args.description === 'string' ? args.description : undefined
  const icon = parseCreatePlanIcon(args.icon)
  const previewStatus = parsePlanStatus(args.previewStatus ?? args.preview)
  const iconStatusRaw = parsePlanStatus(args.iconStatus)
  const iconStatus = iconStatusRaw === 'dropped' ? undefined : iconStatusRaw
  const provideActions =
    typeof args.provideActions === 'boolean' ? args.provideActions : undefined
  const invokeActions = parseCreatePlanInvokeActions(args.invokeActions)
  return {
    goal,
    items: items.length ? items : undefined,
    groups: fromGroups.length ? fromGroups : undefined,
    outOfScope,
    ...(name !== undefined ? { name } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(icon !== undefined ? { icon } : {}),
    ...(previewStatus ? { previewStatus } : {}),
    ...(iconStatus ? { iconStatus } : {}),
    ...(provideActions !== undefined ? { provideActions } : {}),
    ...(args.invokeActions !== undefined ? { invokeActions } : {}),
    replace:
      args.replace === true ||
      Boolean((items.length && !fromItems.length) || fromGroups.length),
  }
}

export function createPlanPatchFromBrief(brief: string): CreatePlanPatch {
  const lines = String(brief || '')
    .split(/\n+/)
    .map((line) => stripCardPrefixes(line.replace(/^\s*[-•*]\s*/, '')).trim())
    .map((line) => sanitizeCreatePlanText(line))
    .filter((line) => line.length >= 2)
  if (!lines.length) return {}
  const goal = lines[0]
  const rest = lines.slice(1).map((label) => ({ label, status: 'todo' }))
  const items = rest.length
    ? rest
    : [{ label: clip(goal, MAX_LABEL), status: 'todo' }]
  return {
    goal,
    items: items.length ? items : [{ label: clip(goal, MAX_LABEL), status: 'todo' }],
    replace: true,
  }
}

export function isCreatePlanInputJunk(args: CreatePlanToolArgs): boolean {
  const blob = [
    typeof args.plan === 'string' ? args.plan : '',
    typeof args.text === 'string' ? args.text : '',
    typeof args.goal === 'string' ? args.goal : '',
    Array.isArray(args.items)
      ? args.items
          .map((row) => (typeof row === 'string' ? row : ''))
          .join(' ')
      : '',
  ]
    .join(' ')
    .trim()
  return looksLikeToolJunk(blob)
}
