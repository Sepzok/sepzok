package app.sepzok.runtime.bridge

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
import app.sepzok.runtime.HostWindowFill
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.R
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/** Body for [PocketBridge.systemUiRpc]. Entry stays on [PocketBridge]. */
internal object BridgeSystemUi {
    fun handle(activity: MainActivity, method: String, bodyJson: String?): String {
        return when (method) {
            "openExternal" -> openExternal(activity, bodyJson)
            "backdropPaintTrust" -> {
                // Body is the BackdropPaintTrust reply verbatim (hand-built JSON, no org.json).
                val mode = BackdropPaintTrust.modeFor(Build.BRAND, Build.MANUFACTURER)
                "{\"ok\":true,\"status\":200,\"body\":" +
                    BackdropPaintTrust.replyJson(mode, Build.BRAND, Build.MODEL) +
                    "}"
            }
            "clear" -> {
                val latch = CountDownLatch(1)
                activity.runOnUiThread {
                    // Keep icon contrast as-is; JS restores via set + skin meta.
                    HostWindowFill.apply(
                        activity,
                        activity.webView,
                        ContextCompat.getColor(
                            activity,
                            R.color.host_cold_start_bg,
                        ),
                    )
                    latch.countDown()
                }
                latch.await(2, TimeUnit.SECONDS)
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put("body", JSONObject().put("cleared", true))
                    .toString()
            }
            "set" -> {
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
                val themeColor = body.optString("themeColor", "").trim()
                val colorScheme = body.optString("colorScheme", "").trim()
                if (themeColor.isEmpty() || !themeColor.startsWith("#")) {
                    return JSONObject()
                        .put("ok", false)
                        .put("status", 400)
                        .put("body", JSONObject().put("error", "themeColor 须为 #hex"))
                        .toString()
                }
                if (colorScheme != "light" && colorScheme != "dark") {
                    return JSONObject()
                        .put("ok", false)
                        .put("status", 400)
                        .put(
                            "body",
                            JSONObject().put("error", "colorScheme 须为 light 或 dark"),
                        )
                        .toString()
                }
                val fill = HostWindowFill.parseThemeColor(themeColor)
                val latch = CountDownLatch(1)
                activity.runOnUiThread {
                    // Both theme variants keep the bar transparent. The SPA paints underneath.
                    if (fill != null) {
                        HostWindowFill.apply(activity, activity.webView, fill)
                    }
                    WindowInsetsControllerCompat(activity.window, activity.window.decorView)
                        .isAppearanceLightStatusBars = colorScheme == "light"
                    latch.countDown()
                }
                latch.await(2, TimeUnit.SECONDS)
                JSONObject()
                    .put("ok", true)
                    .put("status", 200)
                    .put(
                        "body",
                        JSONObject()
                            .put("themeColor", themeColor)
                            .put("colorScheme", colorScheme),
                    )
                    .toString()
            }
            else ->
                JSONObject()
                    .put("ok", false)
                    .put("status", 404)
                    .put("body", JSONObject().put("error", "未知 method: $method"))
                    .toString()
        }
    }

    /** Body `{ "url": "https://…" }`: hand the link to the system browser. */
    private fun openExternal(activity: MainActivity, bodyJson: String?): String {
        val url =
            try {
                JSONObject(bodyJson ?: "{}").optString("url").trim()
            } catch (_: Exception) {
                ""
            }
        val rejected = externalUrlError(url)
        if (rejected != null) return failure(400, rejected)
        val intent =
            Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                addCategory(Intent.CATEGORY_BROWSABLE)
            }
        // Package visibility hides browsers from resolveActivity on Android 11+; start and catch instead.
        var error: String? = null
        val ran =
            activity.runOnMainSync {
                try {
                    activity.startActivity(intent)
                } catch (_: ActivityNotFoundException) {
                    error = "没有可打开链接的浏览器。"
                } catch (_: Exception) {
                    error = "打开链接失败。"
                }
            }
        val failed = error ?: if (ran) null else "打开链接失败。"
        if (failed != null) return failure(500, failed)
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put("body", JSONObject().put("opened", true))
            .toString()
    }

    fun externalUrlError(url: String): String? =
        if (url.startsWith("https://") && url.length > "https://".length) null else "只支持 https 链接。"

    private fun failure(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
