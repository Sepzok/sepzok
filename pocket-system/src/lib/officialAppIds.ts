/**
 * Official installed app ids / packageKeys. One-way pocket-* / zaoget-* / sepzap-* → sepzok-*.
 * Disk still may hold the old folder; getApp/listApps rewrite on read.
 */

export const OFFICIAL_APP_ID_RENAME: Record<string, string> = {
  'pocket-home-v1': 'sepzok-home-v1',
  'pocket-home-v2': 'sepzok-home-v2',
  'pocket-home-v3': 'sepzok-home-v3',
  'pocket-home-v4': 'sepzok-home-v4',
  'pocket-home-v5': 'sepzok-home-v5',
  'pocket-home-v6': 'sepzok-home-v6',
  'pocket-ledger': 'sepzok-ledger',
  'zaoget-home-v1': 'sepzok-home-v1',
  'zaoget-home-v2': 'sepzok-home-v2',
  'zaoget-home-v3': 'sepzok-home-v3',
  'zaoget-home-v4': 'sepzok-home-v4',
  'zaoget-home-v5': 'sepzok-home-v5',
  'zaoget-home-v6': 'sepzok-home-v6',
  'sepzok-ledger': 'sepzok-ledger',
  'sepzap-home-v1': 'sepzok-home-v1',
  'sepzap-home-v2': 'sepzok-home-v2',
  'sepzap-home-v3': 'sepzok-home-v3',
  'sepzap-home-v4': 'sepzok-home-v4',
  'sepzap-home-v5': 'sepzok-home-v5',
  'sepzap-home-v6': 'sepzok-home-v6',
  'sepzap-ledger': 'sepzok-ledger',
  'suyzoy-home-v1': 'sepzok-home-v1',
  'sepzod-home-v1': 'sepzok-home-v1',
  'suyzoy-home-v2': 'sepzok-home-v2',
  'sepzod-home-v2': 'sepzok-home-v2',
  'suyzoy-home-v3': 'sepzok-home-v3',
  'sepzod-home-v3': 'sepzok-home-v3',
  'suyzoy-home-v4': 'sepzok-home-v4',
  'sepzod-home-v4': 'sepzok-home-v4',
  'suyzoy-home-v5': 'sepzok-home-v5',
  'sepzod-home-v5': 'sepzok-home-v5',
  'suyzoy-home-v6': 'sepzok-home-v6',
  'sepzod-home-v6': 'sepzok-home-v6',
  'suyzoy-ledger': 'sepzok-ledger',
  'sepzod-ledger': 'sepzok-ledger',
}

export const OFFICIAL_PACKAGE_KEY_RENAME: Record<string, string> = {
  'pocket.openclaw-weixin': 'sepzok.openclaw-weixin',
  'pocket.weixin-desk': 'sepzok.weixin-desk',
  'pocket.weixin-chat': 'sepzok.weixin-chat',
  'pocket.shensui-ban': 'sepzok.shensui-ban',
  'pocket.zhuanchang': 'sepzok.zhuanchang',
  'pocket.today-workbench': 'sepzok.today-workbench',
  'pocket.story-local': 'sepzok.story-local',
  'pocket.ledger': 'sepzok.ledger',
  'zaoget.openclaw-weixin': 'sepzok.openclaw-weixin',
  'zaoget.weixin-desk': 'sepzok.weixin-desk',
  'zaoget.weixin-chat': 'sepzok.weixin-chat',
  'zaoget.shensui-ban': 'sepzok.shensui-ban',
  'zaoget.zhuanchang': 'sepzok.zhuanchang',
  'zaoget.today-workbench': 'sepzok.today-workbench',
  'zaoget.story-local': 'sepzok.story-local',
  'zaoget.ledger': 'sepzok.ledger',
  'sepzap.openclaw-weixin': 'sepzok.openclaw-weixin',
  'sepzap.weixin-desk': 'sepzok.weixin-desk',
  'sepzap.weixin-chat': 'sepzok.weixin-chat',
  'sepzap.shensui-ban': 'sepzok.shensui-ban',
  'sepzap.zhuanchang': 'sepzok.zhuanchang',
  'sepzap.today-workbench': 'sepzok.today-workbench',
  'sepzap.story-local': 'sepzok.story-local',
  'sepzap.ledger': 'sepzok.ledger',
  'suyzoy.openclaw-weixin': 'sepzok.openclaw-weixin',
  'sepzod.openclaw-weixin': 'sepzok.openclaw-weixin',
  'suyzoy.weixin-desk': 'sepzok.weixin-desk',
  'sepzod.weixin-desk': 'sepzok.weixin-desk',
  'suyzoy.weixin-chat': 'sepzok.weixin-chat',
  'sepzod.weixin-chat': 'sepzok.weixin-chat',
  'suyzoy.shensui-ban': 'sepzok.shensui-ban',
  'sepzod.shensui-ban': 'sepzok.shensui-ban',
  'suyzoy.zhuanchang': 'sepzok.zhuanchang',
  'sepzod.zhuanchang': 'sepzok.zhuanchang',
  'suyzoy.today-workbench': 'sepzok.today-workbench',
  'sepzod.today-workbench': 'sepzok.today-workbench',
  'suyzoy.story-local': 'sepzok.story-local',
  'sepzod.story-local': 'sepzok.story-local',
  'suyzoy.ledger': 'sepzok.ledger',
  'sepzod.ledger': 'sepzok.ledger',
}

const STORAGE_PREFIX_RENAME: { from: string; to: string }[] = [
  { from: 'pocket-weixin-chat-', to: 'sepzok-weixin-chat-' },
  { from: 'zaoget-weixin-chat-', to: 'sepzok-weixin-chat-' },
  { from: 'sepzap-weixin-chat-', to: 'sepzok-weixin-chat-' },
  { from: 'suyzoy-weixin-chat-', to: 'sepzok-weixin-chat-' },
  { from: 'sepzod-weixin-chat-', to: 'sepzok-weixin-chat-' },
  { from: 'pocket-ledger-', to: 'sepzok-ledger-' },
  { from: 'sepzok-ledger-', to: 'sepzok-ledger-' },
  { from: 'sepzap-ledger-', to: 'sepzok-ledger-' },
  { from: 'suyzoy-ledger-', to: 'sepzok-ledger-' },
  { from: 'sepzod-ledger-', to: 'sepzok-ledger-' },
  { from: 'pocket-demo-', to: 'sepzok-demo-' },
  { from: 'zaoget-demo-', to: 'sepzok-demo-' },
  { from: 'sepzap-demo-', to: 'sepzok-demo-' },
  { from: 'suyzoy-demo-', to: 'sepzok-demo-' },
  { from: 'sepzod-demo-', to: 'sepzok-demo-' },
]

export function rewriteOfficialAppId(id: string | undefined): string {
  if (!id) return id || ''
  return OFFICIAL_APP_ID_RENAME[id] || id
}

export function rewriteOfficialPackageKey(key: string | undefined): string {
  if (!key) return key || ''
  if (OFFICIAL_PACKAGE_KEY_RENAME[key]) return OFFICIAL_PACKAGE_KEY_RENAME[key]
  if (key.startsWith('pocket.')) return 'sepzod.' + key.slice('pocket.'.length)
  if (key.startsWith('zaoget.')) return 'sepzod.' + key.slice('zaoget.'.length)
  if (key.startsWith('sepzap.')) return 'sepzod.' + key.slice('sepzap.'.length)
  if (key.startsWith('suyzoy.')) return 'sepzod.' + key.slice('suyzoy.'.length)
  return key
}

export function officialAppIdLookup(id: string): string[] {
  const current = rewriteOfficialAppId(id)
  const out = [current]
  for (const [legacy, next] of Object.entries(OFFICIAL_APP_ID_RENAME)) {
    if (next === current && legacy !== current && !out.includes(legacy)) out.push(legacy)
  }
  if (id !== current && !out.includes(id)) out.push(id)
  return out
}

export function rewriteLightAppStorageKey(key: string): string {
  for (const row of STORAGE_PREFIX_RENAME) {
    if (key.startsWith(row.from)) return row.to + key.slice(row.from.length)
  }
  return key
}

export function rewriteLightAppStorageMap(
  storage: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!storage) return storage
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(storage)) {
    const next = rewriteLightAppStorageKey(key)
    if (out[next] == null) out[next] = value
  }
  return out
}

export function rewriteLoadedOfficialApp<T extends {
  id: string
  packageKey?: string
}>(app: T): T {
  const id = rewriteOfficialAppId(app.id)
  const packageKey = app.packageKey
    ? rewriteOfficialPackageKey(app.packageKey)
    : app.packageKey
  if (id === app.id && packageKey === app.packageKey) return app
  return { ...app, id, packageKey }
}
