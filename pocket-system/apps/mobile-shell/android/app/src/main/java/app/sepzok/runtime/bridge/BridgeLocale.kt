package app.sepzok.runtime.bridge

import androidx.appcompat.app.AppCompatDelegate
import androidx.core.os.LocaleListCompat
import app.sepzok.runtime.MainActivity
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/** Body for [PocketBridge.localeRpc]. Entry stays on [PocketBridge]. */
internal object BridgeLocale {
    fun handle(activity: MainActivity, method: String, bodyJson: String?): String {
        if (method != "set") {
            return JSONObject()
                .put("ok", false)
                .put("status", 404)
                .put("body", JSONObject().put("error", "未知 method: $method"))
                .toString()
        }
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject()
                else JSONObject(bodyJson)
            } catch (_: Exception) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 400)
                    .put("body", JSONObject().put("error", "bodyJson 无效"))
                    .toString()
            }
        val locale = body.optString("locale", "").trim()
        val tag =
            when (locale) {
                "zh-CN" -> "zh-CN"
                "en" -> "en"
                else ->
                    return JSONObject()
                        .put("ok", false)
                        .put("status", 400)
                        .put(
                            "body",
                            JSONObject().put("error", "locale 须为 zh-CN 或 en"),
                        )
                        .toString()
            }
        val latch = CountDownLatch(1)
        var applyError: String? = null
        activity.runOnUiThread {
            try {
                AppCompatDelegate.setApplicationLocales(
                    LocaleListCompat.forLanguageTags(tag),
                )
            } catch (e: Throwable) {
                applyError = e.message ?: "setApplicationLocales failed"
            } finally {
                latch.countDown()
            }
        }
        latch.await(2, TimeUnit.SECONDS)
        if (applyError != null) {
            return JSONObject()
                .put("ok", false)
                .put("status", 500)
                .put("body", JSONObject().put("error", applyError))
                .toString()
        }
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put("body", JSONObject().put("locale", tag))
            .toString()
    }
}
