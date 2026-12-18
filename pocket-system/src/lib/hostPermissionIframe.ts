import { isBridgeSource } from './bridgeChannel.ts'
import {
  openHostAppSettings,
  requestHostPermission,
  type HostPermissionGroup,
} from './hostPermissions.ts'

const HOST_PERMISSION_GROUPS: readonly HostPermissionGroup[] = [
  'notifications',
  'camera',
  'microphone',
  'location',
  'nearby_wifi',
  'bluetooth',
  'media_images',
  'media_video',
  'activity',
]

export type HostPermMethod = 'request' | 'openSettings'

export interface HostPermRequest {
  source: 'sepzok-host-perm' | 'pocket-host-perm'
  type: 'request'
  id: number
  method: HostPermMethod
  params?: Record<string, unknown>
}

export function isHostPermRequest(data: unknown): data is HostPermRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as HostPermRequest
  return (
    isBridgeSource(d.source, 'sepzok-host-perm') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

function parseGroup(raw: unknown): HostPermissionGroup {
  const name = String(raw || '').trim()
  if ((HOST_PERMISSION_GROUPS as readonly string[]).includes(name)) {
    return name as HostPermissionGroup
  }
  throw new Error(`未知权限组：${name || '(空)'}`)
}

export async function handleHostPermRequest(
  req: HostPermRequest,
): Promise<unknown> {
  switch (req.method) {
    case 'request':
      return requestHostPermission(parseGroup(req.params?.name))
    case 'openSettings':
      return { opened: openHostAppSettings() }
    default:
      throw new Error(`未知权限方法：${String((req as HostPermRequest).method)}`)
  }
}
