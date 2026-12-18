import type {
  PocketApp,
  SkinId,
  SkinShellNav,
  UserSkinRecord,
} from '../types.ts'
import {
  deleteApp,
  deleteUserSkinRecord,
  getApp,
  getUserSkinRecord,
  listUserSkinRecords,
  putApp,
  putUserSkinRecord,
} from './db.ts'
import {
  cloneDefaultHostTokens,
  migrateHostTokensNavKeys,
  validateHostTokens,
} from './hostTokens.ts'
import { validateShellNav } from './shellNav.ts'
import { newId } from './id.ts'
import { setActiveHomeAppId } from './settings.ts'
import {
  DEFAULT_SKIN_ID,
  isBuiltinSkinId,
  isUserSkinId,
  loadSkinId,
  removeUserSkinCache,
  setUserSkinCache,
  upsertUserSkinCache,
  type SkinMeta,
} from './skin.ts'
import { createUserHomeSeedFiles } from './userHomeSeed.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { readAppliedWorkspaceId, workspaceScopedFlagKey } from './workspace/id.ts'

export const USER_SKIN_NAV_TOKEN_MIGRATION_KEY =
  'sepzok.skins.migratedNavTokens.v1'

/** Once per workspace: user skin records live in each workspace's own store. */
export function userSkinNavTokenMigrationKey(
  workspaceId: string = readAppliedWorkspaceId(),
): string {
  return workspaceScopedFlagKey(USER_SKIN_NAV_TOKEN_MIGRATION_KEY, workspaceId)
}

async function persistUserSkinNavTokensOnce(
  rows: UserSkinRecord[],
): Promise<UserSkinRecord[]> {
  const flagKey = userSkinNavTokenMigrationKey()
  try {
    if (hostStorageGet(flagKey) === '1') {
      return rows
    }
  } catch {
    return rows
  }
  const next: UserSkinRecord[] = []
  for (const row of rows) {
    const tokens = migrateHostTokensNavKeys(row.hostTokens)
    if (
      tokens['--color-nav-bg'] === row.hostTokens['--color-nav-bg'] &&
      tokens['--color-nav-active'] === row.hostTokens['--color-nav-active']
    ) {
      next.push(row)
      continue
    }
    const saved: UserSkinRecord = {
      ...row,
      hostTokens: tokens,
      updatedAt: Date.now(),
    }
    await putUserSkinRecord(saved)
    next.push(saved)
  }
  try {
    hostStorageSet(flagKey, '1')
  } catch {
    /* private mode */
  }
  return next
}

export async function hydrateUserSkins(): Promise<SkinMeta[]> {
  const rows = await persistUserSkinNavTokensOnce(await listUserSkinRecords())
  setUserSkinCache(rows)
  return rows.map((r) => upsertUserSkinCache(r))
}

export async function listUserSkins(): Promise<UserSkinRecord[]> {
  return listUserSkinRecords()
}

function assertUserSkinId(id: string): void {
  if (!isUserSkinId(id)) {
    throw new Error(`用户皮肤 id 须以 user_ 开头：${id}`)
  }
  if (isBuiltinSkinId(id)) {
    throw new Error(`不能使用内置皮肤 id：${id}`)
  }
}

export async function createEmptyUserSkin(options?: {
  label?: string
  description?: string
  colorScheme?: 'light' | 'dark'
  themeColor?: string
  /** Stable id for smoke fixtures; otherwise random user_… */
  id?: string
}): Promise<{ skin: UserSkinRecord; home: PocketApp }> {
  const id = options?.id ?? `user_${newId('skin').replace(/-/g, '').slice(0, 16)}`
  assertUserSkinId(id)
  const existing = await getUserSkinRecord(id)
  if (existing) {
    throw new Error(`皮肤已存在：${id}`)
  }

  const label = options?.label?.trim() || '未命名外观'
  const description =
    options?.description?.trim() || '用 Studio 对话生成宿主色板与配对首页。'
  const colorScheme = options?.colorScheme ?? 'light'
  const themeColor = options?.themeColor ?? '#ededed'
  const homeAppId = `pocket-home-${id}`
  const now = Date.now()

  const home: PocketApp = {
    id: homeAppId,
    name: label,
    description,
    files: createUserHomeSeedFiles(label),
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'home',
  }

  const skin: UserSkinRecord = {
    id,
    label,
    description,
    colorScheme,
    themeColor,
    hostTokens: cloneDefaultHostTokens(),
    homeAppId,
    createdAt: now,
    updatedAt: now,
  }

  await putApp(home)
  await putUserSkinRecord(skin)
  upsertUserSkinCache(skin)
  return { skin, home }
}

export async function saveUserSkinDraft(options: {
  skinId: string
  label?: string
  description?: string
  colorScheme?: 'light' | 'dark'
  themeColor?: string
  hostTokens?: Record<string, string>
  nav?: SkinShellNav | null
  homeFiles?: PocketApp['files']
  homeEntry?: string
  messages?: PocketApp['messages']
}): Promise<{ skin: UserSkinRecord; home: PocketApp }> {
  assertUserSkinId(options.skinId)
  const skin = await getUserSkinRecord(options.skinId)
  if (!skin) throw new Error(`皮肤不存在：${options.skinId}`)
  const home = await getApp(skin.homeAppId)
  if (!home || home.role !== 'home') {
    throw new Error(`配对首页缺失：${skin.homeAppId}`)
  }

  let nav = skin.nav
  if (options.nav === null) {
    nav = undefined
  } else if (options.nav !== undefined) {
    nav = validateShellNav(options.nav)
  }

  const nextSkin: UserSkinRecord = {
    ...skin,
    label: options.label?.trim() || skin.label,
    description:
      options.description !== undefined
        ? options.description.trim()
        : skin.description,
    colorScheme: options.colorScheme ?? skin.colorScheme,
    themeColor: options.themeColor?.trim() || skin.themeColor,
    hostTokens: options.hostTokens
      ? validateHostTokens(options.hostTokens)
      : validateHostTokens(skin.hostTokens),
    ...(nav ? { nav } : { nav: undefined }),
    updatedAt: Date.now(),
  }
  if (!nav) delete nextSkin.nav

  const nextHome: PocketApp = {
    ...home,
    name: nextSkin.label,
    description: nextSkin.description,
    files: options.homeFiles ? { ...options.homeFiles } : home.files,
    entry: options.homeEntry || home.entry || 'index.html',
    messages: options.messages ?? home.messages,
    role: 'home',
    updatedAt: Date.now(),
  }

  await putApp(nextHome)
  await putUserSkinRecord(nextSkin)
  upsertUserSkinCache(nextSkin)
  return { skin: nextSkin, home: nextHome }
}

export async function deleteUserSkin(id: string): Promise<void> {
  assertUserSkinId(id)
  const skin = await getUserSkinRecord(id)
  if (!skin) return
  await deleteUserSkinRecord(id)
  await deleteApp(skin.homeAppId)
  removeUserSkinCache(id)
}

/** Activate fallback when deleting the active user skin. */
export async function ensureSkinAfterDelete(
  deletedId: string,
): Promise<SkinId | null> {
  if (loadSkinId() !== deletedId) return null
  return DEFAULT_SKIN_ID
}

export async function getUserSkinOrThrow(id: string): Promise<UserSkinRecord> {
  assertUserSkinId(id)
  const skin = await getUserSkinRecord(id)
  if (!skin) throw new Error(`皮肤不存在：${id}`)
  validateHostTokens(skin.hostTokens)
  return skin
}

export async function findUserSkinByHomeAppId(
  homeAppId: string,
): Promise<UserSkinRecord | undefined> {
  const rows = await listUserSkinRecords()
  return rows.find((r) => r.homeAppId === homeAppId)
}

export { setActiveHomeAppId }
