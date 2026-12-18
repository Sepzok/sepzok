package app.sepzok.runtime.bridge

import app.sepzok.runtime.gateway.GatewayCore
import org.json.JSONObject

/**
 * Body for [PocketBridge.gatewayRpc]. Health skips the host-token gate; other
 * methods require a valid token. The `@JavascriptInterface` entry stays on
 * [PocketBridge].
 */
internal object BridgeGateway {
    fun handle(
        gateway: GatewayCore,
        validHostToken: Boolean,
        secret: String?,
        principal: String?,
        method: String?,
        bodyJson: String?,
    ): String {
        val m = BridgeRpc.methodOrEmpty(method)
        if (m.isEmpty()) return BridgeRpc.badRequest("缺少 method")
        if (m != "health" && !validHostToken) {
            return BridgeRpc.deny("仅宿主页面可调用网关桥（缺少 host bridge token）")
        }
        return BridgeRpc.guarded(
            "gatewayRpc",
            m,
            "网关服务异常，请稍后再试",
            "gateway_bridge_error",
        ) {
            gateway.rpc(secret, principal, m, bodyJson)
        }
    }
}
