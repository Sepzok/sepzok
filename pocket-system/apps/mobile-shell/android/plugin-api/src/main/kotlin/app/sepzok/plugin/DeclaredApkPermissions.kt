package app.sepzok.plugin

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

/** Install-time permissions from the merged application manifest. */
object DeclaredApkPermissions {
    fun load(context: Context): Set<String> {
        val pm = context.packageManager
        val pkg = context.packageName
        @Suppress("DEPRECATION")
        val info =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(
                    pkg,
                    PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()),
                )
            } else {
                pm.getPackageInfo(pkg, PackageManager.GET_PERMISSIONS)
            }
        return info.requestedPermissions?.toSet() ?: emptySet()
    }
}