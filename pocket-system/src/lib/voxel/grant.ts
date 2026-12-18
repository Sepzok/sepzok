import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

const KEY = 'sepzok.voxel.granted'

export function isVoxelGranted(): boolean {
  try {
    return hostStorageGet(KEY) === '1'
  } catch {
    return false
  }
}

export function grantVoxel(): void {
  hostStorageSet(KEY, '1')
}

export function revokeVoxelGrant(): void {
  hostStorageRemove(KEY)
}
