/**
 * Which on-device short reply to send for a chat turn.
 * Loaded (RAM) wins over a stale active id — never invent 2B / first-installed.
 */
import { isToolOnlyOnDeviceModel } from './catalog.ts'

export function resolveOnDeviceChatModelId(input: {
  activeModelId: string
  installedModelIds: readonly string[]
  loadedModelId?: string
}): string {
  const loaded = input.loadedModelId?.trim() || ''
  if (loaded && !isToolOnlyOnDeviceModel(loaded)) return loaded
  const active = input.activeModelId.trim()
  if (
    active &&
    !isToolOnlyOnDeviceModel(active) &&
    input.installedModelIds.includes(active)
  ) {
    return active
  }
  return ''
}
