import type { PocketApp, PocketPackage, PreferredOrientation } from '../types'
import { normalizeQuickActions } from './quickActions.ts'
import { normalizeHomeWidget } from './homeWidget.ts'
import { normalizeAcceptScan } from './hostScan.ts'
import { normalizeAcceptKeyboard } from './speech/acceptKeyboard.ts'
import { normalizeAppIcon } from './appIcons/catalog.ts'
import { declareDetectedHostCapabilityUse } from './hostCapabilityDeclaration.ts'
import { t } from './i18n/runtime.ts'
import { normalizeCreatePrompt } from './studio/createPrompt.ts'
import { parseAppSpec } from './studio/appSpec.ts'
import { newId as createId } from './id'
import { linkInstallForbiddenMessage } from './packageImportPolicy'
import { normalizePorts } from './scene/payloads'
import {
  normalizeColorScheme,
  normalizeThemeColor,
} from './statusBarTheme'
import { rewriteLightAppHostGlobals } from './hostDataRepairs/rewriteLightAppHostGlobals.ts'
import { LEGACY_IDS } from './hostDataUpgrades/legacyIds.generated.ts'
import {
  rewriteLegacyHostApiFiles,
  rewriteLegacyRequestedCapabilities,
  type LegacyIdRow,
} from './hostDataUpgrades/rewriters/pure.ts'
import { serializeOpenAppPackage } from './openApp/toOpenApp.ts'
import { buildAigcMetadata } from './aigcLabel.ts'

export { rewriteLightAppHostGlobals } from './hostDataRepairs/rewriteLightAppHostGlobals.ts'

export function normalizePreferredOrientation(
  value: unknown,
): PreferredOrientation | undefined {
  if (value === 'landscape' || value === 'portrait' || value === 'any') {
    return value
  }
  return undefined
}

export { normalizeColorScheme, normalizeThemeColor }

import { DEFAULT_PACKAGE_VERSION, derivedUserPackageKey } from './packageIdentity.ts'
export { DEFAULT_PACKAGE_VERSION, derivedUserPackageKey }

export function ensurePackageIdentity(app: {
  id: string
  packageKey?: string
  packageVersion?: string
}): { packageKey: string; packageVersion: string } {
  return {
    packageKey: app.packageKey?.trim() || derivedUserPackageKey(app.id),
    packageVersion: app.packageVersion?.trim() || DEFAULT_PACKAGE_VERSION,
  }
}

export function toPackage(app: PocketApp): PocketPackage {
  const identity = ensurePackageIdentity(app)
  const exportedAt = new Date().toISOString()
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt,
    AIGC: buildAigcMetadata(exportedAt),
    app: {
      name: app.name,
      description: app.description,
      files: app.files,
      entry: app.entry,
      messages: app.messages,
      role: app.role,
      presetId: app.presetId,
      packageKey: identity.packageKey,
      packageVersion: identity.packageVersion,
      ports: app.ports,
      recordContractVersion: app.recordContractVersion,
      recordDeclaration: app.recordDeclaration,
      requestedCapabilities: app.requestedCapabilities,
      acceptShare: app.acceptShare,
      acceptScan: app.acceptScan,
      acceptKeyboard: app.acceptKeyboard,
      quickActions: app.quickActions,
      homeWidget: app.homeWidget,
      preferredOrientation: app.preferredOrientation,
      themeColor: normalizeThemeColor(app.themeColor),
      colorScheme: normalizeColorScheme(app.colorScheme),
      icon: app.icon,
      category: app.category?.trim() || undefined,
      createPrompt: normalizeCreatePrompt(app.createPrompt),
      appSpec: parseAppSpec(app.appSpec),
      // Local-only omitted: archivedAt / lastOpenedAt / openCount / listPreview / conversation / restorePoint / restorePointAt / createPending / createDraft / createPlan
    },
  }
}

export function serializePackage(app: PocketApp): string {
  // Exchange shape is Open App Protocol; sepzok-app remains ingress-only via parsePackage.
  return serializeOpenAppPackage(app)
}

function isLightAppPackageFormat(format: unknown): boolean {
  return format === 'sepzok-app'
}

export function parsePackage(raw: string): PocketPackage {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error(t('library.export.error.invalidJson'))
  }
  const pkg = data as PocketPackage
  if (!isLightAppPackageFormat(pkg.format) || pkg.version !== 1 || !pkg.app) {
    throw new Error(t('library.export.error.unrecognizedFormat'))
  }
  if (!pkg.app.files || typeof pkg.app.files !== 'object') {
    throw new Error(t('library.export.error.missingFiles'))
  }
  if (!pkg.app.name?.trim()) {
    throw new Error(t('library.export.error.missingName'))
  }
  return { ...pkg, format: 'sepzok-app' }
}

export function packageToApp(
  pkg: PocketPackage,
  newId = true,
  legacyTable: readonly LegacyIdRow[] = LEGACY_IDS,
): PocketApp {
  const now = Date.now()
  return {
    id: newId ? createId('app') : pkg.app.id || createId('app'),
    name: pkg.app.name,
    description: pkg.app.description || '',
    files: rewriteLegacyHostApiFiles(
      rewriteLightAppHostGlobals(pkg.app.files),
      legacyTable,
    ),
    entry: pkg.app.entry || 'index.html',
    messages: Array.isArray(pkg.app.messages) ? pkg.app.messages : [],
    createdAt: now,
    updatedAt: now,
    role: pkg.app.role === 'home' ? 'home' : 'app',
    presetId: pkg.app.presetId,
    packageKey:
      typeof pkg.app.packageKey === 'string' && pkg.app.packageKey.trim()
        ? pkg.app.packageKey.trim()
        : undefined,
    packageVersion:
      typeof pkg.app.packageVersion === 'string' &&
      pkg.app.packageVersion.trim()
        ? pkg.app.packageVersion.trim()
        : undefined,
    ports: normalizePorts(pkg.app.ports),
    // Imported packages are not Agent-authored: detected uses are declared once, here.
    recordContractVersion: pkg.app.recordContractVersion,
    recordDeclaration: pkg.app.recordDeclaration,
    requestedCapabilities: pkg.app.recordDeclaration === 'cleared' ? [] : declareDetectedHostCapabilityUse(
      pkg.app.files,
      rewriteLegacyRequestedCapabilities(pkg.app.requestedCapabilities, legacyTable) ?? (pkg.app.requestedCapabilities ? [] : undefined),
    ),
    acceptShare: normalizeAcceptShare(pkg.app.acceptShare),
    acceptScan: normalizeAcceptScan(pkg.app.acceptScan),
    acceptKeyboard: normalizeAcceptKeyboard(pkg.app.acceptKeyboard),
    quickActions: normalizeQuickActions(pkg.app.quickActions),
    homeWidget: normalizeHomeWidget(pkg.app.homeWidget, pkg.app.files),
    preferredOrientation: normalizePreferredOrientation(
      pkg.app.preferredOrientation,
    ),
    themeColor: normalizeThemeColor(pkg.app.themeColor),
    colorScheme: normalizeColorScheme(pkg.app.colorScheme),
    icon: normalizeAppIcon(pkg.app.icon),
    category:
      typeof pkg.app.category === 'string' && pkg.app.category.trim()
        ? pkg.app.category.trim()
        : undefined,
    createPrompt: normalizeCreatePrompt(pkg.app.createPrompt),
    appSpec: parseAppSpec(pkg.app.appSpec),
    ...(pkg.app.openAppAnnex
      ? { openAppAnnex: structuredClone(pkg.app.openAppAnnex) }
      : {}),
    // Local-only: archivedAt / lastOpenedAt / openCount / listPreview / restorePoint / restorePointAt never imported
  }
}

function normalizeAcceptShare(
  value: PocketApp['acceptShare'] | undefined,
): PocketApp['acceptShare'] | undefined {
  if (!value || !Array.isArray(value.mimeTypes)) return undefined
  const mimeTypes = value.mimeTypes
    .map((m) => String(m || '').trim().toLowerCase())
    .filter((m) => m && m !== '*/*')
  if (!mimeTypes.length) return undefined
  return { mimeTypes }
}

export function downloadText(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json; charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function downloadBytes(filename: string, bytes: ArrayBuffer, mimeType: string): void {
  const blob = new Blob([bytes], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function copyToClipboard(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return
    }
  } catch {
    // fall through to textarea fallback
  }

  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(ta)
  if (!ok) {
    throw new Error(t('library.export.error.clipboardWrite'))
  }
}

/**
 * @deprecated User-channel link/fetch install is removed.
 * Use file / clipboard / system share package bytes, nearby LAN transfer,
 * or downloadOfficialAppPackage for the official channel.
 */
export async function fetchPackageFromSource(
  _slugOrUrl: string,
  _origin?: string,
): Promise<never> {
  throw new Error(linkInstallForbiddenMessage())
}
