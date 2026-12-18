import type { AppIcon } from '../../types.ts'
import type { CreatePlanInvokeAction } from '../createGuide/ideaAppActions.ts'

export type CreatePlanHintScope = {
  provideActions?: boolean
  invokeActions?: CreatePlanInvokeAction[]
  actionHints?: string
}

export const CREATE_PLAN_ITEM_STATUSES = [
  'todo',
  'doing',
  'done',
  'dropped',
] as const

export type CreatePlanItemStatus = (typeof CREATE_PLAN_ITEM_STATUSES)[number]

export type CreatePlanNeedKind = 'capability' | 'permission'

export type CreatePlanNeed = {
  id: string
  label: string
  kind: CreatePlanNeedKind
  opinions?: CreatePlanOpinion[]
}

export type CreatePlanOpinion = {
  id: string
  label: string
}

export type CreatePlanItem = {
  id: string
  label: string
  status: CreatePlanItemStatus
  skipReason?: string
  needs?: CreatePlanNeed[]
  opinions?: CreatePlanOpinion[]
}

export type CreatePlanGroupKind = 'meta' | 'region'

export type CreatePlanGroup = {
  id: string
  kind: CreatePlanGroupKind
  title: string
  items: CreatePlanItem[]
  /** Unstructured prose under this region. */
  description?: string
  opinions?: CreatePlanOpinion[]
}

export type CreatePlan = {
  goal: string
  items: CreatePlanItem[]
  /** Region groups (meta is synthesized in UI from name/icon/description). */
  groups?: CreatePlanGroup[]
  outOfScope?: string[]
  /** Short launcher name. Host applies this on confirm. */
  name?: string
  /** Optional launcher description. Host applies this on confirm. */
  description?: string
  /** Catalog icon. Every plan needs an id plus stroke and tile colors. */
  icon?: AppIcon | null
  /** When the user confirmed this plan and making started. */
  confirmedAt?: number
  /** User asked to start before a usable plan existed. App files unlock after two checkable steps. */
  executeRequestedAt?: number
  /** User-visible 第 N 版. Not revision (every checklist edit). */
  edition?: number
  /** Set when a write-delivery finish sealed this edition. */
  editionSealedAt?: number
  /** Copied next edition awaits update_create_plan full rewrite before app writes. */
  editionRewritePending?: boolean
  /** Preview / tests row. Host ticks done after a real check_preview pass. */
  previewStatus?: CreatePlanItemStatus
  /** Legacy skip flag. Dropped is ignored; every plan still needs an icon. */
  iconStatus?: CreatePlanItemStatus
  revision: number
  updatedAt: number
  seenRevision?: number
  /** Last revision sent to the model. Missing = treat current as already submitted. */
  submittedRevision?: number
  /** Opinions on the synthesized meta group (name / icon / description). */
  opinions?: CreatePlanOpinion[]
  /** This app should expose callable actions (quickActions / input ports). */
  provideActions?: boolean
  /** Installed light-app routes this app should invoke after grant. */
  invokeActions?: CreatePlanInvokeAction[]
}

export type CreatePlanSeedInput = {
  text?: string
  recap?: string
}

export type CreatePlanPatchNeed = {
  id?: string
  label?: string
  kind?: string
  opinions?: CreatePlanPatchOpinion[]
}

export type CreatePlanPatchOpinion = {
  id?: string
  label?: string
}

export type CreatePlanPatchItem = {
  id?: string
  label?: string
  status?: string
  skipReason?: string
  needs?: CreatePlanPatchNeed[]
  opinions?: CreatePlanPatchOpinion[]
  groupId?: string
  groupTitle?: string
}

export type CreatePlanPatchGroup = {
  id?: string
  kind?: string
  title?: string
  items?: CreatePlanPatchItem[]
  opinions?: CreatePlanPatchOpinion[]
}

export type CreatePlanPatch = {
  goal?: string
  items?: CreatePlanPatchItem[]
  groups?: CreatePlanPatchGroup[]
  outOfScope?: string[]
  name?: string
  description?: string
  icon?: AppIcon | null
  previewStatus?: CreatePlanItemStatus
  iconStatus?: CreatePlanItemStatus
  provideActions?: boolean
  invokeActions?: CreatePlanInvokeAction[]
  replace?: boolean
}

export const MAX_GOAL = 80
export const MAX_LABEL = 80
export const CREATE_PLAN_MAX_ITEMS = 8
export const CREATE_PLAN_MAX_ITEMS_PER_GROUP = 8
export const CREATE_PLAN_MAX_GROUPS = 5
export const MAX_ITEMS = CREATE_PLAN_MAX_ITEMS_PER_GROUP
export const MAX_GROUPS = CREATE_PLAN_MAX_GROUPS
export const MAX_OUT_OF_SCOPE = 6
export const MAX_ID = 32
export const MAX_SKIP_REASON = 80
export const MAX_NEEDS = 6
export const MAX_OPINIONS = 8
export const CREATE_PLAN_FEATURES_GROUP_ID = 'features'
export const CREATE_PLAN_FEATURES_GROUP_TITLE_ZH = '功能'
export const CREATE_PLAN_META_GROUP_ID = 'meta'

export const CREATE_PLAN_STARTER_ITEM_ZH = '做出可玩的第一版'
export const CREATE_PLAN_STARTER_ITEM_EN = 'Ship a playable first version'

export const MAKE_PREF_WORDS_RE =
  /竖着玩|竖起手机|竖屏|横屏|横着玩|浅色|深色|平面\s*2D|\b2D\b|\b3D\b|portrait|landscape/gi

export const ADOPT_PREFIX_RE =
  /^(开始制作|就用这个|就这个|用这个|start making|use this idea)\s*[:：]?\s*/i

export const TECH_TOKEN_RE =
  /\b(?:localStorage|IndexedDB|write_file|edit_file|delete_file|check_preview|update_task_brief|update_create_plan|update_idea|adopt_idea|ask_user|set_meta|suggest_idea|index\.html|main\.js|store\.js)\b/gi
export const PATH_RE = /(?:^|[\s/])[\w./-]+\.(?:html|js|mjs|css|json|ts|tsx|md)\b/gi

export function isCreatePlanItemStatus(
  value: string | undefined,
): value is CreatePlanItemStatus {
  return (
    value === 'todo' ||
    value === 'doing' ||
    value === 'done' ||
    value === 'dropped'
  )
}

export function isCreatePlanNeedKind(
  value: string | undefined,
): value is CreatePlanNeedKind {
  return value === 'capability' || value === 'permission'
}

/** Localize the host's default heading without changing the saved document. */
export function displayPlanGroup<T extends { title: string }>(group: T, features: string): T {
  return group.title === CREATE_PLAN_FEATURES_GROUP_TITLE_ZH
    ? { ...group, title: features }
    : group
}

export function createPlanRegionGroups(
  plan: CreatePlan | null | undefined,
): CreatePlanGroup[] {
  if (!plan) return []
  const fromGroups = (plan.groups ?? []).filter(
    (group) => group.kind !== 'meta' && group.title.trim(),
  )
  const groupItems = fromGroups.flatMap((group) => group.items)
  if (fromGroups.length && groupItems.length) return fromGroups
  if (!plan.items.length) return fromGroups
  return [
    {
      id: CREATE_PLAN_FEATURES_GROUP_ID,
      kind: 'region',
      title: CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
      items: plan.items,
    },
  ]
}

export function createPlanFeatureItems(
  plan: CreatePlan | null | undefined,
): CreatePlanItem[] {
  const groups = plan?.groups
  if (groups?.length) {
    const fromGroups = groups
      .filter((group) => group.kind !== 'meta')
      .flatMap((group) => group.items)
    if (fromGroups.length) return fromGroups
  }
  return plan?.items ?? []
}

export function flattenRegionItems(groups: readonly CreatePlanGroup[]): CreatePlanItem[] {
  return groups
    .filter((group) => group.kind !== 'meta')
    .flatMap((group) => group.items)
}
