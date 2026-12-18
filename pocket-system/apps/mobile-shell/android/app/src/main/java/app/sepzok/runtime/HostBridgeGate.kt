package app.sepzok.runtime

import app.sepzok.plugin.PayFrameGate
import app.sepzok.plugin.PayPageOrigin
import org.json.JSONObject

/**
 * Host-page checks for the Android bridge. Page routes that cannot carry the
 * host token (the pricing site) are allowed only when the calling frame is
 * the pricing overlay frame and its origin matches that site. Secrets are injected only
 * on the host asset origin.
 */
object HostBridgePageGate {
    const val HOST_ASSET_ORIGIN = "https://appassets.androidplatform.net"

    fun originOf(url: String?): String? = PayPageOrigin.originOf(url)

    /** Pricing-page pay methods: the calling frame must be the main frame of the pricing origin. */
    fun allowPayment(frameUrl: String?, pricingUrl: String?, isMainFrame: Boolean): Boolean =
        PayFrameGate.allow(frameUrl, isMainFrame, pricingUrl)

    /** Token and gateway secret are injected only into the host asset document. */
    fun allowSecretInject(topFrameUrl: String?): Boolean =
        originOf(topFrameUrl) == HOST_ASSET_ORIGIN

    fun denied(code: String): String =
        JSONObject().put("ok", false).put("code", code).toString()
}

object HostBridgeToken {
    fun accepted(expected: String, presented: String?): Boolean =
        !presented.isNullOrBlank() && presented == expected
}

/**
 * Side effects of the 16 host-token bridge methods. A wrong token returns
 * without calling the effect.
 */
object HostBridgeSession {
    fun pinShortcut(tokenOk: Boolean, run: () -> Unit) {
        if (tokenOk) run()
    }

    fun isShortcutPinned(tokenOk: Boolean, read: () -> Boolean): Boolean =
        if (tokenOk) read() else false

    fun notifyHostFirstPaint(tokenOk: Boolean, run: () -> Unit) {
        if (tokenOk) run()
    }

    fun setHostLastFrameEligible(tokenOk: Boolean, run: () -> Unit) {
        if (tokenOk) run()
    }

    fun setHeapSampleVerbose(tokenOk: Boolean, run: () -> Unit) {
        if (tokenOk) run()
    }

    fun exitApp(tokenOk: Boolean, run: () -> Unit) {
        if (tokenOk) run()
    }

    fun consumeSharePayload(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else ""

    fun shareOutbound(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")

    fun peekLastCrash(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else ""

    fun peekCrashRing(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else ""

    fun consumeLastCrash(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else ""

    fun consumeCrashRing(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else ""

    fun noteJsCrash(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")

    fun setProductRemixDocument(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")

    fun setCreateReplayLab(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")

    fun memoryInfo(tokenOk: Boolean, read: () -> String): String =
        if (tokenOk) read() else HostBridgePageGate.denied("bridge_token")

    fun domesticOpenPricing(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")

    fun fusionAuthAvailable(tokenOk: Boolean, read: () -> Boolean): Boolean =
        if (tokenOk) read() else false

    fun fusionAuth(tokenOk: Boolean, run: () -> String): String =
        if (tokenOk) run() else HostBridgePageGate.denied("bridge_token")
}
