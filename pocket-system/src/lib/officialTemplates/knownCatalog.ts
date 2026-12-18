/** Last live catalog versions seen by check / overlay. In-memory only. */

const versions = new Map<string, string>()
const listeners = new Set<() => void>()
let epoch = 0

function notify(): void {
  epoch += 1
  for (const listener of listeners) listener()
}

export function rememberOfficialCatalogVersion(
  templateId: string,
  version: string,
): void {
  const id = templateId.trim()
  const next = version.trim()
  if (!id || !next) return
  if (versions.get(id) === next) return
  versions.set(id, next)
  notify()
}

export function knownOfficialCatalogVersion(templateId: string): string {
  return versions.get(templateId) ?? ''
}

export function subscribeOfficialCatalogVersions(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function officialCatalogVersionEpoch(): number {
  return epoch
}

export function resetOfficialCatalogVersionsForTest(): void {
  if (versions.size === 0 && epoch === 0) return
  versions.clear()
  notify()
}
