/**
 * Mobile-only home info-bar actions (settings).
 * Session Views leave is system back at nav root — not a second chrome control.
 * App publishes; HostHomeInfoBar reads. Desktop keeps the launcher dock.
 */

export type MobileInfoChromeProps = {
  settingsBadge?: boolean
  onOpenSettings: () => void
}

let props: MobileInfoChromeProps | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function publishMobileInfoChrome(
  next: MobileInfoChromeProps | null,
): void {
  props = next
  emit()
}

export function subscribeMobileInfoChrome(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function readMobileInfoChrome(): MobileInfoChromeProps | null {
  return props
}
