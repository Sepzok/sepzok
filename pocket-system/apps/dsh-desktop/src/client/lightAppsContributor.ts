import { fetchDataRoot } from './bridgeClient.ts'

export const LIGHT_APPS_PROJECT_ID = 'sepzok:light-apps'
/** Mirrored root folder id (same as project); click Sepzok selects this, not 我的. */
export const LIGHT_APPS_FOLDER_ID = LIGHT_APPS_PROJECT_ID
/** Phone space home (client_action from modules/sepzok). */
export const LIGHT_APP_VIEW_ID = 'sepzok-phone'
/** Desktop space home (client_action). */
export const SEPZOK_DESKTOP_VIEW_ID = 'sepzok-desktop'
/** Node lifecycle view (client_action). */
export const SEPZOK_NODE_VIEW_ID = 'sepzok-node'
/** 我的 / 互联：3栏（左列表 / 中对话 / 右管理+运行）— legacy; not a parallel root. */
export const SEPZOK_SCOPE_VIEW_ID = 'sepzok-scope'

/** Installed-module client actions for space home shells. */
export const SEPZOK_ROOT_VIEW_IDS: readonly string[] = [
  SEPZOK_DESKTOP_VIEW_ID,
  LIGHT_APP_VIEW_ID,
  SEPZOK_NODE_VIEW_ID,
]

/** 我的 / 互联：仅 3栏 scope，不用根上那套 phone/desktop. */
export const SEPZOK_SCOPE_FOLDER_VIEW_IDS: readonly string[] = [SEPZOK_SCOPE_VIEW_ID]

/** @deprecated use SEPZOK_ROOT_VIEW_IDS / SEPZOK_SCOPE_FOLDER_VIEW_IDS */
export const SEPZOK_AVAILABLE_VIEW_IDS: readonly string[] = SEPZOK_ROOT_VIEW_IDS

/** 「我的」：本人设备融合后的应用库（原本机文件夹 id，避免打散已保存选中）. */
export const LOCAL_FOLDER_ID = 'sepzok:light-apps:local'
export const MINE_FOLDER_ID = LOCAL_FOLDER_ID
export const LINKED_FOLDER_ID = 'sepzok:light-apps:linked'
/**
 * 旧「云端」文件夹 id。不再出现在左轨；激活时归到「我的」。
 * @deprecated use MINE_FOLDER_ID
 */
export const CLOUD_FOLDER_ID = 'sepzok:light-apps:cloud'

/** Folders shown under Sepzok（仅我的 + 互联）. */
export const SCOPE_FOLDER_IDS = [MINE_FOLDER_ID, LINKED_FOLDER_ID] as const

export type ScopeFolderId = (typeof SCOPE_FOLDER_IDS)[number]

/** Map legacy cloud folder selection onto 我的. */
export function normalizeScopeFolderId(id: string): ScopeFolderId {
  const raw = String(id || '').trim()
  if (raw === LINKED_FOLDER_ID) return LINKED_FOLDER_ID
  return MINE_FOLDER_ID
}

export type FolderContributorItem = {
  id: string
  title: string
  href?: string
  actionId?: string
  updatedAt?: number
  groupKey?: string
  groupLabel?: string
}

export type FolderContributorFolder = {
  id: string
  title: string
  locked?: boolean
  availableViewIds?: string[]
}

export type RootContributorProject = {
  id: string
  title: string
  path?: string
  locked?: boolean
  availableViewIds?: string[]
  /** Opens when the Sepzok space row is selected (user can change in 空间 → 视图). */
  defaultViewId?: string
}

export type FolderContributor = {
  id: string
  foldersForProject: (
    projectId: string,
    project?: unknown,
  ) => FolderContributorFolder[]
  rootProjects?: () => RootContributorProject[]
  itemsForFolder?: (
    projectId: string,
    folderId: string,
    project?: unknown,
  ) => FolderContributorItem[] | Promise<FolderContributorItem[]>
}

type ProjectLike = {
  path?: string
  workspaceId?: string
  id?: string
}

let cachedRootPath: string | null = null
let rootPathPromise: Promise<string> | null = null

async function resolveDataRoot(project?: ProjectLike | null): Promise<string> {
  const fromProject = String(project?.path || '').trim()
  if (fromProject) return fromProject
  if (cachedRootPath) return cachedRootPath
  if (!rootPathPromise) {
    rootPathPromise = fetchDataRoot()
      .then((root) => {
        cachedRootPath = root
        return root
      })
      .finally(() => {
        rootPathPromise = null
      })
  }
  return rootPathPromise
}

/**
 * No parallel contrib root — ordinary spaces install the seprzok module.
 * Kept as a no-op contributor so refresh hooks stay registered.
 */
export function createLightAppsContributor(): FolderContributor {
  return {
    id: 'sepzok-light-apps',
    foldersForProject() {
      return []
    },
    rootProjects() {
      return []
    },
    async itemsForFolder() {
      return []
    },
  }
}

/** Prefetch data root so rootProjects path is filled after bridge is up. */
export function prefetchLightAppsDataRoot(): Promise<string | null> {
  return resolveDataRoot(null)
    .then((root) => root)
    .catch(() => null)
}

export function isScopeFolderId(id: string): boolean {
  return (
    id === CLOUD_FOLDER_ID ||
    (SCOPE_FOLDER_IDS as readonly string[]).includes(id)
  )
}
