import type {
  CreatePlanNeed,
  CreatePlanOpinion,
  CreatePlanItem,
  CreatePlanGroupKind,
  CreatePlanGroup,
  CreatePlan,
  CreatePlanPatchNeed,
  CreatePlanPatchOpinion,
  CreatePlanPatchItem,
  CreatePlanPatchGroup,
  CreatePlanPatch,
} from './createPlanTypes.ts'
import {
  MAX_LABEL,
  MAX_ITEMS,
  MAX_GROUPS,
  MAX_OUT_OF_SCOPE,
  MAX_ID,
  MAX_SKIP_REASON,
  MAX_NEEDS,
  MAX_OPINIONS,
  CREATE_PLAN_FEATURES_GROUP_ID,
  CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
  isCreatePlanItemStatus,
  isCreatePlanNeedKind,
  createPlanRegionGroups,
  createPlanFeatureItems,
  flattenRegionItems,
} from './createPlanTypes.ts'
import {
  clipPlanName,
  clipPlanDescription,
  sanitizeCreatePlanText,
  clip,
  collapsePlanLabels,
  remapItemsToCollapsedLabels,
  compactCreatePlanGoal,
} from './createPlanText.ts'
import {
  sealCreatePlanExecuteIfReady,
  itemLabelsKey,
  planContentEqual,
  hasUsableCreatePlan,
} from './createPlanState.ts'
import {
  createPlanEdition,
  mergeCreatePlanIcon,
} from './createPlanIdentity.ts'
import { createPlanPatchReplacesStructure } from './createPlanPatchParse.ts'

export type { CreatePlanToolArgs } from './createPlanPatchParse.ts'

export {
  createPlanPatchReplacesStructure,
  createPlanArgsReplaceStructure,
  createPlanPatchFromToolArgs,
  createPlanPatchFromBrief,
  isCreatePlanInputJunk,
} from './createPlanPatchParse.ts'

export function nextItemId(used: Set<string>, hint?: string): string {
  const raw = sanitizeCreatePlanText(hint || '').replace(/\s+/g, '-')
  const base = clip(raw, MAX_ID) || `i${used.size + 1}`
  if (!used.has(base)) return base
  let i = 2
  while (used.has(`${base}-${i}`)) i += 1
  return `${base}-${i}`
}

function normalizeNeed(
  row: CreatePlanPatchNeed,
  used: Set<string>,
): CreatePlanNeed | null {
  const label = clip(sanitizeCreatePlanText(row.label || ''), MAX_LABEL)
  if (!label) return null
  const kind = isCreatePlanNeedKind(row.kind) ? row.kind : 'capability'
  const id = nextItemId(used, row.id)
  used.add(id)
  const opinions = normalizeOpinions(row.opinions)
  return { id, label, kind, ...(opinions.length ? { opinions } : {}) }
}

function normalizeOpinion(
  row: CreatePlanPatchOpinion,
  used: Set<string>,
): CreatePlanOpinion | null {
  const label = clip(sanitizeCreatePlanText(row.label || ''), MAX_LABEL)
  if (!label) return null
  const id = nextItemId(used, row.id)
  used.add(id)
  return { id, label }
}

function normalizeNeeds(raw: CreatePlanPatchNeed[] | undefined): CreatePlanNeed[] {
  if (!raw?.length) return []
  const used = new Set<string>()
  const out: CreatePlanNeed[] = []
  for (const row of raw.slice(0, MAX_NEEDS)) {
    const next = normalizeNeed(row, used)
    if (next) out.push(next)
  }
  return out
}

function normalizeOpinions(
  raw: CreatePlanPatchOpinion[] | undefined,
): CreatePlanOpinion[] {
  if (!raw?.length) return []
  const used = new Set<string>()
  const out: CreatePlanOpinion[] = []
  for (const row of raw.slice(0, MAX_OPINIONS)) {
    const next = normalizeOpinion(row, used)
    if (next) out.push(next)
  }
  return out
}

export function normalizeItem(
  row: {
    id?: string
    label?: string
    status?: string
    skipReason?: string
    needs?: CreatePlanPatchNeed[]
    opinions?: CreatePlanPatchOpinion[]
  },
  used: Set<string>,
  fallbackLabel?: string,
): CreatePlanItem | null {
  const label = clip(
    sanitizeCreatePlanText(row.label || fallbackLabel || ''),
    MAX_LABEL,
  )
  if (!label) return null
  const status = isCreatePlanItemStatus(row.status) ? row.status : 'todo'
  const id = nextItemId(used, row.id)
  used.add(id)
  const skipReason = clip(
    sanitizeCreatePlanText(row.skipReason || ''),
    MAX_SKIP_REASON,
  )
  const needs = normalizeNeeds(row.needs)
  const opinions = normalizeOpinions(row.opinions)
  return {
    id,
    label,
    status,
    ...(status === 'dropped' && skipReason ? { skipReason } : {}),
    ...(needs.length ? { needs } : {}),
    ...(opinions.length ? { opinions } : {}),
  }
}

function mergeItemFields(
  existing: CreatePlanItem,
  row: CreatePlanPatchItem,
): CreatePlanItem {
  const label = row.label
    ? clip(sanitizeCreatePlanText(row.label), MAX_LABEL) || existing.label
    : existing.label
  const status = isCreatePlanItemStatus(row.status) ? row.status : existing.status
  const skipRaw =
    row.skipReason !== undefined
      ? clip(sanitizeCreatePlanText(row.skipReason), MAX_SKIP_REASON)
      : existing.skipReason || ''
  const needs = row.needs ? normalizeNeeds(row.needs) : existing.needs
  const opinions = row.opinions
    ? normalizeOpinions(row.opinions)
    : existing.opinions
  const next: CreatePlanItem = {
    ...existing,
    label,
    status,
  }
  if (status === 'dropped' && skipRaw) next.skipReason = skipRaw
  else delete next.skipReason
  if (needs?.length) next.needs = needs
  else delete next.needs
  if (opinions?.length) next.opinions = opinions
  else delete next.opinions
  return next
}

function normalizeGroup(
  row: CreatePlanPatchGroup,
  usedGroup: Set<string>,
  usedItem: Set<string>,
): CreatePlanGroup | null {
  const title = clip(
    sanitizeCreatePlanText(row.title || CREATE_PLAN_FEATURES_GROUP_TITLE_ZH),
    MAX_LABEL,
  )
  if (!title) return null
  const kind: CreatePlanGroupKind = row.kind === 'meta' ? 'meta' : 'region'
  if (kind === 'meta') return null
  const id = nextItemId(usedGroup, row.id || title)
  usedGroup.add(id)
  const items: CreatePlanItem[] = []
  for (const item of (row.items ?? []).slice(0, MAX_ITEMS)) {
    const next = normalizeItem(item, usedItem)
    if (next) items.push(next)
  }
  const opinions = normalizeOpinions(row.opinions)
  return {
    id,
    kind,
    title,
    items,
    ...(opinions.length ? { opinions } : {}),
  }
}

function applyItemPatchesToGroups(
  groups: CreatePlanGroup[],
  patches: CreatePlanPatchItem[],
  usedItem: Set<string>,
): CreatePlanGroup[] {
  const nextGroups = groups.map((group) => ({
    ...group,
    items: group.items.map((row) => ({ ...row })),
  }))
  const allItems = () => nextGroups.flatMap((group) => group.items)
  for (const row of patches) {
    const existing = findCreatePlanItem(allItems(), row)
    if (existing) {
      for (const group of nextGroups) {
        const idx = group.items.findIndex((item) => item.id === existing.id)
        if (idx < 0) continue
        group.items[idx] = mergeItemFields(group.items[idx], row)
        break
      }
      continue
    }
    const created = normalizeItem(row, usedItem)
    if (!created) continue
    const title = clip(
      sanitizeCreatePlanText(row.groupTitle || ''),
      MAX_LABEL,
    )
    const groupId = sanitizeCreatePlanText(row.groupId || '').slice(0, MAX_ID)
    let group =
      (groupId && nextGroups.find((g) => g.id === groupId)) ||
      (title && nextGroups.find((g) => g.title === title)) ||
      nextGroups[nextGroups.length - 1]
    if (!group) {
      if (nextGroups.length >= MAX_GROUPS) continue
      group = {
        id: nextItemId(
          new Set(nextGroups.map((g) => g.id)),
          groupId || title || CREATE_PLAN_FEATURES_GROUP_ID,
        ),
        kind: 'region',
        title: title || CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
        items: [],
      }
      nextGroups.push(group)
    }
    if (group.items.length >= MAX_ITEMS) continue
    group.items.push(created)
  }
  return nextGroups
}

function applyGroupsPatch(
  current: CreatePlan | null | undefined,
  patch: CreatePlanPatch,
): CreatePlanGroup[] {
  const currentGroups = createPlanRegionGroups(current)
  const usedItem = new Set<string>()
  const usedGroup = new Set<string>()
  const forceReplace =
    patch.replace === true || (!currentGroups.length && !current?.items.length)
  const patchItems = patch.items
  const sameLabels = Boolean(
    currentGroups.length &&
      patchItems?.length &&
      sameCreatePlanLabels(patchItems, flattenRegionItems(currentGroups)),
  )
  const replace = forceReplace && !sameLabels

  if (patch.groups?.length && replace) {
    const groups: CreatePlanGroup[] = []
    for (const row of patch.groups.slice(0, MAX_GROUPS)) {
      const next = normalizeGroup(row, usedGroup, usedItem)
      if (next) groups.push(next)
    }
    return groups.length ? groups : currentGroups
  }

  if (patch.groups?.length && current) {
    const byId = new Map(currentGroups.map((group) => [group.id, { ...group, items: [...group.items] }]))
    for (const group of currentGroups) {
      usedGroup.add(group.id)
      for (const item of group.items) usedItem.add(item.id)
    }
    for (const row of patch.groups.slice(0, MAX_GROUPS)) {
      const title = clip(sanitizeCreatePlanText(row.title || ''), MAX_LABEL)
      const existing =
        (row.id && byId.get(sanitizeCreatePlanText(row.id).slice(0, MAX_ID))) ||
        (title && [...byId.values()].find((group) => group.title === title))
      if (existing) {
        if (title) existing.title = title
        if (row.items?.length) {
          existing.items = applyItemPatchesToGroups(
            [{ ...existing }],
            row.items,
            usedItem,
          )[0]!.items
        }
        if (row.opinions) existing.opinions = normalizeOpinions(row.opinions)
        byId.set(existing.id, existing)
        continue
      }
      const created = normalizeGroup(row, usedGroup, usedItem)
      if (created) byId.set(created.id, created)
    }
    return [...byId.values()].slice(0, MAX_GROUPS)
  }

  if (patchItems && replace) {
    const buckets = new Map<string, CreatePlanPatchItem[]>()
    for (const row of patchItems) {
      const key =
        sanitizeCreatePlanText(row.groupId || row.groupTitle || '') ||
        CREATE_PLAN_FEATURES_GROUP_ID
      const list = buckets.get(key) ?? []
      list.push(row)
      buckets.set(key, list)
    }
    const groups: CreatePlanGroup[] = []
    for (const [key, rows] of buckets) {
      if (groups.length >= MAX_GROUPS) break
      const title =
        clip(
          sanitizeCreatePlanText(rows[0]?.groupTitle || ''),
          MAX_LABEL,
        ) || CREATE_PLAN_FEATURES_GROUP_TITLE_ZH
      const items: CreatePlanItem[] = []
      for (const row of rows.slice(0, MAX_ITEMS)) {
        const next = normalizeItem(row, usedItem)
        if (next) items.push(next)
      }
      if (!items.length) continue
      groups.push({
        id: nextItemId(usedGroup, key),
        kind: 'region',
        title,
        items,
      })
      usedGroup.add(groups[groups.length - 1]!.id)
    }
    return groups.length ? groups : currentGroups
  }

  if (patchItems && current) {
    for (const group of currentGroups) {
      usedGroup.add(group.id)
      for (const item of group.items) usedItem.add(item.id)
    }
    return applyItemPatchesToGroups(
      currentGroups.length
        ? currentGroups
        : [
            {
              id: CREATE_PLAN_FEATURES_GROUP_ID,
              kind: 'region',
              title: CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
              items: current.items,
            },
          ],
      patchItems.slice(0, MAX_ITEMS * MAX_GROUPS),
      usedItem,
    )
  }

  return currentGroups
}

export function createPlanSkipReasonError(
  current: CreatePlan | null | undefined,
  patch: CreatePlanPatch,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string | null {
  const rows = [
    ...(patch.items ?? []),
    ...(patch.groups ?? []).flatMap((group) => group.items ?? []),
  ]
  const existingItems = createPlanFeatureItems(current)
  for (const row of rows) {
    if (row.status !== 'dropped') continue
    const reason = sanitizeCreatePlanText(row.skipReason || '')
    if (reason) continue
    const existing = findCreatePlanItem(existingItems, row)
    if (existing?.skipReason?.trim()) continue
    return locale === 'en'
      ? 'Skipped items need skipReason.'
      : '跳过须写原因 skipReason。'
  }
  return null
}

function findCreatePlanItem(
  items: readonly CreatePlanItem[],
  row: CreatePlanPatchItem,
): CreatePlanItem | undefined {
  const id = sanitizeCreatePlanText(row.id || '').slice(0, MAX_ID)
  if (id) {
    const byId = items.find((item) => item.id === id)
    if (byId) return byId
    const idAsLabel = items.find((item) => item.label === id)
    if (idAsLabel) return idAsLabel
  }
  const label = sanitizeCreatePlanText(row.label || '')
  if (!label) return undefined
  const matches = items.filter((item) => item.label === label)
  return matches.length === 1 ? matches[0] : undefined
}

function sameCreatePlanLabels(
  left: readonly { label?: string }[],
  right: readonly { label?: string }[],
): boolean {
  return (
    collapsePlanLabels(left.map((row) => row.label || '').filter(Boolean)).join(
      '\n',
    ) ===
    collapsePlanLabels(right.map((row) => row.label || '').filter(Boolean)).join(
      '\n',
    )
  )
}

export function applyCreatePlanUpdate(
  current: CreatePlan | null | undefined,
  patch: CreatePlanPatch,
): CreatePlan {
  const now = Date.now()
  let groups = applyGroupsPatch(current, patch)
  const collapsed: CreatePlanGroup[] = []
  for (const group of groups) {
    const labels = collapsePlanLabels(group.items.map((row) => row.label))
    collapsed.push({
      ...group,
      items: remapItemsToCollapsedLabels(group.items, labels),
    })
  }
  groups = collapsed.filter((group) => group.items.length || group.title)
  const items = flattenRegionItems(groups)

  const goal = compactCreatePlanGoal(
    patch.goal ?? current?.goal ?? '',
    items.map((row) => row.label),
  )
  const outOfScope = Array.isArray(patch.outOfScope)
    ? patch.outOfScope
        .map((row) => clip(sanitizeCreatePlanText(row), MAX_LABEL))
        .filter(Boolean)
        .slice(0, MAX_OUT_OF_SCOPE)
    : current?.outOfScope

  const name =
    patch.name !== undefined
      ? clipPlanName(patch.name) ?? current?.name
      : current?.name
  const description =
    patch.description !== undefined
      ? clipPlanDescription(patch.description)
      : current?.description
  const icon =
    patch.icon !== undefined
      ? mergeCreatePlanIcon(current?.icon, patch.icon) ?? null
      : current?.icon ?? null
  const previewStatus =
    patch.previewStatus === 'done'
      ? current?.previewStatus ?? 'todo'
      : patch.previewStatus ?? current?.previewStatus ?? 'todo'
  const iconStatusRaw = patch.iconStatus ?? current?.iconStatus
  const iconStatus = iconStatusRaw === 'dropped' ? undefined : iconStatusRaw
  const labelsChanged =
    Boolean(current?.editionSealedAt) &&
    itemLabelsKey(items) !== itemLabelsKey(current?.items ?? [])
  const edition = labelsChanged
    ? createPlanEdition(current) + 1
    : createPlanEdition(current)
  const editionSealedAt = labelsChanged ? undefined : current?.editionSealedAt
  const nextPreview = labelsChanged ? 'todo' : previewStatus
  const provideActions =
    patch.provideActions !== undefined
      ? patch.provideActions
      : current?.provideActions
  const invokeActions =
    patch.invokeActions !== undefined
      ? patch.invokeActions
      : current?.invokeActions
  const structureReplaced = createPlanPatchReplacesStructure(patch)
  const next: CreatePlan = {
    goal,
    items,
    groups,
    ...(outOfScope?.length ? { outOfScope } : {}),
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    ...(icon ? { icon } : {}),
    ...(iconStatus ? { iconStatus } : {}),
    previewStatus: nextPreview,
    edition,
    ...(editionSealedAt ? { editionSealedAt } : {}),
    ...(current?.confirmedAt ? { confirmedAt: current.confirmedAt } : {}),
    ...(current?.executeRequestedAt
      ? { executeRequestedAt: current.executeRequestedAt }
      : {}),
    ...(provideActions !== undefined ? { provideActions } : {}),
    ...(invokeActions !== undefined ? { invokeActions } : {}),
    revision: (current?.revision ?? 0) + 1,
    updatedAt: now,
    seenRevision: current?.seenRevision,
    submittedRevision: (current?.revision ?? 0) + 1,
  }
  if (
    current?.editionRewritePending &&
    !(structureReplaced && hasUsableCreatePlan(next))
  ) {
    next.editionRewritePending = true
  }
  if (current && planContentEqual(current, next)) {
    // A full checklist resubmit can keep the same labels and statuses (bugfix).
    // That is still the rewrite: drop the hold even though the rows did not change.
    if (current.editionRewritePending && !next.editionRewritePending) {
      const kept: CreatePlan = { ...current, editionRewritePending: undefined }
      return {
        ...kept,
        revision: next.revision,
        updatedAt: next.updatedAt,
        submittedRevision: next.submittedRevision,
      }
    }
    return current
  }
  return sealCreatePlanExecuteIfReady(next)
}

export function markCreatePlanSeen(plan: CreatePlan): CreatePlan {
  if ((plan.seenRevision ?? 0) >= plan.revision) return plan
  return { ...plan, seenRevision: plan.revision }
}
