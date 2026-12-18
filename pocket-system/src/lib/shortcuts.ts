import type { AppIcon } from '../types'
import { isAndroidShell, isIosShell } from './a2hs'
import { renderAppIconPngBase64 } from './appIcons/raster.ts'
import { copyToClipboard } from './exportImport'
import { t } from './i18n/runtime.ts'
import { buildOpenLink } from './packageLinks'
import { isIosStoreWebTier } from './webPwa/iosStoreWebTier.ts'

function onIosStoreTier(): boolean {
  return typeof location !== 'undefined' && isIosStoreWebTier()
}

function hostBridgeToken(): string {
  return typeof window !== 'undefined' ? window.__sepzokHostBridgeToken?.trim() || '' : ''
}

export type PinShortcutMode = 'native' | 'hint' | 'unsupported'

export interface PinShortcutResult {
  ok: boolean
  mode: PinShortcutMode
  message: string
  alreadyPinned?: boolean
}

export function canPinAppShortcut(iosStoreTier: boolean = onIosStoreTier()): boolean {
  if (typeof window === 'undefined') return false
  if (window.SepzokAndroid?.canPinShortcut?.()) return true
  if (!iosStoreTier && window.SepzokIos?.canPinShortcut?.()) return true
  return false
}

export function isAppShortcutPinned(appId: string): boolean {
  if (typeof window === 'undefined') return false
  const id = appId.trim()
  if (!id) return false
  try {
    const android = window.SepzokAndroid
    if (android && typeof android.isShortcutPinned === 'function') {
      return android.isShortcutPinned(hostBridgeToken(), id) === true
    }
    const ios = window.SepzokIos
    if (ios && typeof ios.isShortcutPinned === 'function') {
      return ios.isShortcutPinned(hostBridgeToken(), id) === true
    }
    return false
  } catch {
    return false
  }
}

export async function requestPinAppShortcut(app: {
  id: string
  name: string
  icon?: AppIcon
}): Promise<PinShortcutResult> {
  const id = app.id.trim()
  if (!id) {
    throw new Error(t('errors.shortcuts.missingAppId'))
  }
  const label = app.name.trim() || t('errors.shortcuts.defaultLabel')

  const android = window.SepzokAndroid
  if (android?.canPinShortcut?.()) {
    try {
      let iconPng = ''
      if (app.icon) {
        iconPng = (await renderAppIconPngBase64(app.icon, 192)) || ''
        if (!iconPng) {
          return {
            ok: false,
            mode: 'unsupported',
            message: t('errors.shortcuts.iconGenerateFailed'),
          }
        }
      }
      const alreadyPinned = isAppShortcutPinned(id)
      android.pinShortcut(hostBridgeToken(), id, label, iconPng)
      if (alreadyPinned) {
        return {
          ok: true,
          mode: 'native',
          message: '',
          alreadyPinned: true,
        }
      }
      return {
        ok: true,
        mode: 'native',
        message: t('errors.shortcuts.confirmPin', { label }),
      }
    } catch {
      return {
        ok: false,
        mode: 'unsupported',
        message: t('errors.shortcuts.createFailed'),
      }
    }
  }

  const ios = window.SepzokIos
  if (
    !onIosStoreTier() &&
    ios?.canPinShortcut?.() &&
    typeof ios.pinShortcut === 'function'
  ) {
    try {
      let iconPng = ''
      if (app.icon) {
        iconPng = (await renderAppIconPngBase64(app.icon, 192)) || ''
      }
      const raw = ios.pinShortcut(hostBridgeToken(), id, label, iconPng)
      let parsed: {
        ok?: boolean
        error?: string
        body?: { message?: string; error?: string }
      }
      try {
        parsed = JSON.parse(raw || '') as typeof parsed
      } catch {
        return {
          ok: false,
          mode: 'unsupported',
          message: t('errors.shortcuts.createFailed'),
        }
      }
      if (parsed.ok !== true) {
        return {
          ok: false,
          mode: 'unsupported',
          message:
            parsed.body?.error ||
            parsed.error ||
            t('errors.shortcuts.createFailed'),
        }
      }
      return {
        ok: true,
        mode: 'native',
        message:
          parsed.body?.message ||
          t('errors.shortcuts.iosGuidedPin', { label }),
      }
    } catch {
      return {
        ok: false,
        mode: 'unsupported',
        message: t('errors.shortcuts.createFailed'),
      }
    }
  }

  if (isAndroidShell() || isIosShell()) {
    return {
      ok: false,
      mode: 'unsupported',
      message: t('errors.shortcuts.androidVersionUnsupported'),
    }
  }

  try {
    const link = buildOpenLink(id)
    await copyToClipboard(link)
    return {
      ok: true,
      mode: 'hint',
      message: t('errors.shortcuts.linkCopied', { label }),
    }
  } catch {
    const link = buildOpenLink(id)
    return {
      ok: false,
      mode: 'hint',
      message: t('errors.shortcuts.bookmarkManually', { link }),
    }
  }
}
