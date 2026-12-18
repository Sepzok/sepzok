package app.sepzok.plugin.alert

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Receives exact-alarm broadcasts and delegates to [AlertCore]. */
class AlertAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != AlertCore.ACTION_FIRE) return
        val id = intent.getStringExtra(AlertCore.EXTRA_ALERT_ID)?.trim().orEmpty()
        if (id.isEmpty()) {
            Log.w(TAG, "alarm missing alertId")
            return
        }
        AlertCore(context.applicationContext).onAlarmFired(id)
    }

    companion object {
        private const val TAG = "PocketAlertReceiver"
    }
}
