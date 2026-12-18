package app.sepzok.plugin.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Receives exact-alarm broadcasts and delegates to [RemindCore]. */
class RemindAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != RemindCore.ACTION_FIRE) return
        val id = intent.getStringExtra(RemindCore.EXTRA_REMIND_ID)?.trim().orEmpty()
        if (id.isEmpty()) {
            Log.w(TAG, "alarm missing remindId")
            return
        }
        RemindCore(context.applicationContext).onAlarmFired(id)
    }

    companion object {
        private const val TAG = "PocketRemindReceiver"
    }
}
