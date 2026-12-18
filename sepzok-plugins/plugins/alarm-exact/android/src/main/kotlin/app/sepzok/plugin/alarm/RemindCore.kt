package app.sepzok.plugin.alarm

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import app.sepzok.plugin.HostContract
import org.json.JSONArray
import org.json.JSONObject

/**
 * System-shade tray notification + exact-alarm scheduling for sepzok.remind.
 * WebView `new Notification()` does not post to the Android shade;
 * JS setTimeout does not survive process death.
 * The page calls pluginCall.
 */
class RemindCore(
    private val context: Context,
) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val lock = Any()

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "present" -> ok(present(body))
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
                "list" -> ok(JSONObject().put("reminders", list(body.optString("appId"))))
                "available" -> ok(buildCapabilities())
                else -> err(400, "未知系统提醒方法：$method")
            }
        } catch (e: RemindException) {
            err(e.status, e.message ?: "系统提醒失败")
        } catch (e: Throwable) {
            Log.e(TAG, "remindRpc failed", e)
            err(500, "系统提醒异常，请稍后再试")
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
                    Log.w(TAG, "skip corrupt remind $id", e)
                }
            }
        }
    }

    fun onAlarmFired(id: String) {
        val record = synchronized(lock) {
            val raw = prefs.getString(id, null) ?: return
            prefs.edit().remove(id).apply()
            JSONObject(raw)
        }
        cancelAlarmPending(id)
        try {
            present(record)
        } catch (e: Throwable) {
            Log.e(TAG, "present after alarm failed id=$id", e)
        }
    }

    private fun schedule(body: JSONObject): JSONObject {
        val id = body.optString("id").trim()
        val appId = body.optString("appId").trim()
        val title = body.optString("title").trim()
        val fireAt = body.optLong("fireAt", -1L)
        if (id.isEmpty() || appId.isEmpty() || title.isEmpty()) {
            throw RemindException(400, "schedule 需要 id / appId / title")
        }
        if (fireAt <= 0L) throw RemindException(400, "schedule 需要 fireAt")
        if (!canScheduleExact()) {
            throw RemindException(
                403,
                "系统未允许精确闹钟。请在系统设置中允许随造安排精确闹钟后重试。",
            )
        }
        if (!notificationsEnabled()) {
            throw RemindException(
                403,
                "系统未允许通知。请在系统设置中允许随造发送通知后重试。",
            )
        }

        val mode = body.optString("mode").trim().ifEmpty { "brief" }
        if (mode != "brief" && mode != "persist") {
            throw RemindException(400, "mode 只能是 brief 或 persist")
        }

        ensureChannel()
        val record =
            JSONObject()
                .put("id", id)
                .put("appId", appId)
                .put("fireAt", fireAt)
                .put("title", title)
                .put("body", body.optString("body", ""))
                .put("tag", body.optString("tag", "pocket-remind-$id"))
                .put("vibrate", body.optBoolean("vibrate", true))
                .put("mode", mode)
                .put("autoCloseMs", body.optLong("autoCloseMs", DEFAULT_AUTO_CLOSE_MS))

        synchronized(lock) {
            val stored = prefs.edit().putString(id, record.toString()).commit()
            if (!stored) {
                throw RemindException(500, "无法保存提醒，请稍后再试")
            }
            armAlarm(record)
        }

        return JSONObject()
            .put("id", id)
            .put("fireAt", fireAt)
            .put("title", title)
            .put("body", record.optString("body"))
            .put("tag", record.optString("tag"))
            .put("mode", mode)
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
            dismissNotification(record.optString("tag").ifEmpty { trimmed })
            return true
        }
    }

    private fun cancelAll(appId: String): Int {
        if (appId.isBlank()) throw RemindException(400, "缺少 appId")
        var n = 0
        synchronized(lock) {
            val toRemove = ArrayList<Pair<String, String>>()
            for ((id, value) in prefs.all) {
                val raw = value as? String ?: continue
                try {
                    val record = JSONObject(raw)
                    if (record.optString("appId") == appId) {
                        toRemove.add(id to record.optString("tag").ifEmpty { id })
                    }
                } catch (_: Exception) {
                    /* skip */
                }
            }
            val ed = prefs.edit()
            for ((id, tag) in toRemove) {
                ed.remove(id)
                cancelAlarmPending(id)
                dismissNotification(tag)
                n++
            }
            ed.apply()
        }
        return n
    }

    private fun clearStore(): Int {
        var n = 0
        synchronized(lock) {
            val toRemove = ArrayList<Pair<String, String>>()
            for ((id, value) in prefs.all) {
                val raw = value as? String ?: continue
                try {
                    val record = JSONObject(raw)
                    toRemove.add(id to record.optString("tag").ifEmpty { id })
                } catch (_: Exception) {
                    toRemove.add(id to id)
                }
            }
            val ed = prefs.edit()
            for ((id, tag) in toRemove) {
                ed.remove(id)
                cancelAlarmPending(id)
                dismissNotification(tag)
                n++
            }
            ed.apply()
        }
        return n
    }

    private fun list(appId: String): JSONArray {
        if (appId.isBlank()) throw RemindException(400, "缺少 appId")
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
                            .put("tag", record.optString("tag"))
                            .put("mode", record.optString("mode", "brief")),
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
        val pi = alarmPendingIntent(id)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, fireAt, pi)
        } else {
            am.setExact(AlarmManager.RTC_WAKEUP, fireAt, pi)
        }
    }

    private fun cancelAlarmPending(id: String) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(alarmPendingIntent(id))
    }

    private fun alarmPendingIntent(id: String): PendingIntent {
        val intent =
            Intent(context, RemindAlarmReceiver::class.java).apply {
                action = ACTION_FIRE
                putExtra(EXTRA_REMIND_ID, id)
            }
        return PendingIntent.getBroadcast(
            context,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun dismissNotification(tag: String) {
        NotificationManagerCompat.from(context).cancel(notifId(tag))
    }

    private fun present(body: JSONObject): JSONObject {
        val title = body.optString("title").trim()
        if (title.isEmpty()) {
            throw RemindException(400, "present 需要 title")
        }
        if (!notificationsEnabled()) {
            throw RemindException(
                403,
                "系统未允许通知。请在系统设置中允许随造发送通知后重试。",
            )
        }

        ensureChannel()
        val id = body.optString("id").trim().ifEmpty { "remind-${System.currentTimeMillis()}" }
        val appId = body.optString("appId").trim()
        val text = body.optString("body").trim()
        val tag = body.optString("tag").trim().ifEmpty { "pocket-remind-$id" }
        val mode = body.optString("mode").trim().ifEmpty { "brief" }
        if (mode != "brief" && mode != "persist") {
            throw RemindException(400, "mode 只能是 brief 或 persist")
        }
        val persist = mode == "persist"
        val autoCloseMs =
            if (persist) {
                0L
            } else {
                body.optLong("autoCloseMs", DEFAULT_AUTO_CLOSE_MS).coerceIn(1_000L, 30_000L)
            }

        val launch =
            Intent(context, launchActivityClass()).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                if (appId.isNotEmpty()) {
                    putExtra(HostContract.OPEN_EXTRA, appId)
                }
            }
        val contentPi =
            PendingIntent.getActivity(
                context,
                id.hashCode(),
                launch,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

        val builder =
            NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setContentTitle(title)
                .setContentText(text.ifBlank { hostString("remind_default_body") })
                .setStyle(
                    NotificationCompat.BigTextStyle().bigText(
                        text.ifBlank { hostString("remind_default_body") },
                    ),
                )
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(contentPi)
        if (!persist) {
            builder.setTimeoutAfter(autoCloseMs)
        }

        if (body.optBoolean("vibrate", true)) {
            builder.setVibrate(longArrayOf(0, 80, 40, 80))
        } else {
            builder.setSilent(true)
        }

        try {
            NotificationManagerCompat.from(context).notify(notifId(tag), builder.build())
        } catch (e: SecurityException) {
            throw RemindException(403, "系统未允许通知。请在系统设置中允许随造发送通知后重试。")
        }

        return JSONObject()
            .put("id", id)
            .put("tag", tag)
            .put("presented", true)
            .put("mode", mode)
    }

    fun buildCapabilities(): JSONObject {
        val canExact = canScheduleExact()
        val notifEnabled = notificationsEnabled()
        val needsSettings = JSONArray()
        if (!notifEnabled) needsSettings.put("notifications")
        if (!canExact) needsSettings.put("exact_alarm")
        return JSONObject()
            .put("present", true)
            .put("scheduleNative", true)
            .put("canScheduleExact", canExact)
            .put("notificationsEnabled", notifEnabled)
            .put("needsSettings", needsSettings)
    }

    fun buildPermissionResult(): JSONObject {
        val cap = buildCapabilities()
        val notifications = if (notificationsEnabled()) "granted" else "denied"
        val needs = cap.optJSONArray("needsSettings")
        val out =
            JSONObject()
                .put("notifications", notifications)
                .put("canScheduleExact", cap.optBoolean("canScheduleExact"))
        if (needs != null && needs.length() > 0) {
            out.put("needsSettings", needs)
        }
        return out
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val existing = nm.getNotificationChannel(CHANNEL_ID)
        if (existing != null) return
        val channel =
            NotificationChannel(
                CHANNEL_ID,
                hostString("remind_channel_name"),
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = hostString("remind_channel_desc")
                enableVibration(true)
                lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
            }
        nm.createNotificationChannel(channel)
    }

    private fun canScheduleExact(): Boolean {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            am.canScheduleExactAlarms()
        } else {
            true
        }
    }

    private fun notificationsEnabled(): Boolean =
        NotificationManagerCompat.from(context).areNotificationsEnabled()

    private fun hostString(name: String): String {
        val id = context.resources.getIdentifier(name, "string", context.packageName)
        if (id == 0) throw RemindException(500, "缺少文案 $name")
        return context.getString(id)
    }

    private fun launchActivityClass(): Class<*> {
        val info =
            context.packageManager.getApplicationInfo(
                context.packageName,
                PackageManager.GET_META_DATA,
            )
        val name = info.metaData?.getString(HostContract.LAUNCH_ACTIVITY_META)?.trim().orEmpty()
        if (name.isEmpty()) throw RemindException(500, "缺少启动页")
        return Class.forName(name)
    }

    private fun notifId(tag: String): Int = tag.hashCode() and 0x7fffffff

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    class RemindException(val status: Int, message: String) : Exception(message)

    companion object {
        private const val TAG = "PocketRemind"
        private const val PREFS = "pocket_reminds_v1"
        const val CHANNEL_ID = "pocket_remind"
        const val DEFAULT_AUTO_CLOSE_MS = 6000L
        const val ACTION_FIRE = "app.sepzok.runtime.remind.FIRE"
        const val EXTRA_REMIND_ID = "remindId"
    }
}
