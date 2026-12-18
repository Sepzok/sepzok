/** Open channels do not phone home with an update-channel install ping. */

export function getOrCreateInstallId(): string {
  return ''
}

export function isInstallPingDue(_now = Date.now()): boolean {
  return false
}

export async function sendInstallPing(_now = Date.now()): Promise<boolean> {
  return false
}

export function scheduleInstallPing(): void {}
