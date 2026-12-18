package app.sepzok.plugin.sensor

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.SensorCaptureBridge
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import org.json.JSONObject

object SensorCapturePlugin {
    private val latch = AtomicReference<CountDownLatch?>(null)
    private val allowed = AtomicBoolean(false)

    fun register(host: HostContext) {
        SensorCaptureBridge.awaitConsent = { detail, post -> await(detail, post) }
        SensorCaptureBridge.onRefuse = { complete(false) }
        PluginRegistry.register(FnPlugin("capture-consent") { method, body -> handle(method, body) })
    }

    internal fun handle(method: String, bodyJson: String?): String {
        if (method != "complete") return error(404, "未知 method: $method")
        val body =
            try {
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Exception) {
                return error(400, "bodyJson 无效")
            }
        val token = if (body.has("token") && !body.isNull("token")) body.optString("token") else null
        val granted = body.optBoolean("allowed", false)
        if (SensorCaptureBridge.accept?.invoke(token, granted) != true) {
            return error(403, "仅宿主页面可确认采集")
        }
        complete(granted)
        return JSONObject()
            .put("ok", true)
            .put("status", 200)
            .put("body", JSONObject().put("allowed", allowed.get()))
            .toString()
    }

    internal fun complete(value: Boolean) {
        allowed.set(value)
        latch.get()?.countDown()
    }

    internal fun await(detailJson: String, post: (String) -> Boolean): Boolean {
        val wait = CountDownLatch(1)
        allowed.set(false)
        latch.set(wait)
        if (!post(detailJson)) {
            if (latch.get() === wait) latch.set(null)
            return false
        }
        val signaled = wait.await(60, TimeUnit.SECONDS)
        if (latch.get() === wait) latch.set(null)
        return signaled && allowed.get()
    }

    internal fun resetForTests() {
        latch.set(null)
        allowed.set(false)
        SensorCaptureBridge.awaitConsent = null
        SensorCaptureBridge.accept = null
    }

    private fun error(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
