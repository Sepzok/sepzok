package app.sepzok.runtime.bridge

import androidx.core.app.NotificationManagerCompat
import app.sepzok.plugin.AbsentHost
import app.sepzok.plugin.AbsentPlugins
import app.sepzok.plugin.PermissionSettingsRequest
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.ShellVersion
import java.io.File
import org.json.JSONObject

/** Services an absent plugin envelope can ask the host activity for. */
object HostAbsentServices {
    fun register(activity: MainActivity) {
        AbsentPlugins.register(object : AbsentHost {
            override fun requestAlertPermissions() {
                PermissionSettingsRequest.start(
                    activity.hostActivitySession,
                    fullScreenIntent = true,
                ) {
                    val enabled = activity.hostActivitySession.notificationsEnabled()
                    val json =
                        JSONObject()
                            .put("notifications", if (enabled) "granted" else "denied")
                            .put("canScheduleExact", false)
                            .put("canUseFullScreenIntent", false)
                    activity.hostActivitySession.postPageEvent("sepzap-alert-permission", json.toString())
                }
            }

            override fun notificationsEnabled(): Boolean =
                NotificationManagerCompat.from(activity).areNotificationsEnabled()

            override fun deleteRelative(path: String) {
                File(activity.filesDir, path).deleteRecursively()
            }

            override fun shellVersion(): JSONObject = ShellVersion.body(activity)
        })
    }
}
