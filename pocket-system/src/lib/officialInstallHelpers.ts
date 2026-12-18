import type {
  AcceptShare,
  HomePresetId,
  PocketApp,
  PocketPackage,
} from '../types.ts'
import { normalizeAppIcon } from './appIcons/catalog.ts'
import { declareDetectedHostCapabilityUse } from './hostCapabilityDeclaration.ts'
import { normalizeQuickActions } from './quickActions.ts'
import { normalizeAcceptScan } from './hostScan.ts'
import { normalizeAcceptKeyboard } from './speech/acceptKeyboard.ts'
import type { OfficialAppKind } from './cloud/types.ts'
import { t } from './i18n/runtime.ts'
import { SKIN_CATALOG, skinDescription, skinLabel } from './skin.ts'

function normalizeAcceptShare(
  value: PocketApp['acceptShare'] | undefined,
): AcceptShare | undefined {
  if (!value || !Array.isArray(value.mimeTypes)) return undefined
  const mimeTypes = value.mimeTypes
    .map((m) => String(m || '').trim().toLowerCase())
    .filter((m) => m && m !== '*/*')
  if (!mimeTypes.length) return undefined
  return { mimeTypes }
}

export type OfficialInstallResult =
  | {
      kind: 'app'
      app: PocketApp
      updated: boolean
      skipped?: 'version_stale' | 'version_incomparable'
    }
  | { kind: 'home'; app: PocketApp; skinId?: string }
  | { kind: 'skin'; skinId: string; label: string }

export function resolveOfficialKind(
  raw: string,
  metaKind?: OfficialAppKind | string | null,
): OfficialAppKind {
  if (metaKind === 'app' || metaKind === 'home' || metaKind === 'skin') {
    return metaKind
  }
  let data: { format?: string; app?: { role?: string } }
  try {
    data = JSON.parse(raw) as { format?: string; app?: { role?: string } }
  } catch {
    throw new Error('官方包不是有效 JSON。')
  }
  if (data.format === 'sepzap-skin') return 'skin'
  if (data.app?.role === 'home') return 'home'
  return 'app'
}

/** Merge official pocket-app onto an existing business app (preserve id/messages). */
export function mergeOfficialApp(
  existing: PocketApp,
  pkg: PocketPackage,
): PocketApp {
  return {
    ...existing,
    name: pkg.app.name,
    description: pkg.app.description || '',
    files: pkg.app.files,
    entry: pkg.app.entry || 'index.html',
    role: 'app',
    presetId: pkg.app.presetId ?? existing.presetId,
    // A downloaded pack carries no Agent to declare: its detected uses are written once, here.
    requestedCapabilities: declareDetectedHostCapabilityUse(
      pkg.app.files,
      pkg.app.requestedCapabilities,
    ),
    acceptShare: normalizeAcceptShare(pkg.app.acceptShare),
    acceptScan: normalizeAcceptScan(pkg.app.acceptScan),
    acceptKeyboard: normalizeAcceptKeyboard(pkg.app.acceptKeyboard),
    quickActions: normalizeQuickActions(pkg.app.quickActions),
    icon: normalizeAppIcon(pkg.app.icon),
    updatedAt: Date.now(),
    restorePoint: undefined,
  }
}

function homeMetaForPreset(presetId: string): {
  appId: string
  name: string
  description: string
} | undefined {
  const skin = SKIN_CATALOG.find((s) => s.homePresetId === presetId)
  if (!skin) return undefined
  return {
    appId: skin.homeAppId,
    name: skinLabel(skin.id),
    description: skinDescription(skin.id),
  }
}

export function buildOfficialHomeApp(
  pkg: PocketPackage,
  existing: PocketApp | undefined,
): PocketApp {
  const presetId = pkg.app.presetId
  if (!presetId) {
    throw new Error('官方首页包缺少 presetId。')
  }
  const meta = homeMetaForPreset(presetId)
  if (!meta) {
    throw new Error(`未知首页预制：${presetId}`)
  }
  const now = Date.now()
  return {
    id: meta.appId,
    name: pkg.app.name?.trim() || meta.name,
    description: pkg.app.description || meta.description,
    files: { ...pkg.app.files },
    entry: pkg.app.entry || 'index.html',
    messages: existing?.messages ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    role: 'home',
    presetId: presetId as HomePresetId,
  }
}

export function officialInstallButtonLabel(kind?: OfficialAppKind | string): string {
  if (kind === 'home') return t('settings.official.install.scene')
  if (kind === 'skin') return t('settings.official.install.look')
  return t('settings.official.install.app')
}

export function officialInstallSuccessMessage(result: OfficialInstallResult): string {
  if (result.kind === 'home') {
    return t('settings.official.msg.installedScene', { name: result.app.name })
  }
  if (result.kind === 'skin') {
    return t('settings.official.msg.installedLook', { name: result.label })
  }
  if (result.skipped) {
    return t('library.import.alreadyCurrent', { name: result.app.name })
  }
  return result.updated
    ? t('settings.official.msg.updatedApp', { name: result.app.name })
    : t('settings.official.msg.installedApp', { name: result.app.name })
}
