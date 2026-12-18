package app.sepzok.runtime.bridge

import android.webkit.WebView
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.sepzok.plugin.BillingBridge
import app.sepzok.plugin.PayFrameGate
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.HostBridgePageGate
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Pay calls from the pricing page. The page posts JSON
 * `{pluginId, method, body}` on `SepzokPayFrame` itself.
 * JavascriptInterface cannot see which frame called, so this listener is the
 * only path that may run a registered pay method without the host token.
 * The listener's origin rule is `*` because the pricing host is chosen at
 * runtime. [PayFrameGate] rejects every message that is not the main frame
 * of that host. If the WebView cannot install the listener, the call does not run.
 */
object PayFrameChannel {
    const val JS_NAME = "SepzokPayFrame"

    /**
     * WebMessageListener callbacks arrive on the main thread, but a pay call
     * blocks until the wallet finishes (Alipay waits up to 180 s). Waiting on
     * the main thread froze the price page and triggered ANR input timeouts
     * after 5 s. Run replies on one background thread instead: the main thread
     * stays responsive, and the single thread keeps the page's FIFO pairing
     * (replies in request order).
     */
    private val payExecutor =
        Executors.newSingleThreadExecutor { runnable ->
            Thread(runnable, "SepzokPayFrame").apply { isDaemon = true }
        }

    /** Installed on the pricing overlay WebView. A missing listener feature fails closed. */
    fun install(webView: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(webView, JS_NAME, setOf("*")) {
            _, message, sourceOrigin, isMainFrame, replyProxy ->
            val data = message.data
            val origin = sourceOrigin.toString()
            payExecutor.execute {
                replyProxy.postMessage(
                    reply(data, origin, isMainFrame, BillingBridge.pricing()),
                )
            }
        }
    }

    fun reply(
        data: String?,
        sourceOrigin: String?,
        isMainFrame: Boolean,
        pricingUrl: String?,
    ): String {
        if (!PayFrameGate.allow(sourceOrigin, isMainFrame, pricingUrl)) {
            return HostBridgePageGate.denied("pay_frame")
        }
        val obj =
            try {
                JSONObject(data ?: return HostBridgePageGate.denied("pay_frame"))
            } catch (_: Exception) {
                return BridgeRpc.badRequest("消息不是 JSON")
            }
        val id = obj.optString("pluginId").trim()
        val method = obj.optString("method").trim()
        if (!PluginRegistry.allowPageOrigin(id, method, sourceOrigin)) {
            return HostBridgePageGate.denied("pay_frame")
        }
        val body = if (obj.has("body") && !obj.isNull("body")) obj.opt("body") else null
        val bodyJson =
            when (body) {
                null -> "{}"
                is String -> body
                else -> body.toString()
            }
        return PluginRegistry.call(id, method, bodyJson)
    }
}
