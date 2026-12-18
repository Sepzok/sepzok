package app.sepzok.runtime.bridge

import app.sepzok.runtime.PocketBridgeGuard
import org.json.JSONObject

/**
 * Shared envelopes for PocketBridge RPC families. @JavascriptInterface methods
 * stay on [PocketBridge]; handlers call into this helper so family files can
 * share token / method / catch shapes without extracting bridge members on the
 * JS side.
 */
internal object BridgeRpc {
    fun deny(message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", 403)
            .put("body", JSONObject().put("error", message))
            .toString()

    fun badRequest(message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", 400)
            .put("body", JSONObject().put("error", message))
            .toString()

    fun methodOrEmpty(method: String?): String = method?.trim().orEmpty()

    /**
     * Shared host-token + method gate for RPC-family entrypoints that stay on
     * [PocketBridge] as `@JavascriptInterface` members.
     * @return null when ok; otherwise a ready JSON deny/badRequest envelope.
     */
    fun denyUnlessHostMethod(
        validToken: Boolean,
        method: String?,
        denyMessage: String,
    ): String? {
        if (!validToken) return deny(denyMessage)
        if (methodOrEmpty(method).isEmpty()) return badRequest("缺少 method")
        return null
    }

    fun guarded(
        bridge: String,
        method: String,
        userMessage: String,
        code: String,
        block: () -> String,
    ): String =
        try {
            block()
        } catch (e: Throwable) {
            PocketBridgeGuard.rpcEnvelope(bridge, method, e, userMessage, code)
        }
}
