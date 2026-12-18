import type { AppIcon } from '../../types.ts'
import type {
  CreatePlanItemStatus,
  CreatePlanNeed,
  CreatePlanOpinion,
  CreatePlanItem,
  CreatePlanGroup,
  CreatePlan,
} from './createPlanTypes.ts'
import {
  MAX_GOAL,
  MAX_LABEL,
  MAX_ITEMS,
  MAX_GROUPS,
  MAX_SKIP_REASON,
  MAX_NEEDS,
  MAX_OPINIONS,
  CREATE_PLAN_FEATURES_GROUP_ID,
  CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
  createPlanRegionGroups,
  createPlanFeatureItems,
  flattenRegionItems,
} from './createPlanTypes.ts'
import {
  clipPlanName,
  clipPlanDescription,
  sanitizeCreatePlanText,
  clip,
} from './createPlanText.ts'
import { itemLabelsKey } from './createPlanState.ts'
import { createPlanEdition, isCreatePlanEditionSealed } from './createPlanIdentity.ts'
import { nextItemId, normalizeItem } from './createPlanPatch.ts'

function bumpPlan(
  plan: CreatePlan,
  items: CreatePlanItem[],
  groups?: CreatePlanGroup[],
): CreatePlan {
  const nextGroups = groups ?? createPlanRegionGroups({ ...plan, items })
  const nextItems = flattenRegionItems(nextGroups)
  const revision = plan.revision + 1
  const labelsChanged =
    isCreatePlanEditionSealed(plan) &&
    itemLabelsKey(nextItems) !== itemLabelsKey(createPlanFeatureItems(plan))
  const next: CreatePlan = {
    ...plan,
    items: nextItems,
    groups: nextGroups,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
    edition: labelsChanged ? createPlanEdition(plan) + 1 : createPlanEdition(plan),
    previewStatus: labelsChanged ? 'todo' : plan.previewStatus,
  }
  if (labelsChanged) delete next.editionSealedAt
  return next
}

function mapFeatureItems(
  plan: CreatePlan,
  mapper: (row: CreatePlanItem, group: CreatePlanGroup) => CreatePlanItem,
): CreatePlan {
  const groups = createPlanRegionGroups(plan).map((group) => ({
    ...group,
    items: group.items.map((row) => mapper(row, group)),
  }))
  return bumpPlan(plan, flattenRegionItems(groups), groups)
}

export function addCreatePlanItem(
  plan: CreatePlan,
  label: string,
  groupId?: string,
): CreatePlan {
  const groups = createPlanRegionGroups(plan)
  const target =
    (groupId && groups.find((group) => group.id === groupId)) ||
    groups[groups.length - 1]
  if (target && target.items.length >= MAX_ITEMS) return plan
  const used = new Set(createPlanFeatureItems(plan).map((row) => row.id))
  const next = normalizeItem({ label }, used)
  if (!next) return plan
  if (createPlanFeatureItems(plan).some((row) => row.label === next.label)) {
    return plan
  }
  if (!target) {
    return bumpPlan(
      plan,
      [next],
      [
        {
          id: CREATE_PLAN_FEATURES_GROUP_ID,
          kind: 'region',
          title: CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
          items: [next],
        },
      ],
    )
  }
  const nextGroups = groups.map((group) =>
    group.id === target.id ? { ...group, items: [...group.items, next] } : group,
  )
  return bumpPlan(plan, flattenRegionItems(nextGroups), nextGroups)
}

export function addCreatePlanGroup(
  plan: CreatePlan,
  title: string,
): CreatePlan {
  const groups = createPlanRegionGroups(plan)
  if (groups.length >= MAX_GROUPS) return plan
  const nextTitle = clip(sanitizeCreatePlanText(title), MAX_LABEL)
  if (!nextTitle) return plan
  if (groups.some((group) => group.title === nextTitle)) return plan
  const used = new Set(groups.map((group) => group.id))
  const nextGroups = [
    ...groups,
    {
      id: nextItemId(used, nextTitle),
      kind: 'region' as const,
      title: nextTitle,
      items: [],
    },
  ]
  return bumpPlan(plan, flattenRegionItems(nextGroups), nextGroups)
}

export function removeCreatePlanItem(
  plan: CreatePlan,
  itemId: string,
): CreatePlan {
  const groups = createPlanRegionGroups(plan).map((group) => ({
    ...group,
    items: group.items.filter((row) => row.id !== itemId),
  }))
  if (
    flattenRegionItems(groups).length === createPlanFeatureItems(plan).length
  ) {
    return plan
  }
  return bumpPlan(plan, flattenRegionItems(groups), groups)
}

export function setCreatePlanItemLabel(
  plan: CreatePlan,
  itemId: string,
  label: string,
): CreatePlan {
  const nextLabel = clip(sanitizeCreatePlanText(label), MAX_LABEL)
  if (!nextLabel) return plan
  let changed = false
  const next = mapFeatureItems(plan, (row) => {
    if (row.id !== itemId || row.label === nextLabel) return row
    changed = true
    return { ...row, label: nextLabel }
  })
  return changed ? next : plan
}

export function setCreatePlanItemStatus(
  plan: CreatePlan,
  itemId: string,
  status: CreatePlanItemStatus,
  skipReason?: string,
): CreatePlan {
  let changed = false
  const reason = clip(sanitizeCreatePlanText(skipReason || ''), MAX_SKIP_REASON)
  if (status === 'dropped' && !reason) return plan
  const next = mapFeatureItems(plan, (row) => {
    if (row.id !== itemId) return row
    if (row.status === status && (status !== 'dropped' || row.skipReason === reason)) {
      return row
    }
    changed = true
    const updated: CreatePlanItem = { ...row, status }
    if (status === 'dropped') updated.skipReason = reason
    else delete updated.skipReason
    return updated
  })
  return changed ? next : plan
}

export function setCreatePlanGroupTitle(
  plan: CreatePlan,
  groupId: string,
  title: string,
): CreatePlan {
  const nextTitle = clip(sanitizeCreatePlanText(title), MAX_LABEL)
  if (!nextTitle) return plan
  const groups = createPlanRegionGroups(plan)
  let changed = false
  const nextGroups = groups.map((group) => {
    if (group.id !== groupId || group.title === nextTitle) return group
    changed = true
    return { ...group, title: nextTitle }
  })
  return changed ? bumpPlan(plan, flattenRegionItems(nextGroups), nextGroups) : plan
}

export function setCreatePlanGroupDescription(
  plan: CreatePlan,
  groupId: string,
  description: string,
): CreatePlan {
  const nextDesc = clip(sanitizeCreatePlanText(description), 200) || undefined
  const groups = createPlanRegionGroups(plan)
  let changed = false
  const nextGroups = groups.map((group) => {
    if (group.id !== groupId || group.description === nextDesc) return group
    changed = true
    const updated = { ...group }
    if (nextDesc) updated.description = nextDesc
    else delete updated.description
    return updated
  })
  return changed ? bumpPlan(plan, flattenRegionItems(nextGroups), nextGroups) : plan
}

export function removeCreatePlanGroup(
  plan: CreatePlan,
  groupId: string,
): CreatePlan {
  const groups = createPlanRegionGroups(plan).filter((group) => group.id !== groupId)
  if (groups.length === createPlanRegionGroups(plan).length) return plan
  return bumpPlan(plan, flattenRegionItems(groups), groups)
}

export function setCreatePlanItemNeeds(
  plan: CreatePlan,
  itemId: string,
  needs: CreatePlanNeed[],
): CreatePlan {
  const clipped = needs.slice(0, MAX_NEEDS)
  let changed = false
  const next = mapFeatureItems(plan, (row) => {
    if (row.id !== itemId) return row
    changed = true
    const updated: CreatePlanItem = { ...row }
    if (clipped.length) updated.needs = clipped
    else delete updated.needs
    return updated
  })
  return changed ? next : plan
}

export function setCreatePlanItemOpinions(
  plan: CreatePlan,
  itemId: string,
  opinions: CreatePlanOpinion[],
): CreatePlan {
  const clipped = opinions.slice(0, MAX_OPINIONS)
  let changed = false
  const next = mapFeatureItems(plan, (row) => {
    if (row.id !== itemId) return row
    changed = true
    const updated: CreatePlanItem = { ...row }
    if (clipped.length) updated.opinions = clipped
    else delete updated.opinions
    return updated
  })
  return changed ? next : plan
}

export function setCreatePlanGroupOpinions(
  plan: CreatePlan,
  groupId: string,
  opinions: CreatePlanOpinion[],
): CreatePlan {
  const clipped = opinions.slice(0, MAX_OPINIONS)
  const groups = createPlanRegionGroups(plan)
  let changed = false
  const nextGroups = groups.map((group) => {
    if (group.id !== groupId) return group
    changed = true
    const updated: CreatePlanGroup = { ...group }
    if (clipped.length) updated.opinions = clipped
    else delete updated.opinions
    return updated
  })
  return changed ? bumpPlan(plan, flattenRegionItems(nextGroups), nextGroups) : plan
}

export function setCreatePlanNeedOpinions(
  plan: CreatePlan,
  itemId: string,
  needId: string,
  opinions: CreatePlanOpinion[],
): CreatePlan {
  const clipped = opinions.slice(0, MAX_OPINIONS)
  let changed = false
  const next = mapFeatureItems(plan, (row) => {
    if (row.id !== itemId || !row.needs?.length) return row
    const needs = row.needs.map((need) => {
      if (need.id !== needId) return need
      const prev = JSON.stringify(need.opinions || [])
      if (prev === JSON.stringify(clipped)) return need
      changed = true
      const updated: CreatePlanNeed = { ...need }
      if (clipped.length) updated.opinions = clipped
      else delete updated.opinions
      return updated
    })
    return changed ? { ...row, needs } : row
  })
  return changed ? next : plan
}

export function setCreatePlanMetaOpinions(
  plan: CreatePlan,
  opinions: CreatePlanOpinion[],
): CreatePlan {
  const clipped = opinions.slice(0, MAX_OPINIONS)
  if (JSON.stringify(plan.opinions || []) === JSON.stringify(clipped)) return plan
  const revision = plan.revision + 1
  const next: CreatePlan = {
    ...plan,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
  if (clipped.length) next.opinions = clipped
  else delete next.opinions
  return next
}

export function cloneCreatePlan(plan: CreatePlan): CreatePlan {
  return JSON.parse(JSON.stringify(plan)) as CreatePlan
}

export function setCreatePlanGoal(plan: CreatePlan, goal: string): CreatePlan {
  const nextGoal = clip(sanitizeCreatePlanText(goal), MAX_GOAL)
  if (!nextGoal || nextGoal === plan.goal) return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    goal: nextGoal,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}

export function setCreatePlanName(plan: CreatePlan, name: string): CreatePlan {
  const nextName = clipPlanName(name)
  if (!nextName || nextName === plan.name) return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    name: nextName,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}

export function setCreatePlanDescription(
  plan: CreatePlan,
  description: string,
): CreatePlan {
  const next = clipPlanDescription(description)
  if (next === (plan.description || undefined)) return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    description: next,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}

export function setCreatePlanIcon(
  plan: CreatePlan,
  icon: AppIcon | null | undefined,
): CreatePlan {
  const next = icon ?? null
  const same =
    (plan.icon?.id ?? '') === (next?.id ?? '') &&
    (plan.icon?.color || '') === (next?.color || '') &&
    (plan.icon?.background || '') === (next?.background || '') &&
    Boolean(plan.icon) === Boolean(next)
  if (same && plan.iconStatus !== 'dropped') return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    icon: next,
    iconStatus: plan.iconStatus === 'dropped' ? 'todo' : plan.iconStatus,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}
