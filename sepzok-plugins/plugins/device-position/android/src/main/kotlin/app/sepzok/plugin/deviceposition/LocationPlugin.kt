package app.sepzok.plugin.deviceposition

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.LocationBridge

object LocationPlugin {
    private val permissions =
        arrayOf(
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.ACCESS_FINE_LOCATION,
        )

    fun register(host: HostContext) {
        LocationBridge.prompt = prompt@{ _, done ->
            val request = LocationBridge.requestPermissions
            if (request == null) {
                done(false)
                return@prompt
            }
            if (granted(host.appContext)) {
                done(true)
                return@prompt
            }
            request(permissions) { done(granted(host.appContext)) }
        }
    }

    private fun granted(context: Context): Boolean =
        permissions.all {
            context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED
        }
}
