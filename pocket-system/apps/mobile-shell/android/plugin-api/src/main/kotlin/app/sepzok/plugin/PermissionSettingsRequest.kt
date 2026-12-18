package app.sepzok.plugin

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings

/**
 * Notification permission, then exact-alarm settings, then optional full-screen-intent settings.
 * Alert and remind plugins share this sequence. The host activity owns the launcher.
 */
object PermissionSettingsRequest {
    fun start(
        session: HostActivitySession,
        fullScreenIntent: Boolean,
        onFinished: () -> Unit,
    ) {
        session.runOnMain {
            val missing = missingNotifications(session)
            if (missing.isEmpty()) {
                continueAfterRuntime(session, fullScreenIntent, onFinished)
            } else {
                session.requestRuntimePermissions(missing) {
                    continueAfterRuntime(session, fullScreenIntent, onFinished)
                }
            }
        }
    }

    internal fun continueAfterRuntime(
        session: HostActivitySession,
        fullScreenIntent: Boolean,
        onFinished: () -> Unit,
    ) {
        if (!openSettings(session, fullScreenIntent)) {
            onFinished()
            return
        }
        val remove = arrayOf<() -> Unit>({})
        val unsubscribe =
            session.addResumeListener {
                remove[0]()
                onFinished()
            }
        remove[0] = unsubscribe
    }

    fun missingNotifications(session: HostActivitySession): Array<String> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return emptyArray()
        val name = Manifest.permission.POST_NOTIFICATIONS
        if (session.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED) {
            return emptyArray()
        }
        return arrayOf(name)
    }

    private fun openSettings(session: HostActivitySession, fullScreenIntent: Boolean): Boolean {
        var opened = false
        if (!session.canScheduleExactAlarms()) {
            val intent =
                Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                    data = Uri.parse("package:${session.packageName}")
                }
            if (session.startActivity(intent)) opened = true
        }
        if (fullScreenIntent && !session.canUseFullScreenIntent()) {
            val intent =
                Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                    data = Uri.parse("package:${session.packageName}")
                }
            if (session.startActivity(intent)) opened = true
        }
        return opened
    }
}
