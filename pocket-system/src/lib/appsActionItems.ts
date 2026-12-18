import { personalActionAllowed } from './personalWeb.ts'
import { insertAdvancedInspectActions } from './library/advancedInspect.ts'

/** Use → name/icon → named submenus → delete. Inspect is inserted before delete. */
export const APPS_ACTION_SHEET_IDS = [
  'open',
  'edit',
  'rename',
  'setIcon',
  'pin',
  'reposition',
  'category',
  'favorite',
  'share',
  'shareMine',
  'packApk',
  'exportWeb',
  'importBackup',
  'castDisplay',
  'officialRepair',
  'reportApp',
  'export',
  'copy',
  'createPrompt',
  'delete',
] as const

export type AppsActionSheetId = (typeof APPS_ACTION_SHEET_IDS)[number]

export type AppsActionGroupId =
  | 'use'
  | 'look'
  | 'organize'
  | 'share'
  | 'feedback'
  | 'inspect'
  | 'danger'

export type AppsActionSubmenuId = 'organize' | 'share' | 'feedback' | 'inspect'

export const APPS_ACTION_SUBMENU_ORDER: readonly AppsActionSubmenuId[] = [
  'organize',
  'share',
  'feedback',
  'inspect',
]

export const APPS_ACTION_ITEM_GROUP: Record<AppsActionSheetId, AppsActionGroupId> =
  {
    open: 'use',
    edit: 'use',
    rename: 'look',
    setIcon: 'look',
    pin: 'organize',
    reposition: 'organize',
    category: 'organize',
    favorite: 'organize',
    share: 'share',
    shareMine: 'share',
    packApk: 'share',
    exportWeb: 'share',
    importBackup: 'share',
    castDisplay: 'share',
    officialRepair: 'feedback',
    reportApp: 'feedback',
    export: 'share',
    copy: 'share',
    createPrompt: 'share',
    delete: 'danger',
  }

export const APPS_ACTION_ITEM_SUBMENU: Partial<
  Record<AppsActionSheetId, AppsActionSubmenuId>
> = {
  pin: 'organize',
  reposition: 'organize',
  category: 'organize',
  favorite: 'organize',
  share: 'share',
  shareMine: 'share',
  packApk: 'share',
  exportWeb: 'share',
  importBackup: 'share',
  castDisplay: 'share',
  export: 'share',
  copy: 'share',
  createPrompt: 'share',
  officialRepair: 'feedback',
  reportApp: 'feedback',
}

export const APPS_ACTION_INSPECT_SUBMENU_IDS = [
  'permissions',
  'inspectCode',
  'inspectData',
] as const

export function appsActionSubmenu(
  id: string,
): AppsActionSubmenuId | undefined {
  if ((APPS_ACTION_INSPECT_SUBMENU_IDS as readonly string[]).includes(id)) {
    return 'inspect'
  }
  return APPS_ACTION_ITEM_SUBMENU[id as AppsActionSheetId]
}

export const APP_PERMISSIONS_ACTION_ID = 'permissions' as const

/** Permissions stays in the inspect group even when view-code/data are off. */
export function withAppPermissionsInspectItem<T extends { id: string }>(
  inspectItems: T[],
  permissions: T,
): T[] {
  return [
    permissions,
    ...inspectItems.filter((item) => item.id !== APP_PERMISSIONS_ACTION_ID),
  ]
}

export type AppsActionItemSpec = {
  id: AppsActionSheetId
  label: string
  danger?: boolean
  group?: string
  groupLabel?: string
  priority?: boolean
  submenu?: AppsActionSubmenuId
}

export function buildAppsActionItems(
  labels: Record<AppsActionSheetId, string>,
  groupLabels?: Partial<Record<AppsActionGroupId, string>>,
): AppsActionItemSpec[] {
  return APPS_ACTION_SHEET_IDS.filter(personalActionAllowed).map((id) => {
    const group = APPS_ACTION_ITEM_GROUP[id]
    const groupLabel = groupLabels?.[group]
    const submenu = appsActionSubmenu(id)
    return {
      id,
      label: labels[id],
      group,
      ...(groupLabel ? { groupLabel } : {}),
      ...(id === 'open' ? { priority: true as const } : {}),
      ...(id === 'delete' ? { danger: true as const } : {}),
      ...(submenu ? { submenu } : {}),
    }
  })
}

export type ActionSheetSubmenuBucket<T> = {
  id: AppsActionSubmenuId
  items: T[]
}

export function splitActionSheetItems<
  T extends { id?: string; submenu?: string },
>(items: T[]): { visible: T[]; submenus: ActionSheetSubmenuBucket<T>[] } {
  const visible: T[] = []
  const buckets = new Map<AppsActionSubmenuId, T[]>()
  for (const item of items) {
    const submenu =
      item.submenu &&
      (APPS_ACTION_SUBMENU_ORDER as readonly string[]).includes(item.submenu)
        ? (item.submenu as AppsActionSubmenuId)
        : appsActionSubmenu(item.id ?? '')
    if (submenu) {
      const list = buckets.get(submenu)
      if (list) list.push(item)
      else buckets.set(submenu, [item])
    } else {
      visible.push(item)
    }
  }
  const submenus: ActionSheetSubmenuBucket<T>[] = []
  for (const id of APPS_ACTION_SUBMENU_ORDER) {
    const submenuItems = buckets.get(id)
    if (submenuItems?.length) submenus.push({ id, items: submenuItems })
  }
  return { visible, submenus }
}

/** Drop update rows that already have a hero button on the detail page. */
export function omitHeroOfficialUpdates<T extends { id: string }>(
  items: T[],
  flags: {
    showCheck: boolean
    showFollow: boolean
    showRestorePrevious?: boolean
  },
): T[] {
  return items.filter((item) => {
    if (flags.showCheck && item.id === 'checkOfficialUpdate') return false
    if (flags.showFollow && item.id === 'followOfficialUpdate') return false
    if (flags.showRestorePrevious && item.id === 'restorePrevious') return false
    return true
  })
}

export const APP_ACTION_PRIORITY_GROUP = 'use'

export type OfficialUpdateActionId =
  | 'checkOfficialUpdate'
  | 'followOfficialUpdate'
  | 'restorePrevious'
  | 'restoreOlder'

/** Official-copy update actions: after Open/Edit, still their own group. */
export function officialUpdateActionIds(flags: {
  canCheck: boolean
  needsUpdate: boolean
  /** Default true: menu always offers restore; click looks up the sidecar. */
  offerRestore?: boolean
}): OfficialUpdateActionId[] {
  const ids: OfficialUpdateActionId[] = []
  if (flags.needsUpdate) ids.push('followOfficialUpdate')
  else if (flags.canCheck) ids.push('checkOfficialUpdate')
  if (flags.offerRestore !== false) {
    ids.push('restorePrevious')
    ids.push('restoreOlder')
  }
  return ids
}

function afterPrimaryUseIndex<T extends { id: string }>(items: T[]): number {
  let insertAt = 0
  for (const item of items) {
    if (item.id === 'open' || item.id === 'edit') insertAt += 1
    else break
  }
  return insertAt
}

export function assembleAppActionSheetItems<T extends { id: string }>(input: {
  updateItems: T[]
  mainItems: T[]
  inspectItems: T[]
}): T[] {
  const withInspect = insertAdvancedInspectActions(
    input.mainItems,
    input.inspectItems,
  )
  if (input.updateItems.length === 0) return withInspect
  const insertAt = afterPrimaryUseIndex(withInspect)
  return [
    ...withInspect.slice(0, insertAt),
    ...input.updateItems,
    ...withInspect.slice(insertAt),
  ]
}

/** Apps-surface plus menu: create first, then layout, then organize, then inspect. */
export const APPS_SURFACE_MORE_IDS = [
  'create',
  'layoutGrid',
  'layoutList',
  'multiSelect',
  'categories',
  'assistant',
  'archived',
  'permissions',
  'inspectCode',
] as const

export type AppsSurfaceMoreId = (typeof APPS_SURFACE_MORE_IDS)[number]

export type AppsSurfaceMoreGroupId = 'organize' | 'inspect'

export const APPS_SURFACE_MORE_GROUP: Record<AppsSurfaceMoreId, AppsSurfaceMoreGroupId> = {
  create: 'organize',
  layoutGrid: 'organize',
  layoutList: 'organize',
  multiSelect: 'organize',
  categories: 'organize',
  assistant: 'organize',
  archived: 'organize',
  permissions: 'inspect',
  inspectCode: 'inspect',
}

export type AppsSurfaceMoreItemSpec = {
  id: AppsSurfaceMoreId
  label: string
  group: AppsSurfaceMoreGroupId
  groupLabel?: string
}

export function buildAppsSurfaceMoreItems(
  labels: Record<AppsSurfaceMoreId, string>,
  opts?: {
    layout?: 'grid' | 'list'
    groupLabels?: Partial<Record<AppsSurfaceMoreGroupId, string>>
  },
): AppsSurfaceMoreItemSpec[] {
  const layout = opts?.layout === 'list' ? 'list' : 'grid'
  return APPS_SURFACE_MORE_IDS.filter((id) => {
    if (id === 'layoutGrid') return layout === 'list'
    if (id === 'layoutList') return layout === 'grid'
    return true
  }).map((id) => {
    const group = APPS_SURFACE_MORE_GROUP[id]
    const groupLabel = opts?.groupLabels?.[group]
    return {
      id,
      label: labels[id],
      group,
      ...(groupLabel ? { groupLabel } : {}),
    }
  })
}

export type AppsListGesture =
  | 'primary'
  | 'toggle'
  | 'enter-select'
  | 'enter-manage'
  | 'ignore'

/** Apps page: tap opens. Manage is a dock menu action. Recycle bin keeps multi-select. */
export function resolveAppsListGesture(input: {
  selectMode: boolean
  manage?: boolean
  archived?: boolean
  kind: 'tap' | 'long-press'
}): AppsListGesture {
  if (input.selectMode) return input.kind === 'tap' ? 'toggle' : 'ignore'
  if (input.kind !== 'long-press') return 'primary'
  if (input.archived) return 'enter-select'
  return 'ignore'
}
