import { useEffect, useState } from 'react'
import { serializePackage } from '../exportImport.ts'
import { isAndroidShell } from '../a2hs.ts'
import { capabilityOn } from '../capability/query.ts'
import {
  renderAppIconPngBase64,
  renderLetterIconPngBase64,
} from '../appIcons/raster.ts'
import { t } from '../i18n/runtime.ts'
import type { PocketApp } from '../../types.ts'
import { loadCachedCloudAccount } from '../cloud/prefs.ts'
import { PACK_APK_CHANGED, isDesktopPackApkReady } from './desktopPackHost.ts'
import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { callPluginByRole } from '../nativeHostBridge.ts'
import { packPlayerTemplateKind } from './capabilityFit.ts'
import { playerStripAssetPrefixes } from './packStripAssets.ts'
import { canPackLightAppApk, packLightAppApkBlockedReason } from './eligibility.ts'

export type PackApkResult = {
  path: string
  packageName: string
  versionCode: number
  versionName: string
  fileName: string
  downloadPath?: string
  installUrl?: string
}

const PACK_ICON_SIZES = [48, 72, 96, 144, 192] as const

function hostToken(): string {
  const token = window.__sepzokHostBridgeToken
  if (!token) throw new Error(t('library.apps.packApk.needHost'))
  return token
}

function callPackRpc(method: string, body: Record<string, unknown>): Record<string, unknown> {
  const android = window.SepzokAndroid
  // Member call. Extracting pluginCall breaks the Android WebView bridge.
  if (!android || typeof android.pluginCall !== 'function') {
    throw new Error(t('library.apps.packApk.unavailable'))
  }
  hostToken()
  const raw = callPluginByRole('apk-pack', method, JSON.stringify(body))
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error(t('library.apps.packApk.badResponse'))
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(t('library.apps.packApk.badResponse'))
  }
  const row = parsed as Record<string, unknown>
  if (row.ok === false) {
    const nested =
      row.body && typeof row.body === 'object'
        ? (row.body as { error?: unknown }).error
        : ''
    throw new Error(String(row.error || nested || t('library.apps.packApk.failed')))
  }
  return row
}

export function packApkAvailable(): boolean {
  if (!capabilityOn('packApk')) return false
  if (isAndroidShell()) {
    const android = window.SepzokAndroid
    if (typeof android?.pluginCall !== 'function') return false
    const token =
      typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() : ''
    if (!token) return false
    try {
      const raw = callPluginByRole('apk-pack', 'available', '{}')
      const parsed = JSON.parse(raw) as { ok?: unknown; hasTemplate?: unknown }
      return parsed.ok === true && parsed.hasTemplate === true
    } catch {
      return false
    }
  }
  return isDesktopPackApkReady()
}

export function usePackApkAvailable(): boolean {
  const [on, setOn] = useState(() => packApkAvailable())
  useEffect(() => {
    const sync = () => setOn(packApkAvailable())
    sync()
    window.addEventListener(PACK_APK_CHANGED, sync)
    return () => window.removeEventListener(PACK_APK_CHANGED, sync)
  }, [])
  return on
}

async function rasterPackIcons(app: PocketApp): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  for (const size of PACK_ICON_SIZES) {
    const png = app.icon
      ? await renderAppIconPngBase64(app.icon, size)
      : await renderLetterIconPngBase64(
          app.name,
          size,
          app.icon?.background || '',
          app.icon?.color || '',
        )
    if (!png) {
      throw new Error(t('library.apps.packApk.iconFailed'))
    }
    out[String(size)] = png
  }
  return out
}

async function packLightAppApkDesktop(app: PocketApp): Promise<PackApkResult> {
  const iconPngs = await rasterPackIcons(app)
  let parsed: {
    ok?: unknown
    body?: Record<string, unknown>
    error?: unknown
  }
  try {
    const res = await fetch('/__sepzok/pack-installer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packageJson: serializePackage(app),
        appId: app.id,
        name: app.name,
        packageKey: app.packageKey || '',
        packageVersion: app.packageVersion || '',
        userKey: loadCachedCloudAccount()?.id || '',
        iconPngs,
        templateKind: packPlayerTemplateKind(app, officialNetworkAllowed()),
        stripAssetPrefixes: playerStripAssetPrefixes(app),
      }),
    })
    parsed = (await res.json()) as typeof parsed
  } catch {
    throw new Error(t('library.apps.packApk.badResponse'))
  }
  const body: Record<string, unknown> =
    parsed.body && typeof parsed.body === 'object' ? parsed.body : { ...parsed }
  if (parsed.ok === false) {
    throw new Error(String(body.error || parsed.error || t('library.apps.packApk.failed')))
  }
  return {
    path: '',
    packageName: String(body.packageName || ''),
    versionCode: Number(body.versionCode || 1),
    versionName: String(body.versionName || ''),
    fileName: String(body.fileName || 'app.apk'),
    downloadPath: String(body.downloadPath || ''),
    installUrl: String(body.installUrl || ''),
  }
}

export async function packLightAppApk(app: PocketApp): Promise<PackApkResult> {
  const blocked = packLightAppApkBlockedReason(app)
  if (blocked || !canPackLightAppApk(app)) {
    throw new Error(t(`library.apps.packApk.blocked.${blocked || 'empty'}`))
  }
  if (!isAndroidShell()) {
    if (!isDesktopPackApkReady()) {
      throw new Error(t('library.apps.packApk.unavailable'))
    }
    return packLightAppApkDesktop(app)
  }
  let iconPngBase64 = ''
  if (app.icon) {
    const png = await renderAppIconPngBase64(app.icon, 192)
    if (!png) {
      throw new Error(t('library.apps.packApk.iconFailed'))
    }
    iconPngBase64 = png
  }
  const row = callPackRpc('pack', {
    packageJson: serializePackage(app),
    appId: app.id,
    name: app.name,
    packageKey: app.packageKey || '',
    packageVersion: app.packageVersion || '',
    userKey: loadCachedCloudAccount()?.id || '',
    iconPngBase64,
    iconBackground: app.icon?.background || '',
    iconColor: app.icon?.color || '',
    templateKind: packPlayerTemplateKind(app, officialNetworkAllowed()),
    stripAssetPrefixes: playerStripAssetPrefixes(app),
  })
  return {
    path: String(row.path || ''),
    packageName: String(row.packageName || ''),
    versionCode: Number(row.versionCode || 1),
    versionName: String(row.versionName || ''),
    fileName: String(row.fileName || 'app.apk'),
  }
}

export function sharePackedApk(path: string): void {
  callPackRpc('share', { path })
}

export function installPackedApk(path: string): void {
  callPackRpc('install', { path })
}

export function downloadPackedApk(downloadPath: string, fileName = 'app.apk'): void {
  if (!downloadPath.startsWith('/__sepzok/pack-installer/local/')) {
    throw new Error(t('library.apps.packApk.failed'))
  }
  const a = document.createElement('a')
  a.href = downloadPath
  a.download = fileName
  a.rel = 'noopener'
  a.click()
}
