package app.sepzok.runtime

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

/**
 * singleTask MainActivity receives a new intent when the user returns from the
 * launcher. Only open=/share/VIEW should reload the WebView; a bare MAIN
 * bring-to-front must keep the live document.
 */
object HostStartNavigation {
    const val ACTION_MAIN = "android.intent.action.MAIN"
    const val ACTION_SEND = "android.intent.action.SEND"
    const val ACTION_SEND_MULTIPLE = "android.intent.action.SEND_MULTIPLE"
    const val ACTION_VIEW = "android.intent.action.VIEW"

    const val PREFS = "zaoget_host_boot"
    const val KEY_LAST_BOOT_VERSION_CODE = "last_boot_version_code"
    const val KEY_INSTALLER_LAUNCHED = "installer_launched_pending"

    fun shouldReloadWebView(
        action: String?,
        hasOpenParam: Boolean,
        hasSharePayload: Boolean,
    ): Boolean {
        if (hasOpenParam || hasSharePayload) return true
        return when (action) {
            ACTION_SEND, ACTION_SEND_MULTIPLE, ACTION_VIEW -> true
            else -> false
        }
    }

    /**
     * After an application update the next cold start is a fresh home, not the
     * settings page the user left to install. Missing last code is the first
     * boot of this stamp (including the rollout that adds it).
     */
    fun shouldForceHomeAfterUpdate(
        lastBootVersionCode: Long?,
        currentVersionCode: Long,
        installerLaunched: Boolean,
    ): Boolean {
        if (installerLaunched) return true
        if (currentVersionCode < 1) return false
        return lastBootVersionCode == null || lastBootVersionCode != currentVersionCode
    }

    fun markInstallerLaunched(context: Context) {
        context
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_INSTALLER_LAUNCHED, true)
            .apply()
    }

    fun consumeForceHomeAfterUpdate(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val current = currentVersionCode(context)
        val last =
            if (prefs.contains(KEY_LAST_BOOT_VERSION_CODE)) {
                prefs.getLong(KEY_LAST_BOOT_VERSION_CODE, 0L).takeIf { it >= 1L }
            } else {
                null
            }
        val installerLaunched = prefs.getBoolean(KEY_INSTALLER_LAUNCHED, false)
        val force = shouldForceHomeAfterUpdate(last, current, installerLaunched)
        val edit = prefs.edit().putBoolean(KEY_INSTALLER_LAUNCHED, false)
        if (current >= 1L) {
            edit.putLong(KEY_LAST_BOOT_VERSION_CODE, current)
        }
        edit.apply()
        return force
    }

    fun currentVersionCode(context: Context): Long {
        val pm = context.packageManager
        val pkg = context.packageName
        val info =
            if (Build.VERSION.SDK_INT >= 33) {
                pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(pkg, 0)
            }
        return if (Build.VERSION.SDK_INT >= 28) {
            info.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            info.versionCode.toLong()
        }
    }
}
