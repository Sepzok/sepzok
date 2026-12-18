import type {
  CreatePlanItemStatus,
  CreatePlanItem,
  CreatePlan,
} from './createPlanTypes.ts'
import { createPlanFeatureItems } from './createPlanTypes.ts'
import { hasUsableCreatePlan, isCreatePlanConfirmed } from './createPlanState.ts'
import {
  createPlanEdition,
  isCreatePlanEditionSealed,
  createPlanNameStatus,
  createPlanIconTickStatus,
} from './createPlanIdentity.ts'

export type CreatePlanOpenItem = {
  id: string
  label: string
}

export function createPlanCurrentItem(
  plan: CreatePlan | null | undefined,
): CreatePlanItem | null {
  if (!hasUsableCreatePlan(plan) || !plan) return null
  return (
    createPlanFeatureItems(plan).find((row) => row.status === 'doing') ??
    createPlanFeatureItems(plan).find((row) => row.status === 'todo') ??
    null
  )
}

export function createPlanOpenItems(
  plan: CreatePlan | null | undefined,
  opts?: { previewPassed?: boolean; locale?: 'zh-CN' | 'en' },
): CreatePlanOpenItem[] {
  if (!hasUsableCreatePlan(plan) || !plan) return []
  const en = opts?.locale === 'en'
  const open: CreatePlanOpenItem[] = []
  if (createPlanNameStatus(plan) === 'todo') {
    open.push({ id: 'name', label: en ? 'Name' : '名称' })
  }
  const iconTick = createPlanIconTickStatus(plan)
  if (iconTick !== 'done') {
    open.push({ id: 'icon', label: en ? 'Icon' : '图标' })
  }
  for (const row of createPlanFeatureItems(plan)) {
    if (row.status === 'todo' || row.status === 'doing') {
      open.push({ id: row.id, label: row.label })
    }
  }
  return open
}

/**
 * Finish-only open list. Mirrors `createPlanFinishItemsBlock` term by term, so
 * this list is non-empty exactly when finish would block:
 * - icon: only when the plan is usable and the icon is not ready (name never blocks);
 * - feature rows: todo / doing;
 * - dropped rows without a skipReason.
 * Voxel workspaces: finish blocks on the icon alone (see `execFinish`), so only icon.
 */
export function createPlanFinishOpenItems(
  plan: CreatePlan | null | undefined,
  opts?: { locale?: 'zh-CN' | 'en'; voxel?: boolean },
): CreatePlanOpenItem[] {
  if (!plan) return []
  const en = opts?.locale === 'en'
  const open: CreatePlanOpenItem[] = []
  if (opts?.voxel) {
    if (createPlanIconTickStatus(plan) !== 'done') {
      open.push({ id: 'icon', label: en ? 'Icon' : '图标' })
    }
    return open
  }
  if (hasUsableCreatePlan(plan) && createPlanIconTickStatus(plan) !== 'done') {
    open.push({ id: 'icon', label: en ? 'Icon' : '图标' })
  }
  for (const row of createPlanFeatureItems(plan)) {
    if (row.status === 'todo' || row.status === 'doing') {
      open.push({ id: row.id, label: row.label })
    } else if (row.status === 'dropped' && !row.skipReason?.trim()) {
      open.push({ id: row.id, label: row.label })
    }
  }
  return open
}

export function formatCreatePlanTickExample(
  plan: CreatePlan | null | undefined,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  if (!plan) return ''
  const ticks = createPlanFeatureItems(plan)
    .filter((row) => row.status === 'todo' || row.status === 'doing')
    .map((row) => ({ id: row.id, status: 'done' as const }))
  if (!ticks.length) return ''
  const args = JSON.stringify({ items: ticks })
  return locale === 'en'
    ? `To tick: update_create_plan ${args}`
    : `打勾：update_create_plan ${args}`
}

export function formatCreatePlanItemsLine(plan: CreatePlan): string {
  return JSON.stringify(
    createPlanFeatureItems(plan).map((row) => ({
      id: row.id,
      label: row.label,
      status: row.status,
      ...(row.skipReason ? { skipReason: row.skipReason } : {}),
      ...(row.needs?.length
        ? {
            needs: row.needs.map((need) => ({
              id: need.id,
              label: need.label,
              kind: need.kind,
            })),
          }
        : {}),
    })),
  )
}

export function formatCreatePlanToolReceipt(
  plan: CreatePlan,
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  const en = locale === 'en'
  const count = createPlanFeatureItems(plan).length
  const head = en
    ? `Updated the plan (${count} items). Items: ${formatCreatePlanItemsLine(plan)}.`
    : `已更新这版要有（${count} 项）。项：${formatCreatePlanItemsLine(plan)}。`
  const example = formatCreatePlanTickExample(plan, locale)
  return example ? `${head} ${example}` : head
}

export function formatCreatePlanOpenItemsMessage(
  plan: CreatePlan | null | undefined,
  opts?: { previewPassed?: boolean; locale?: 'zh-CN' | 'en' },
): string | null {
  return renderCreatePlanOpenItemsNag(createPlanOpenItems(plan, opts), plan, opts)
}

function renderCreatePlanOpenItemsNag(
  open: CreatePlanOpenItem[],
  plan: CreatePlan | null | undefined,
  opts?: { locale?: 'zh-CN' | 'en' },
): string | null {
  if (!open.length) return null
  const en = opts?.locale === 'en'
  const names = open.map((row) => row.label).join(en ? ', ' : '、')
  const example = formatCreatePlanTickExample(plan, en ? 'en' : 'zh-CN')
  const parts = [
    en
      ? `Still unchecked: ${names}.`
      : `还没勾：${names}。`,
  ]
  if (example) parts.push(example + (en ? '.' : '。'))
  return parts.join(en ? ' ' : '')
}

/** finish 场景的被拒信息：列表与 `createPlanFinishItemsBlock` 同源。 */
export function formatCreatePlanFinishOpenItemsMessage(
  plan: CreatePlan | null | undefined,
  opts?: { locale?: 'zh-CN' | 'en'; voxel?: boolean },
): string | null {
  return renderCreatePlanOpenItemsNag(createPlanFinishOpenItems(plan, opts), plan, opts)
}

export function appendCreatePlanOpenItemsReceipt(
  content: string,
  plan: CreatePlan | null | undefined,
  opts?: { previewPassed?: boolean; locale?: 'zh-CN' | 'en' },
): string {
  const nag = formatCreatePlanOpenItemsMessage(plan, opts)
  if (!nag) return content
  return `${content}\n${nag}`
}

/** finish 成功回执：只附带 finish 拦截条件会列出的项。 */
export function appendCreatePlanFinishOpenItemsReceipt(
  content: string,
  plan: CreatePlan | null | undefined,
  opts?: { locale?: 'zh-CN' | 'en'; voxel?: boolean },
): string {
  const nag = formatCreatePlanFinishOpenItemsMessage(plan, opts)
  if (!nag) return content
  return `${content}\n${nag}`
}

export function sealCreatePlanEdition(
  plan: CreatePlan,
  at = Date.now(),
): CreatePlan {
  if (plan.editionSealedAt) return plan
  return { ...plan, editionSealedAt: at, edition: createPlanEdition(plan) }
}

function cloneCreatePlanItems(
  items: CreatePlan['items'],
): CreatePlan['items'] {
  return items.map((row) => ({
    ...row,
    ...(row.needs?.length
      ? { needs: row.needs.map((need) => ({ ...need })) }
      : {}),
    ...(row.opinions?.length
      ? { opinions: row.opinions.map((op) => ({ ...op })) }
      : {}),
  }))
}

function cloneCreatePlanGroups(
  groups: CreatePlan['groups'],
): CreatePlan['groups'] {
  if (!groups?.length) return groups
  return groups.map((group) => ({
    ...group,
    items: cloneCreatePlanItems(group.items),
    ...(group.opinions?.length
      ? { opinions: group.opinions.map((op) => ({ ...op })) }
      : {}),
  }))
}

export function openNextCreatePlanEdition(plan: CreatePlan): CreatePlan {
  if (!isCreatePlanEditionSealed(plan)) return plan
  const now = Date.now()
  const revision = plan.revision + 1
  return {
    ...plan,
    items: cloneCreatePlanItems(plan.items),
    groups: cloneCreatePlanGroups(plan.groups),
    edition: createPlanEdition(plan) + 1,
    editionSealedAt: undefined,
    editionRewritePending: true,
    previewStatus: 'todo',
    revision,
    updatedAt: now,
    submittedRevision: revision,
  }
}

export function markCreatePlanPreviewPassed(plan: CreatePlan): CreatePlan {
  if (plan.previewStatus === 'dropped' || plan.previewStatus === 'done') {
    return plan
  }
  return { ...plan, previewStatus: 'done' }
}

export function setCreatePlanPreviewStatus(
  plan: CreatePlan,
  status: CreatePlanItemStatus,
): CreatePlan {
  if (plan.previewStatus === status) return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    previewStatus: status,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}

export function setCreatePlanIconStatus(
  plan: CreatePlan,
  status: CreatePlanItemStatus,
): CreatePlan {
  if (plan.iconStatus === status) return plan
  const revision = plan.revision + 1
  return {
    ...plan,
    iconStatus: status,
    revision,
    updatedAt: Date.now(),
    seenRevision: revision,
    submittedRevision: plan.submittedRevision ?? plan.revision,
  }
}

export function createPlanFeatureItemsOpen(
  plan: CreatePlan | null | undefined,
): boolean {
  return createPlanFeatureItems(plan).some(
    (row) => row.status === 'todo' || row.status === 'doing',
  )
}

export function createPlanDroppedMissingReason(
  plan: CreatePlan | null | undefined,
): boolean {
  return createPlanFeatureItems(plan).some(
    (row) => row.status === 'dropped' && !row.skipReason?.trim(),
  )
}

export function createPlanFinishItemsBlock(
  plan: CreatePlan | null | undefined,
): boolean {
  if (hasUsableCreatePlan(plan) && createPlanIconTickStatus(plan) !== 'done') {
    return true
  }
  return createPlanFeatureItemsOpen(plan) || createPlanDroppedMissingReason(plan)
}

/** Voxel first versions skip the 2-item usable-plan rule; they still need a painted catalog icon. */
export function createPlanIconFinishBlock(
  plan: CreatePlan | null | undefined,
): boolean {
  return createPlanIconTickStatus(plan) !== 'done'
}

export function formatCreatePlanIconRequiredMessage(
  locale: 'zh-CN' | 'en' = 'zh-CN',
): string {
  return locale === 'en' ? 'Still unchecked: Icon.' : '还没勾：图标。'
}

/**
 * Host signal: a confirmed, usable plan still has open checkboxes.
 * No plan / not confirmed / placeholder items → false (nothing to wait on).
 */
export function createPlanHasOpenChecklist(
  plan: CreatePlan | null | undefined,
): boolean {
  if (!isCreatePlanConfirmed(plan) || !hasUsableCreatePlan(plan)) return false
  return createPlanFinishItemsBlock(plan)
}
