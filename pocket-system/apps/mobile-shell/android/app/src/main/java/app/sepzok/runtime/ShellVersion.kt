package app.sepzok.runtime

import android.app.Activity
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONObject

/**
 * Installed version. Store packages answer this without the update plugin.
 * Field names match the update plugin's local version body.
 */
object ShellVersion {
    fun body(activity: Activity): JSONObject {
        val pm = activity.packageManager
        val pkg = activity.packageName
        val info =
            if (Build.VERSION.SDK_INT >= 33) {
                pm.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(pkg, 0)
            }
        val versionCode =
            if (Build.VERSION.SDK_INT >= 28) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }
        val canInstall =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    pm.canRequestPackageInstalls()
                } catch (_: SecurityException) {
                    // Open/store cores omit REQUEST_INSTALL_PACKAGES; the API throws then.
                    false
                }
            } else {
                true
            }
        return JSONObject()
            .put("versionCode", versionCode)
            .put("versionName", info.versionName ?: "")
            .put("packageName", pkg)
            .put("defaultManifestUrl", BuildConfig.APP_UPDATE_MANIFEST_URL.trim())
            .put("canRequestPackageInstalls", canInstall)
            .put("adsOmitted", BuildConfig.ADS_OMITTED)
    }
}
