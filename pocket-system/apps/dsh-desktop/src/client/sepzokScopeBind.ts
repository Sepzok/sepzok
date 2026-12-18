/**
 * Bind Sepzok left-nav levels to Session Views scope conversations.
 * Mapping lives in session-view; this module only sets overlay + sidecar cwd.
 */
import {
  LIGHT_APPS_PROJECT_ID,
  LINKED_FOLDER_ID,
  MINE_FOLDER_ID,
  normalizeScopeFolderId,
} from './lightAppsContributor.ts'
import {
  fetchDataRoot,
  setActiveLightApp,
  setDevelopScope,
  type ActiveLightApp,
} from './bridgeClient.ts'

export type SepzokSessionView = {
  setSelectionScope?: (
    spec: {
      bindKey: string
      hostWorkspaceId?: string
      cwd?: string | null
      paths?: string[] | null
      memberIds?: string[] | null
    } | null,
  ) => void
  ensureScopeConversation?: (spec: {
    bindKey: string
    hostWorkspaceId?: string
    cwd?: string | null
    paths?: string[] | null
    memberIds?: string[] | null
  }) =>
    | { ok: true; sessionId: string | null; bindKey: string; started?: boolean }
    | { ok: false; error: string }
  activateRootProject?: (projectId: string) => void
  activateFolder?: (projectId: string, folderId: string) => void
  getSelection?: () => {
    kind?: string
    projectId?: string
    folderId?: string
  }
  subscribeSelection?: (listener: () => void) => () => void
}

/** Filled from desktop plugin apply() so views can bind without prop drilling. */
let boundSessionView: SepzokSessionView | null = null

export function setSepzokSessionView(sv: SepzokSessionView | null) {
  boundSessionView = sv
}

function applySv(bindKey: string, cwd: string) {
  const sessionView = boundSessionView
  if (!sessionView) return
  const spec = { bindKey, cwd }
  sessionView.setSelectionScope?.(spec)
  sessionView.ensureScopeConversation?.(spec)
}

/** Sepzok root (space-level): cwd = dataRoot. */
export async function bindSepzokRoot(): Promise<string> {
  const dataRoot = await fetchDataRoot()
  await setDevelopScope({
    scope: 'sepzok:root',
    cwd: dataRoot,
    mineActive: false,
    appId: null,
  })
  applySv('sepzok:root', dataRoot)
  return dataRoot
}

/** 「我的」folder (group-level): cwd = dataRoot. */
export async function bindSepzokMine(): Promise<string> {
  const dataRoot = await fetchDataRoot()
  await setDevelopScope({
    scope: 'sepzok:mine',
    cwd: dataRoot,
    mineActive: true,
    appId: null,
  })
  applySv('sepzok:mine', dataRoot)
  return dataRoot
}

/** 「互联」folder (group-level): no local filesDir apps → keep group cwd. */
export async function bindSepzokLinked(): Promise<string> {
  const dataRoot = await fetchDataRoot()
  await setDevelopScope({
    scope: 'sepzok:linked',
    cwd: dataRoot,
    mineActive: false,
    appId: null,
  })
  applySv('sepzok:linked', dataRoot)
  return dataRoot
}

/**
 * Select a light app for the right-track run seat only.
 * Conversation + develop sidecar stay on the folder scope (mine / dataRoot).
 * Does not call ensureScopeConversation(sepzok:app:*).
 */
export async function selectSepzokAppForRun(
  appId: string,
): Promise<ActiveLightApp> {
  const id = String(appId || '').trim()
  if (!id) throw new Error('appId required')
  const active = await setActiveLightApp(id)
  const dataRoot = await fetchDataRoot()
  await setDevelopScope({
    scope: 'sepzok:mine',
    cwd: dataRoot,
    mineActive: true,
    appId: active.appId,
  })
  applySv('sepzok:mine', dataRoot)
  return active
}

/**
 * Explicit disk-kit app author scope (cwd = filesDir).
 * UI row click must use selectSepzokAppForRun instead.
 */
export async function bindSepzokApp(appId: string): Promise<ActiveLightApp> {
  const id = String(appId || '').trim()
  if (!id) throw new Error('appId required')
  const active = await setActiveLightApp(id)
  await setDevelopScope({
    scope: `sepzok:app:${active.appId}`,
    cwd: active.filesDir,
    mineActive: true,
    appId: active.appId,
  })
  applySv(`sepzok:app:${active.appId}`, active.filesDir)
  return active
}

/** Clear overlay when leaving Sepzok contributed surfaces. */
export async function clearSepzokScope(): Promise<void> {
  boundSessionView?.setSelectionScope?.(null)
  await setDevelopScope({
    scope: null,
    cwd: null,
    mineActive: false,
    appId: null,
  })
}

/** Last selection key we synced — avoid re-binding mine over an active app on no-op.notify. */
let lastSyncedSelectionKey = ''

/**
 * Sync SV selection → scope conversation + sidecar.
 * Call from selection subscription. Folder「我的」binds library level here;
 * row selection uses selectSepzokAppForRun (run seat only; conversation stays mine).
 */
export async function syncSepzokScopeFromSelection(selection: {
  kind?: string
  projectId?: string
  folderId?: string
} | null): Promise<void> {
  const projectId =
    typeof selection?.projectId === 'string' ? selection.projectId.trim() : ''
  const folderId =
    typeof selection?.folderId === 'string' ? selection.folderId.trim() : ''
  const kind = selection?.kind || ''
  const key = `${kind}:${projectId}:${folderId}`
  if (key === lastSyncedSelectionKey) return
  lastSyncedSelectionKey = key

  if (projectId !== LIGHT_APPS_PROJECT_ID) {
    await clearSepzokScope()
    return
  }
  if (selection?.kind === 'project' || !folderId) {
    await bindSepzokRoot()
    return
  }
  const scopeKind = isSepzokSelection(projectId, folderId)
  if (scopeKind === 'mine') {
    await bindSepzokMine()
    return
  }
  if (scopeKind === 'linked') {
    await bindSepzokLinked()
    return
  }
  await bindSepzokRoot()
}

export function isSepzokSelection(
  projectId: string,
  folderId?: string,
): 'root' | 'mine' | 'linked' | null {
  if (projectId !== LIGHT_APPS_PROJECT_ID) return null
  if (!folderId || folderId === LIGHT_APPS_PROJECT_ID) return 'root'
  const scope = normalizeScopeFolderId(folderId)
  if (scope === MINE_FOLDER_ID) return 'mine'
  if (scope === LINKED_FOLDER_ID) return 'linked'
  return null
}
