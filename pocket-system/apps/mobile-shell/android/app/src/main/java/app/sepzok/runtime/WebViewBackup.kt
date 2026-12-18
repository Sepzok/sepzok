package app.sepzok.runtime

/**
 * Chromium's default data directory when WebView.setDataDirectorySuffix is not used.
 * Auto Backup domain "root" is the app data directory, so this path is app_webview.
 */
object WebViewBackup {
    const val DATA_DIR = "app_webview"
}
