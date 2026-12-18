import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'
const KEY = 'sepzok.draw.granted'

export function isDrawGranted(): boolean {
  try {
    return hostStorageGet(KEY) === '1'
  } catch {
    return false
  }
}

export function grantDraw(): void {
  hostStorageSet(KEY, '1')
}

export function revokeDrawGrant(): void {
  hostStorageRemove(KEY)
}

export function assertDrawGranted(): void {
  if (!isDrawGranted()) {
    throw new Error('未授权画素材。请先打开「画素材」并完成一次授权。')
  }
}
