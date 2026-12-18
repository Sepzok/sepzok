import type { PocketApp } from '../../types.ts'

/** Primitive fields plus the icon. Large nested bodies (files) are left out on purpose. */
export function appsListSignature(list: readonly PocketApp[]): string {
  return list
    .map((app) => {
      const row = app as unknown as Record<string, unknown>
      const scalars = Object.keys(row)
        .sort()
        .filter((key) => row[key] === null || typeof row[key] !== 'object')
        .map((key) => `${key}=${String(row[key])}`)
      return `${scalars.join(',')}|${JSON.stringify(row.icon ?? null)}`
    })
    .join('\n')
}

/** True when a reload would not change what the catalog shows. Compares with the live state. */
export function appsListSame(
  current: readonly PocketApp[],
  next: readonly PocketApp[],
): boolean {
  return (
    current.length === next.length &&
    appsListSignature(current) === appsListSignature(next)
  )
}
