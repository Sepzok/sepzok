package app.sepzok.plugin.alert

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Re-arms full-screen alerts after reboot or package replace. Exact alarms re-arm in their own plugin. */
class AlertBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (
            action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }
        Log.i(TAG, "reschedule alerts after $action")
        val app = context.applicationContext
        AlertCore(app).rescheduleAllFromStore()
    }

    companion object {
        private const val TAG = "PocketAlertBoot"
    }
}
