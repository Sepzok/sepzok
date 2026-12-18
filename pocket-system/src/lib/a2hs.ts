/** Add-to-home-screen / PWA install helpers. */

import { t } from './i18n/runtime.ts'
import { isAndroidShell, isIosShell, isMacShell, isNativeShell } from './platformShell.ts'

export { isAndroidShell, isIosShell, isMacShell, isNativeShell }

export type A2hsMode = 'prompt' | 'hint' | 'already'

export interface A2hsResult {
  ok: boolean
  mode: A2hsMode
  message: string
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent
  }
}

let deferredPrompt: BeforeInstallPromptEvent | null = null

/** Call once at app startup to capture the browser install prompt when available. */
export function installA2hsPromptListener(): () => void {
  const onBeforeInstall = (event: BeforeInstallPromptEvent) => {
    event.preventDefault()
    deferredPrompt = event
  }
  window.addEventListener('beforeinstallprompt', onBeforeInstall)
  return () => {
    window.removeEventListener('beforeinstallprompt', onBeforeInstall)
    deferredPrompt = null
  }
}

export function isStandaloneDisplay(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    // legacy iOS Safari
    ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
  )
}


/** Tag document before React paint; WebView already applies system-bar padding. */
export function markAndroidShell(): void {
  if (!isAndroidShell()) return
  document.documentElement.classList.add('android-shell')
}

export function markIosShell(): void {
  if (!isIosShell()) return
  document.documentElement.classList.add('ios-shell')
}

export function markMacShell(): void {
  if (!isMacShell()) return
  document.documentElement.classList.add('mac-shell')
}

export function markNativeShell(): void {
  markAndroidShell()
  markIosShell()
  markMacShell()
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window)
}

function isInAppBrowser(): boolean {
  const ua = navigator.userAgent
  return /MicroMessenger|QQ\/|Weibo|DingTalk|AlipayClient|ByteDance|aweme/i.test(ua)
}

export function canTriggerInstallPrompt(): boolean {
  return deferredPrompt !== null
}

export async function requestAddToHomeScreen(): Promise<A2hsResult> {
  if (isStandaloneDisplay()) {
    return {
      ok: true,
      mode: 'already',
      message: t('errors.a2hs.alreadyStandalone'),
    }
  }

  if (isNativeShell()) {
    return {
      ok: true,
      mode: 'already',
      message: t('errors.a2hs.alreadyAndroidApp'),
    }
  }

  if (deferredPrompt) {
    try {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      deferredPrompt = null
      if (outcome === 'accepted') {
        return {
          ok: true,
          mode: 'prompt',
          message: t('errors.a2hs.added'),
        }
      }
      return {
        ok: true,
        mode: 'prompt',
        message: t('errors.a2hs.installCancelled'),
      }
    } catch {
      deferredPrompt = null
      return {
        ok: false,
        mode: 'hint',
        message: t('errors.a2hs.promptFailed'),
      }
    }
  }

  if (isInAppBrowser()) {
    return {
      ok: true,
      mode: 'hint',
      message: t('errors.a2hs.inAppBrowser'),
    }
  }

  if (isIosSafari()) {
    return {
      ok: true,
      mode: 'hint',
      message: t('errors.a2hs.iosHint'),
    }
  }

  return {
    ok: true,
    mode: 'hint',
    message: t('errors.a2hs.genericHint'),
  }
}
