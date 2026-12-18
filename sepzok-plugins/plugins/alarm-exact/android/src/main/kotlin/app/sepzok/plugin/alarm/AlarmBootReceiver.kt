package app.sepzok.plugin.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Re-arms exact alarms after reboot or package replace. Present only when this plugin is in the build. */
class AlarmBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (
            action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }
        RemindCore(context.applicationContext).rescheduleAllFromStore()
    }
}
