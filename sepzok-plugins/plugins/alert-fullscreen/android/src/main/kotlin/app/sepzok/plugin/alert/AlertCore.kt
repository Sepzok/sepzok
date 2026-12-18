package app.sepzok.plugin.alert

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.sepzok.plugin.AlertBridge
import org.json.JSONArray
import org.json.JSONObject
/**
 * Exact-alarm scheduling + high-importance notification with full-screen intent
 * for sepzok.alert on Android. The page calls pluginCall.
 */
class AlertCore(
    private val context: Context,
) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val lock = Any()

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "schedule" -> ok(schedule(body))
                "cancel" -> {
                    val cancelled = cancel(body.optString("appId"), body.optString("id"))
                    ok(JSONObject().put("cancelled", cancelled))
                }
                "cancelAll" -> {
                    val n = cancelAll(body.optString("appId"))
                    ok(JSONObject().put("count", n))
                }
                "clearStore" -> ok(JSONObject().put("count", clearStore()))
                "list" -> ok(JSONObject().put("alerts", list(body.optString("appId"))))
                "available" -> ok(buildCapabilities())
                else -> err(400, "未知全屏提醒方法：$method")
            }
        } catch (e: AlertException) {
            err(e.status, e.message ?: "全屏提醒失败")
        } catch (e: Throwable) {
            Log.e(TAG, "alertRpc failed", e)
            err(500, "全屏提醒异常，请稍后再试")
        }
    }

    fun rescheduleAllFromStore() {
        synchronized(lock) {
            for (id in prefs.all.keys) {
                val raw = prefs.getString(id, null) ?: continue
                try {
                    val record = JSONObject(raw)
                    armAlarm(record)
                } catch (e: Throwable) {
                    Log.w(TAG, "skip corrupt alert $id", e)
                }
            }
        }
    }

    /** Called from [AlertAlarmReceiver] when an alarm fires. */
    fun onAlarmFired(id: String) {
        val record = synchronized(lock) {
            val raw = prefs.getString(id, null) ?: return
            prefs.edit().remove(id).apply()
            JSONObject(raw)
        }
        cancelAlarmPending(id)

        val deliver = AlertBridge.deliverToPage
        if (AlertBridge.hostResumed?.invoke() == true && deliver != null) {
            deliver.invoke(record.toString())
            return
        }
        showFullscreenNotification(record)
    }

    fun dismissNotification(id: String) {
        NotificationManagerCompat.from(context).cancel(notifId(id))
    }

    private fun schedule(body: JSONObject): JSONObject {
        val id = body.optString("id").trim()
        val appId = body.optString("appId").trim()
        val title = body.optString("title").trim()
        val fireAt = body.optLong("fireAt", -1L)
        if (id.isEmpty() || appId.isEmpty() || title.isEmpty()) {
            throw AlertException(400, "schedule 需要 id / appId / title")
        }
        if (fireAt <= 0L) throw AlertException(400, "schedule 需要 fireAt")
        if (!canScheduleExact()) {
            throw AlertException(
                403,
                "系统未允许精确闹钟。请在系统设置中允许随造安排精确闹钟后重试。",
            )
        }
        if (!notificationsEnabled()) {
            throw AlertException(
                403,
                "系统未允许通知。请在系统设置中允许随造发送通知后重试。",
            )
        }

        ensureChannel()
        val record =
            JSONObject()
                .put("id", id)
                .put("appId", appId)
                .put("fireAt", fireAt)
                .put("title", title)
                .put("body", body.optString("body", ""))
                .put("tag", body.optString("tag", "pocket-alert-$id"))
                .put("vibrate", body.optBoolean("vibrate", true))
                .put("sound", body.optBoolean("sound", true))

        synchronized(lock) {
            prefs.edit().putString(id, record.toString()).apply()
            armAlarm(record)
        }

        return JSONObject()
            .put("id", id)
            .put("fireAt", fireAt)
            .put("title", title)
            .put("body", record.optString("body"))
            .put("tag", record.optString("tag"))
            .put("alert", record)
    }

    private fun cancel(appId: String, id: String): Boolean {
        val trimmed = id.trim()
        if (trimmed.isEmpty()) return false
        synchronized(lock) {
            val raw = prefs.getString(trimmed, null) ?: return false
            val record = JSONObject(raw)
            if (appId.isNotBlank() && record.optString("appId") != appId) {
                return false
            }
            prefs.edit().remove(trimmed).apply()
            cancelAlarmPending(trimmed)
            dismissNotification(trimmed)
            return true
        }
    }

    private fun cancelAll(appId: String): Int {
        if (appId.isBlank()) throw AlertException(400, "缺少 appId")
        var n = 0
        synchronized(lock) {
            val toRemove = ArrayList<String>()
            for ((id, value) in prefs.all) {
                val raw = value as? String ?: continue
                try {
                    val record = JSONObject(raw)
                    if (record.optString("appId") == appId) {
                        toRemove.add(id)
                    }
                } catch (_: Exception) {
                    /* skip */
                }
            }
            val ed = prefs.edit()
            for (id in toRemove) {
                ed.remove(id)
                cancelAlarmPending(id)
                dismissNotification(id)
                n++
            }
            ed.apply()
        }
        return n
    }

    private fun clearStore(): Int {
        var n = 0
        synchronized(lock) {
            val toRemove = ArrayList<String>()
            for ((id, value) in prefs.all) {
                if (value is String) toRemove.add(id)
            }
            val ed = prefs.edit()
            for (id in toRemove) {
                ed.remove(id)
                cancelAlarmPending(id)
                dismissNotification(id)
                n++
            }
            ed.apply()
        }
        return n
    }

    private fun list(appId: String): JSONArray {
        if (appId.isBlank()) throw AlertException(400, "缺少 appId")
        val arr = JSONArray()
        synchronized(lock) {
            for ((_, value) in prefs.all) {
                val raw = value as? String ?: continue
                try {
                    val record = JSONObject(raw)
                    if (record.optString("appId") != appId) continue
                    arr.put(
                        JSONObject()
                            .put("id", record.optString("id"))
                            .put("fireAt", record.optLong("fireAt"))
                            .put("title", record.optString("title"))
                            .put("body", record.optString("body"))
                            .put("tag", record.optString("tag")),
                    )
                } catch (_: Exception) {
                    /* skip */
                }
            }
        }
        return arr
    }

    private fun armAlarm(record: JSONObject) {
        val id = record.optString("id")
        // Cancel then set so reschedule replaces any prior PendingIntent for this id.
        cancelAlarmPending(id)
        val fireAt = record.optLong("fireAt")
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi = alarmPendingIntent(id, record)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAt, pi)
        } else {
            am.setExact(AlarmManager.RTC_WAKEUP, fireAt, pi)
        }
    }

    private fun cancelAlarmPending(id: String) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val pi =
            PendingIntent.getBroadcast(
                context,
                id.hashCode(),
                Intent(context, AlertAlarmReceiver::class.java).setAction(ACTION_FIRE),
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        am.cancel(pi)
    }

    private fun alarmPendingIntent(id: String, record: JSONObject): PendingIntent {
        val intent =
            Intent(context, AlertAlarmReceiver::class.java).apply {
                action = ACTION_FIRE
                putExtra(EXTRA_ALERT_ID, id)
                putExtra(EXTRA_ALERT_JSON, record.toString())
            }
        return PendingIntent.getBroadcast(
            context,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun showFullscreenNotification(record: JSONObject) {
        ensureChannel()
        val id = record.optString("id")
        val title = record.optString("title")
        val body = record.optString("body")

        val fullScreenIntent =
            Intent(context, CallAlertActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_ALERT_JSON, record.toString())
            }

        if (!notificationsEnabled()) {
            Log.w(TAG, "notifications disabled; launching activity directly")
            launchCallAlertActivity(fullScreenIntent)
            return
        }

        val fullScreenPi =
            PendingIntent.getActivity(
                context,
                id.hashCode(),
                fullScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val contentPi =
            PendingIntent.getActivity(
                context,
                id.hashCode() xor 0x1111,
                fullScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val builder =
            NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title)
                .setContentText(
                    body.ifBlank { hostString("call_alert_default_title") },
                )
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(contentPi)
                .setFullScreenIntent(fullScreenPi, true)
                .setOngoing(true)

        if (record.optBoolean("vibrate", true)) {
            builder.setVibrate(longArrayOf(0, 200, 100, 200, 100, 200))
        }
        if (!record.optBoolean("sound", true)) {
            builder.setSilent(true)
        }

        try {
            NotificationManagerCompat.from(context).notify(notifId(id), builder.build())
        } catch (e: SecurityException) {
            Log.e(TAG, "notification permission denied; launching activity", e)
            launchCallAlertActivity(fullScreenIntent)
        } catch (e: Throwable) {
            Log.e(TAG, "notify failed; launching activity", e)
            launchCallAlertActivity(fullScreenIntent)
        }
    }

    private fun launchCallAlertActivity(fullScreenIntent: Intent) {
        try {
            context.startActivity(fullScreenIntent)
        } catch (e: Throwable) {
            Log.e(TAG, "startActivity fallback failed", e)
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val existing = nm.getNotificationChannel(CHANNEL_ID)
        if (existing != null) return
        val channel =
            NotificationChannel(
                CHANNEL_ID,
                "全屏提醒",
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = "随造 来电式全屏提醒"
                enableVibration(true)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            }
        nm.createNotificationChannel(channel)
    }

    fun buildCapabilities(): JSONObject {
        val canExact = canScheduleExact()
        val notifEnabled = notificationsEnabled()
        val canFsi = canUseFullScreenIntent()
        val needsSettings = JSONArray()
        if (!notifEnabled) needsSettings.put("notifications")
        if (!canExact) needsSettings.put("exact_alarm")
        if (!canFsi) needsSettings.put("full_screen_intent")
        val backgroundReliable = canExact && notifEnabled && canFsi
        return JSONObject()
            .put("present", true)
            .put("scheduleNative", true)
            .put("canScheduleExact", canExact)
            .put("notificationsEnabled", notifEnabled)
            .put("canUseFullScreenIntent", canFsi)
            .put("backgroundReliable", backgroundReliable)
            .put("needsSettings", needsSettings)
    }

    fun buildPermissionResult(): JSONObject {
        val cap = buildCapabilities()
        val notifications =
            when {
                !notificationsEnabled() -> "denied"
                else -> "granted"
            }
        val needs = cap.optJSONArray("needsSettings")
        val out =
            JSONObject()
                .put("notifications", notifications)
                .put("canScheduleExact", cap.optBoolean("canScheduleExact"))
                .put("canUseFullScreenIntent", cap.optBoolean("canUseFullScreenIntent"))
        if (needs != null && needs.length() > 0) {
            out.put("needsSettings", needs)
        }
        return out
    }

    private fun canScheduleExact(): Boolean {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            am.canScheduleExactAlarms()
        } else {
            true
        }
    }

    private fun canUseFullScreenIntent(): Boolean {
        if (Build.VERSION.SDK_INT < 34) return true
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return nm.canUseFullScreenIntent()
    }

    private fun notificationsEnabled(): Boolean =
        NotificationManagerCompat.from(context).areNotificationsEnabled()

    private fun hostString(name: String): String {
        val id = context.resources.getIdentifier(name, "string", context.packageName)
        if (id == 0) throw AlertException(500, "缺少文案 $name")
        return context.getString(id)
    }

    private fun notifId(id: String): Int = id.hashCode() and 0x7fffffff

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    class AlertException(val status: Int, message: String) : Exception(message)

    companion object {
        private const val TAG = "PocketAlert"
        private const val PREFS = "pocket_alerts_v1"
        const val CHANNEL_ID = "pocket_call_alerts"
        const val ACTION_FIRE = "app.sepzok.runtime.alert.FIRE"
        const val EXTRA_ALERT_ID = "alertId"
        const val EXTRA_ALERT_JSON = "alertJson"
    }
}
