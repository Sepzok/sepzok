import type { PocketApp, PocketSkinPackage, UserSkinRecord } from '../types.ts'
import { getApp, putApp, putUserSkinRecord } from './db.ts'
import { validateHostTokens } from './hostTokens.ts'
import { upsertUserSkinCache } from './skin.ts'
import {
  parseSkinPack,
  serializeSkinPackage,
  toSkinPackage,
} from './skinPackFormat.ts'

export {
  assertHomeCapabilityMatrix,
  parseSkinPack,
  serializeSkinPackage,
  toSkinPackage,
} from './skinPackFormat.ts'

export async function installSkinPack(
  pkg: PocketSkinPackage,
  options?: { overwrite?: boolean },
): Promise<{ skin: UserSkinRecord; home: PocketApp }> {
  void options
  const parsed = parseSkinPack(JSON.stringify(pkg))
  const s = parsed.skin
  const homeAppId = `pocket-home-${s.id}`
  const existing = await getApp(homeAppId)
  const now = Date.now()
  const home: PocketApp = {
    id: homeAppId,
    name: s.home.name?.trim() || s.label,
    description: s.home.description || s.description || '',
    files: { ...s.home.files },
    entry: s.home.entry || 'index.html',
    messages: Array.isArray(s.home.messages) ? s.home.messages : [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    role: 'home',
  }

  const skin: UserSkinRecord = {
    id: s.id,
    label: s.label.trim(),
    description: (s.description || '').trim(),
    colorScheme: s.colorScheme,
    themeColor: s.themeColor,
    hostTokens: validateHostTokens(s.hostTokens),
    ...(s.nav ? { nav: s.nav } : {}),
    homeAppId,
    createdAt: existing ? now : now,
    updatedAt: now,
  }

  await putApp(home)
  await putUserSkinRecord(skin)
  upsertUserSkinCache(skin)
  return { skin, home }
}

export async function exportUserSkin(id: string): Promise<string> {
  const { getUserSkinOrThrow } = await import('./userSkins.ts')
  const skin = await getUserSkinOrThrow(id)
  const home = await getApp(skin.homeAppId)
  if (!home) throw new Error(`配对首页缺失：${skin.homeAppId}`)
  return serializeSkinPackage(skin, home)
}

export { toSkinPackage as buildSkinPackage }
