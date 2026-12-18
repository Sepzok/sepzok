/**
 * Home publishes device-menu props.
 * Mobile: HostHomeInfoBar leading edge. Desktop: LauncherDock sixth seat.
 * Menu ownership stays in InUseHomeView (scroll / scope).
 */

import type { HomeDeviceRow } from './homeDeviceRow.ts'

export type HomeDeviceDockProps = {
  rows: HomeDeviceRow[]
  currentId: HomeDeviceRow['id'] | string
  pendingProposalCount: number
  onSelect: (row: HomeDeviceRow) => void
  onRemove?: (row: HomeDeviceRow) => void
  onOpenProposalInbox?: () => void
}

let props: HomeDeviceDockProps | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishHomeDeviceDock(next: HomeDeviceDockProps | null): void {
  props = next
  emit()
}

export function subscribeHomeDeviceDock(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readHomeDeviceDock(): HomeDeviceDockProps | null {
  return props
}
