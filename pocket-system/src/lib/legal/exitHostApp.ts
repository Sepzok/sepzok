/**
 * Exit the installed host without entering the app.
 *
 * Platforms with a native exit bridge (Android `activity.finish()`,
 * macOS `NSApp.terminate(nil)`) invoke `exitApp(token)` directly on the
 * bridge object — extracting the function first breaks the Android
 * WebView injection (see `android-js-bridge-invoke`).
 *
 * Platforms without a public exit API (iOS per App Store Review
 * Guidelines, and regular browser tabs where `window.close()` is a
 * no-op) return `'stay'` so the blocking gate keeps the user out of the
 * app and shows a clear in-gate message instead of blanking the DOM.
 */

type HostBridgeWindow = {
  SepzokAndroid?: { exitApp?: (token?: string) => void }
  SepzokIos?: { exitApp?: (token?: string) => void }
  SepzokMac?: { exitApp?: (token?: string) => void }
  __sepzokHostBridgeToken?: string
}

export function hostBridgeTokenForExit(
  win: HostBridgeWindow | undefined,
): string {
  return win?.__sepzokHostBridgeToken?.trim() || ''
}

export function exitHostApp(
  win: HostBridgeWindow | undefined = typeof window !== 'undefined'
    ? (window as unknown as HostBridgeWindow)
    : undefined,
): 'bridge' | 'stay' {
  const token = hostBridgeTokenForExit(win)
  if (win?.SepzokAndroid && typeof win.SepzokAndroid.exitApp === 'function') {
    try {
      win.SepzokAndroid.exitApp(token)
      return 'bridge'
    } catch {
      return 'stay'
    }
  }
  if (win?.SepzokMac && typeof win.SepzokMac.exitApp === 'function') {
    try {
      win.SepzokMac.exitApp(token)
      return 'bridge'
    } catch {
      return 'stay'
    }
  }
  if (win?.SepzokIos && typeof win.SepzokIos.exitApp === 'function') {
    try {
      win.SepzokIos.exitApp(token)
      return 'bridge'
    } catch {
      return 'stay'
    }
  }
  return 'stay'
}
