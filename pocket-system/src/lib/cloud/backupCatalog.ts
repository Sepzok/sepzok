/**
 * Per-item backup catalog. Default: every item selected.
 * Ids feed buildUserBackup / restoreUserBackup filters.
 */

export type BackupCatalogCategory =
  | 'sessions'
  | 'journal'
  | 'apps'
  | 'grants'
  | 'settings'
  | 'reminders'
  | 'extras'

export type BackupCatalogItem = {
  id: string
  category: BackupCatalogCategory
  title: string
  subtitle?: string
  bytes?: number
}

export function defaultBackupSelection(items: BackupCatalogItem[]): Set<string> {
  return new Set(items.map((item) => item.id))
}

export function backupItemId(kind: string, key: string): string {
  return `${kind}:${key}`
}

export function catalogFromBackupDoc(doc: {
  apps?: { localAppId?: string; package?: { app?: { name?: string; id?: string } } }[]
  harnessSessions?: { id: string; title?: string }[]
  journal?: { id: string; message?: string; kind?: string }[]
  grants?: { targetAppId?: string }[]
  gateway?: { grants?: { principal?: string; connectionId?: string }[] }
  reminders?: { id: string; title?: string }[]
  alerts?: { id: string; title?: string }[]
  hostSettings?: unknown
  scenes?: unknown[]
  skins?: unknown[]
  playPackages?: { appId: string }[]
  harnessRules?: unknown[]
  siblingWorks?: { quoin?: unknown; draw?: unknown; play?: unknown }
}): BackupCatalogItem[] {
  const items: BackupCatalogItem[] = []
  for (const entry of doc.apps || []) {
    const id = entry.localAppId || entry.package?.app?.id || ''
    const name = entry.package?.app?.name || id
    if (!id) continue
    items.push({
      id: backupItemId('app', id),
      category: 'apps',
      title: name,
    })
    items.push({
      id: backupItemId('session', id),
      category: 'sessions',
      title: name,
    })
  }
  for (const session of doc.harnessSessions || []) {
    items.push({
      id: backupItemId('archive', session.id),
      category: 'sessions',
      title: session.title || session.id,
    })
  }
  for (const row of doc.journal || []) {
    items.push({
      id: backupItemId('journal', row.id),
      category: 'journal',
      title: row.message || row.id,
      subtitle: row.kind,
    })
  }
  for (const grant of doc.gateway?.grants || []) {
    const key = `${grant.principal || ''}:${grant.connectionId || ''}`
    items.push({
      id: backupItemId('gw-grant', key),
      category: 'grants',
      title: grant.connectionId || key,
      subtitle: grant.principal,
    })
  }
  for (const grant of doc.grants || []) {
    if (!grant.targetAppId) continue
    items.push({
      id: backupItemId('summarize', grant.targetAppId),
      category: 'grants',
      title: grant.targetAppId,
    })
  }
  if (doc.hostSettings) {
    items.push({
      id: 'settings:host',
      category: 'settings',
      title: '本机设置',
    })
  }
  if (doc.scenes?.length) {
    items.push({ id: 'extra:scenes', category: 'extras', title: '场景' })
  }
  if (doc.skins?.length) {
    items.push({ id: 'extra:skins', category: 'extras', title: '皮肤' })
  }
  for (const row of doc.playPackages || []) {
    items.push({
      id: backupItemId('play', row.appId),
      category: 'extras',
      title: row.appId,
    })
  }
  if (doc.harnessRules?.length) {
    items.push({ id: 'extra:rules', category: 'extras', title: '规则' })
  }
  for (const row of doc.reminders || []) {
    items.push({
      id: backupItemId('reminder', row.id),
      category: 'reminders',
      title: row.title || row.id,
    })
  }
  for (const row of doc.alerts || []) {
    items.push({
      id: backupItemId('alert', row.id),
      category: 'reminders',
      title: row.title || row.id,
    })
  }
  if (doc.siblingWorks?.quoin) {
    items.push({ id: 'extra:quoin', category: 'extras', title: '立体工程' })
  }
  if (doc.siblingWorks?.draw) {
    items.push({ id: 'extra:draw', category: 'extras', title: '画工程' })
  }
  if (doc.siblingWorks?.play) {
    items.push({ id: 'extra:play-workspace', category: 'extras', title: '做游戏工程' })
  }
  return items
}

export function filterBackupDoc<T extends Record<string, unknown>>(
  doc: T,
  selected: ReadonlySet<string> | null | undefined,
): T {
  if (!selected) return doc
  const appIdOf = (entry: {
    localAppId?: string
    package?: { app?: { id?: string; messages?: unknown } }
  }) => entry.localAppId || entry.package?.app?.id || ''
  const apps = Array.isArray(doc.apps)
    ? (doc.apps as {
        localAppId?: string
        package?: { app?: { id?: string; messages?: unknown } }
      }[])
        .filter((entry) => selected.has(backupItemId('app', appIdOf(entry))))
        .map((entry) => {
          const id = appIdOf(entry)
          if (selected.has(backupItemId('session', id))) return entry
          const pkg = entry.package
          if (!pkg?.app) return entry
          return {
            ...entry,
            package: { ...pkg, app: { ...pkg.app, messages: [] } },
          }
        })
    : doc.apps
  const journal = Array.isArray(doc.journal)
    ? (doc.journal as { id: string }[]).filter((row) =>
        selected.has(backupItemId('journal', row.id)),
      )
    : doc.journal
  const reminders = Array.isArray(doc.reminders)
    ? (doc.reminders as { id: string }[]).filter((row) =>
        selected.has(backupItemId('reminder', row.id)),
      )
    : doc.reminders
  const alerts = Array.isArray(doc.alerts)
    ? (doc.alerts as { id: string }[]).filter((row) =>
        selected.has(backupItemId('alert', row.id)),
      )
    : doc.alerts
  const harnessSessions = Array.isArray(doc.harnessSessions)
    ? (doc.harnessSessions as { id: string }[]).filter((row) =>
        selected.has(backupItemId('archive', row.id)),
      )
    : doc.harnessSessions
  const grants = Array.isArray(doc.grants)
    ? (doc.grants as { targetAppId?: string }[]).filter(
        (row) =>
          row.targetAppId && selected.has(backupItemId('summarize', row.targetAppId)),
      )
    : doc.grants
  const gateway =
    doc.gateway && typeof doc.gateway === 'object'
      ? {
          ...(doc.gateway as { grants?: { principal?: string; connectionId?: string }[] }),
          grants: Array.isArray((doc.gateway as { grants?: unknown[] }).grants)
            ? (
                (doc.gateway as { grants: { principal?: string; connectionId?: string }[] })
                  .grants
              ).filter((grant) => {
                const key = `${grant.principal || ''}:${grant.connectionId || ''}`
                return selected.has(backupItemId('gw-grant', key))
              })
            : (doc.gateway as { grants?: unknown[] }).grants,
        }
      : doc.gateway
  const playPackages = Array.isArray(doc.playPackages)
    ? (doc.playPackages as { appId: string }[]).filter((row) =>
        selected.has(backupItemId('play', row.appId)),
      )
    : doc.playPackages
  const sibling = doc.siblingWorks as
    | { quoin?: unknown; draw?: unknown; play?: unknown }
    | undefined
  return {
    ...doc,
    apps,
    journal,
    reminders,
    alerts,
    harnessSessions,
    grants,
    gateway,
    playPackages,
    hostSettings: selected.has('settings:host') ? doc.hostSettings : undefined,
    scenes: selected.has('extra:scenes') ? doc.scenes : undefined,
    skins: selected.has('extra:skins') ? doc.skins : undefined,
    harnessRules: selected.has('extra:rules') ? doc.harnessRules : undefined,
    siblingWorks: sibling
      ? {
          quoin: selected.has('extra:quoin') ? sibling.quoin : undefined,
          draw: selected.has('extra:draw') ? sibling.draw : undefined,
          play: selected.has('extra:play-workspace') ? sibling.play : undefined,
        }
      : doc.siblingWorks,
  }
}
