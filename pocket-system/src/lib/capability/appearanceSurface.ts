/**
 * Active skin — persisted id only.
 */
import { isSkinId, loadSkinId, type SkinId } from '../skin.ts'
import { injectHostSpace } from './context.ts'
import { HOST_SPACES } from './hostSpaces.ts'

type SkinInject = { id?: string; kind?: 'builtin' | 'user' }

export function resolveActiveSkinId(): SkinId {
  const surface = injectHostSpace<SkinInject>(HOST_SPACES.uiSkin)
  if (surface?.kind === 'user') {
    return loadSkinId()
  }
  if (surface?.kind === 'builtin' && surface.id && isSkinId(surface.id)) {
    return surface.id
  }
  return loadSkinId()
}
