import {
  getSkinMeta,
  isBuiltinSkinId,
  isUserSkinId,
  setSkinId,
  type SkinId,
} from './skin.ts'
import { hydrateUserSkins } from './userSkins.ts'

/**
 * Apply host chrome (tokens / colorScheme) only.
 * Does not switch home, bottom nav, or active scene.
 * Prefer `selectAppearance` for free-mix UI (clears atomic scene).
 * Prefer `selectScene` for atomic bundles (sets scene then applies skin).
 */
export async function activateSkin(id: SkinId): Promise<void> {
  if (isBuiltinSkinId(id)) {
    const meta = getSkinMeta(id)
    setSkinId(id, meta)
    return
  }

  if (!isUserSkinId(id)) {
    throw new Error(`无效皮肤：${String(id)}`)
  }

  await hydrateUserSkins()
  const meta = getSkinMeta(id)
  setSkinId(id, meta)
}
