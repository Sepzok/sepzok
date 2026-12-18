package app.sepzok.plugin

import android.app.Activity
import org.json.JSONObject

/**
 * The channel's billing plugin installs one set of pay hooks.
 * A missing hook means this build has no billing plugin.
 */
object BillingBridge {
    var activity: Activity? = null
    var topFrameUrl: (() -> String?)? = null
    var openPricingPage: ((String) -> Boolean)? = null
    var closePricingPage: (() -> Boolean)? = null
    var available: (() -> Boolean)? = null
    var pricingUrl: (() -> String)? = null
    var payAlipay: ((Activity, String) -> JSONObject)? = null

    fun ready(): Boolean = available?.invoke() == true

    fun pricing(): String = pricingUrl?.invoke()?.trim().orEmpty()

    fun alipay(activity: Activity, orderString: String): JSONObject {
        val pay = payAlipay ?: return unavailable()
        return pay(activity, orderString)
    }

    fun resetForTests() {
        activity = null
        topFrameUrl = null
        openPricingPage = null
        closePricingPage = null
        available = null
        pricingUrl = null
        payAlipay = null
    }

    private fun unavailable(): JSONObject =
        JSONObject().put("ok", false).put("error", "当前安装包未开通境内收款。")
}
