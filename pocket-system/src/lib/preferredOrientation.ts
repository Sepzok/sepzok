import { isAndroidShell, isIosShell, isNativeShell } from './a2hs'
import { androidHostPluginIds } from './androidHostPlugins.generated.ts'
import { requireHostBridgeToken as requireNativeHostToken } from './nativeHostBridge.ts'
import { normalizePreferredOrientation } from './exportImport'
import { t } from './i18n/runtime.ts'
import type { AppPresentation } from './appSurface'
import type { PreferredOrientation } from '../types'

export type { PreferredOrientation }
export { normalizePreferredOrientation }

/**
 * Orientation the host should apply for a run surface.
 * Landscape apps only lock in standalone; workbench uses portrait (gate).
 */
export function effectiveRunOrientation(
  preferred: PreferredOrientation | undefined | null,
  presentation: AppPresentation,
): PreferredOrientation {
  const mode = normalizePreferredOrientation(preferred) ?? 'any'
  if (mode === 'landscape' && presentation !== 'standalone') {
    return 'portrait'
  }
  return mode
}

/**
 * Studio edit chrome must stay portrait even when the app meta is landscape.
 * Host landscape lock applies only in RunView standalone (not Studio preview).
 */
export function effectiveStudioHostOrientation(
  _preferred?: PreferredOrientation | undefined | null,
): PreferredOrientation {
  return 'portrait'
}

const CSS_LANDSCAPE = 'pocket-force-landscape'
const CSS_PORTRAIT = 'pocket-force-portrait'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.orientation.missingHostBridgeToken')),
  )
}

export function hasNativeOrientationBridge(): boolean {
  if (typeof window === 'undefined') return false
  if (isAndroidShell() && typeof window.SepzokAndroid?.pluginCall === 'function') {
    return true
  }
  if (isIosShell() && typeof window.SepzokIos?.orientationRpc === 'function') {
    return true
  }
  return false
}

function androidOrientationRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  // Chromium: @JavascriptInterface must be invoked as bridge.method(...).
  // Extracting pluginCall throws: "Java bridge method can't be invoked on a non-injected object".
  const android = window.SepzokAndroid
  const ios = window.SepzokIos
  let raw: string
  if (android && typeof android.pluginCall === 'function') {
    raw = android.pluginCall(
      requireHostBridgeToken(),
      androidHostPluginIds.orientation,
      method,
      JSON.stringify(body),
    )
  } else if (ios && typeof ios.orientationRpc === 'function') {
    raw = ios.orientationRpc(
      requireHostBridgeToken(),
      method,
      JSON.stringify(body),
    )
  } else {
    throw new Error(t('errors.orientation.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.orientation.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.orientation.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

function clearCssOrientationClasses(): void {
  if (typeof document === 'undefined') return
  document.documentElement.classList.remove(CSS_LANDSCAPE, CSS_PORTRAIT)
}

function hasCssClass(name: string): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.classList.contains(name)
}

function applyCssOrientationFallback(mode: 'landscape' | 'portrait'): void {
  if (typeof document === 'undefined') return
  clearCssOrientationClasses()
  document.documentElement.classList.add(
    mode === 'landscape' ? CSS_LANDSCAPE : CSS_PORTRAIT,
  )
}

/** DOM lib omits lock(); browsers expose it on ScreenOrientation. */
type ScreenOrientationWithLock = ScreenOrientation & {
  lock?: (
    orientation: 'landscape' | 'portrait' | 'any' | string,
  ) => Promise<void>
}

function screenOrientationApi(): ScreenOrientationWithLock | null {
  if (typeof screen === 'undefined' || !screen.orientation) return null
  return screen.orientation as ScreenOrientationWithLock
}

async function tryWebOrientationLock(
  mode: 'landscape' | 'portrait',
): Promise<void> {
  const orientation = screenOrientationApi()
  if (!orientation?.lock) return
  try {
    await orientation.lock(mode === 'landscape' ? 'landscape' : 'portrait')
  } catch {
    // Browser often requires fullscreen; CSS fallback covers this.
  }
}

async function unlockWebOrientation(): Promise<void> {
  const orientation = screenOrientationApi()
  if (!orientation?.unlock) return
  try {
    orientation.unlock()
  } catch {
    // ignore
  }
}

function applyNativeOrientation(mode: PreferredOrientation): void {
  if (mode === 'any') {
    const env = androidOrientationRpc('clear', {})
    if (!env.ok) {
      throw new Error(
        env.body.error ||
          t('errors.orientation.clearFailedHttp', { status: env.status }),
      )
    }
    return
  }
  const env = androidOrientationRpc('set', { orientation: mode })
  if (!env.ok) {
    throw new Error(
      env.body.error ||
        t('errors.orientation.setFailedHttp', { status: env.status }),
    )
  }
}

export type OrientationApplyPath = 'native' | 'css' | 'frame' | 'none'

/**
 * Apply host orientation for RunView. Android with orientationRpc uses Activity
 * lock; otherwise Web CSS fallback (and best-effort screen.orientation.lock).
 * Old Android APKs without the bridge use CSS — never pretend native succeeded.
 * Pass preferCss when native bridge failed so we do not retry native.
 */
export function applyPreferredOrientation(
  mode: PreferredOrientation | undefined | null,
  options?: { preferCss?: boolean },
): OrientationApplyPath {
  const resolved = normalizePreferredOrientation(mode) ?? 'any'

  if (!options?.preferCss && hasNativeOrientationBridge()) {
    clearCssOrientationClasses()
    applyNativeOrientation(resolved)
    return resolved === 'any' ? 'none' : 'native'
  }

  // Native APK/iOS app: Activity owns orientation. CSS #root rotate on top of
  // a landscape Activity yields blank fullscreen after 修改/全屏/回工作台.
  if (isNativeShell()) {
    clearCssOrientationClasses()
    if (resolved === 'any') {
      void unlockWebOrientation()
      return 'none'
    }
    if (hasNativeOrientationBridge()) {
      // preferCss after native failure — still do not CSS-rotate the SPA.
      console.error(
        '[pocket] preferredOrientation: native failed; skipping CSS fallback on shell',
      )
      return 'none'
    }
    return 'none'
  }

  if (resolved === 'any') {
    clearCssOrientationClasses()
    void unlockWebOrientation()
    return 'none'
  }

  // Web CSS portrait is only an undo of CSS landscape (or a keep).
  // Adding it on a landscape desktop viewport rotates #root off-screen.
  if (resolved === 'portrait') {
    return applyWebPortraitCss()
  }

  void tryWebOrientationLock(resolved)
  if (resolved === 'landscape') {
    clearCssOrientationClasses()
    return 'frame'
  }
  applyCssOrientationFallback(resolved)
  return 'css'
}

function applyWebPortraitCss(): OrientationApplyPath {
  if (hasCssClass(CSS_LANDSCAPE)) {
    void tryWebOrientationLock('portrait')
    applyCssOrientationFallback('portrait')
    return 'css'
  }
  if (hasCssClass(CSS_PORTRAIT)) {
    return 'css'
  }
  clearCssOrientationClasses()
  void unlockWebOrientation()
  return 'none'
}

/** Restore device / unspecified orientation (leave RunView). */
export function clearPreferredOrientation(): void {
  applyPreferredOrientation('any')
}

/**
 * Snap the shell back to portrait when leaving a landscape standalone layer.
 * Native lock uses portrait (not UNSPECIFIED) so a sideways phone still shows
 * the portrait workbench.
 * Web CSS portrait is applied only as undo/keep — see applyPreferredOrientation.
 */
export function restoreShellPortrait(
  options?: { preferCss?: boolean },
): OrientationApplyPath {
  return applyPreferredOrientation('portrait', options)
}

/** Host surfaces that may change orientation. Call sites must use this. */
export type HostOrientationCommand =
  | 'apply-landscape'
  | 'restore-portrait'
  | 'clear'

/**
 * Who may lock what:
 * - landscape: RunView standalone only
 * - portrait restore: Studio enter, workbench gate, leave landscape
 * - clear: leave non-landscape run / inactive Studio
 */
export function resolveRunOrientationCommand(
  preferred: PreferredOrientation | undefined | null,
  presentation: AppPresentation,
): HostOrientationCommand {
  const mode = effectiveRunOrientation(preferred, presentation)
  if (mode === 'landscape') return 'apply-landscape'
  if (mode === 'portrait') return 'restore-portrait'
  return 'clear'
}

export function resolveRunOrientationCleanup(
  previousEffective: PreferredOrientation,
): HostOrientationCommand {
  return previousEffective === 'landscape' ? 'restore-portrait' : 'clear'
}

export function resolveStudioOrientationCommand(): HostOrientationCommand {
  return 'restore-portrait'
}

export function commitHostOrientation(
  command: HostOrientationCommand,
  options?: { preferCss?: boolean },
): OrientationApplyPath {
  if (command === 'apply-landscape') {
    return applyPreferredOrientation('landscape', options)
  }
  if (command === 'restore-portrait') {
    return restoreShellPortrait(options)
  }
  clearPreferredOrientation()
  return 'none'
}

/** Apply a command; on native failure retry with preferCss (still no CSS rotate). */
export function commitHostOrientationSafe(
  command: HostOrientationCommand,
  onError?: (err: unknown) => void,
): OrientationApplyPath {
  try {
    return commitHostOrientation(command)
  } catch (err) {
    onError?.(err)
    return commitHostOrientation(command, { preferCss: true })
  }
}
