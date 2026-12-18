/** Host chrome appearance: light / dark / follow system. */

import { addHostCustomEventListener } from './bridgeChannel.ts'
import { isAndroidShell, isIosShell } from './a2hs.ts'
import { hostStorageGet, hostStorageSet } from './hostStorage.ts'
import { pushNativeSystemUi } from './systemUiSync.ts'

export type HostAppearance = 'light' | 'dark' | 'system'
export type HostColorScheme = 'light' | 'dark'

export const SYSTEM_COLOR_SCHEME_EVENT = 'sepzap-system-color-scheme'

export const HOST_APPEARANCE_KEY = 'sepzok.hostAppearance.v1'
export const HOST_APPEARANCE_CHANGE_EVENT = 'sepzok-host-appearance-change'
/** Factory default: light 灰白. Follow-system is opt-in (avoids first-run dark). */
export const DEFAULT_HOST_APPEARANCE: HostAppearance = 'light'

export const HOST_THEME_LIGHT = '#ededed'
export const HOST_THEME_DARK = '#111111'
export const HOST_TAB_ACCENT_LIGHT = '#5c3a24'
export const HOST_TAB_ACCENT_DARK = '#fde4bf'

const APPEARANCES = new Set<string>(['light', 'dark', 'system'])

export function isHostAppearance(value: unknown): value is HostAppearance {
  return typeof value === 'string' && APPEARANCES.has(value)
}

function readNativeSystemColorScheme(): HostColorScheme | null {
  if (typeof window === 'undefined') return null
  try {
    if (isAndroidShell()) {
      const bridge = window.SepzokAndroid
      if (typeof bridge?.systemColorScheme === 'function') {
        const value = bridge.systemColorScheme()
        if (value === 'dark' || value === 'light') return value
      }
      // Old APK: WebView matchMedia follows the app theme, not the phone.
      return 'light'
    }
    if (isIosShell()) {
      const bridge = window.SepzokIos
      if (typeof bridge?.systemColorScheme === 'function') {
        const value = bridge.systemColorScheme()
        if (value === 'dark' || value === 'light') return value
      }
      return 'light'
    }
  } catch {
    /* ignore */
  }
  return null
}

function prefersDark(): boolean {
  const native = readNativeSystemColorScheme()
  if (native) return native === 'dark'
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function resolveHostColorScheme(
  mode: HostAppearance = loadHostAppearance(),
): HostColorScheme {
  if (mode === 'dark') return 'dark'
  if (mode === 'light') return 'light'
  return prefersDark() ? 'dark' : 'light'
}

function migrateLegacyTheme(): HostAppearance | null {
  try {
    const legacy = hostStorageGet('sepzok.theme.v1')
    if (legacy === 'dark') return 'dark'
    if (legacy === 'light') return 'light'
  } catch {
    /* ignore */
  }
  return null
}

export function loadHostAppearance(): HostAppearance {
  try {
    const raw = hostStorageGet(HOST_APPEARANCE_KEY)
    if (isHostAppearance(raw)) return raw
  } catch {
    /* ignore */
  }
  return migrateLegacyTheme() ?? DEFAULT_HOST_APPEARANCE
}

export function saveHostAppearance(mode: HostAppearance): void {
  if (!isHostAppearance(mode)) {
    throw new Error(`无效显示模式：${String(mode)}`)
  }
  try {
    hostStorageSet(HOST_APPEARANCE_KEY, mode)
  } catch {
    /* ignore */
  }
  applyHostAppearance(mode)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(HOST_APPEARANCE_CHANGE_EVENT, { detail: { mode } }),
    )
  }
}

export function themeColorForScheme(scheme: HostColorScheme): string {
  return scheme === 'dark' ? HOST_THEME_DARK : HOST_THEME_LIGHT
}

/** Paint data-appearance. Default (hum) chrome follows this; other skins keep their tokens. */
export function applyHostAppearance(
  mode: HostAppearance = loadHostAppearance(),
): HostColorScheme {
  const scheme = resolveHostColorScheme(mode)
  if (typeof document === 'undefined') return scheme
  const root = document.documentElement
  root.dataset.appearance = scheme
  if (root.dataset.skin === 'hum' || !root.dataset.skin) {
    root.style.colorScheme = scheme
    const themeColor = themeColorForScheme(scheme)
    const themeMeta = document.querySelector('meta[name="theme-color"]')
    if (themeMeta) themeMeta.setAttribute('content', themeColor)
    pushNativeSystemUi({ themeColor, colorScheme: scheme })
  }
  return scheme
}

export function subscribeHostAppearance(
  callback: (mode: HostAppearance) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => callback(loadHostAppearance())
  const stopAppearance = addHostCustomEventListener(HOST_APPEARANCE_CHANGE_EVENT, handler)
  window.addEventListener('storage', handler)
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const onSystem = () => {
    if (loadHostAppearance() === 'system') applyHostAppearance('system')
  }
  media.addEventListener('change', onSystem)
  const stopScheme = addHostCustomEventListener(SYSTEM_COLOR_SCHEME_EVENT, onSystem)
  const onVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      onSystem()
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible)
  }
  return () => {
    stopAppearance()
    window.removeEventListener('storage', handler)
    media.removeEventListener('change', onSystem)
    stopScheme()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}

export function installHostAppearanceRuntime(): () => void {
  applyHostAppearance()
  return subscribeHostAppearance((mode) => {
    applyHostAppearance(mode)
  })
}
