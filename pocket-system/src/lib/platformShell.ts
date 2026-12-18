// Shell identity from the page origin. Leaf module: no i18n or UI imports.

/** Bundled Android shell serves from this virtual origin. */
export function isAndroidShell(): boolean {
  return location.hostname === 'appassets.androidplatform.net'
}

/** Bundled iOS app serves from this virtual host (sepzok:// scheme). */
export function isIosShell(): boolean {
  return (
    location.hostname === 'appassets.sepzok.runtime' ||
    location.hostname === 'appassets.sepzod.runtime'
  )
}

/** Bundled macOS desktop app (sepzok://appassets.sepzok.desktop). */
export function isMacShell(): boolean {
  return location.hostname === 'appassets.sepzok.desktop'
}

/** Either installed app (Android APK, iOS WKWebView, or macOS WKWebView). */
export function isNativeShell(): boolean {
  return isAndroidShell() || isIosShell() || isMacShell()
}
