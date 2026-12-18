package app.sepzok.plugin

import java.net.URI

/**
 * Pricing-page pay calls arrive without the host token. The calling frame
 * must be the main frame, and its origin must equal the pricing site origin.
 * JavascriptInterface cannot see the frame, so the host uses a WebMessageListener.
 * The host token stays the gate for every other plugin call.
 */
object PayPageOrigin {
    fun matches(topFrameUrl: String?, pricingUrl: String?): Boolean {
        val page = originOf(topFrameUrl) ?: return false
        val pricing = originOf(pricingUrl) ?: return false
        return page == pricing
    }

    fun originOf(url: String?): String? {
        val raw = url?.trim().orEmpty()
        if (raw.isEmpty()) return null
        return try {
            val parsed = URI(raw)
            val scheme = parsed.scheme?.lowercase() ?: return null
            if (scheme != "http" && scheme != "https") return null
            val host = parsed.host?.lowercase() ?: return null
            val defaultPort = if (scheme == "https") 443 else 80
            val portSuffix =
                if (parsed.port == -1 || parsed.port == defaultPort) "" else ":${parsed.port}"
            "$scheme://$host$portSuffix"
        } catch (_: Exception) {
            null
        }
    }
}

/** Main-frame pricing origin. A nested frame never passes, even on the same origin. */
object PayFrameGate {
    fun allow(frameUrl: String?, isMainFrame: Boolean, pricingUrl: String?): Boolean {
        if (!isMainFrame) return false
        return PayPageOrigin.matches(frameUrl, pricingUrl)
    }
}

fun interface PageOriginRule {
    fun allow(method: String, topFrameUrl: String?): Boolean
}

/** Plugins register the methods a pricing page may call without a host token. */
object PageOriginGate {
    private val rules = linkedMapOf<String, PageOriginRule>()

    fun register(pluginId: String, rule: PageOriginRule) {
        rules[pluginId] = rule
    }

    fun allow(pluginId: String, method: String, topFrameUrl: String?): Boolean {
        val rule = rules[pluginId] ?: return false
        return rule.allow(method, topFrameUrl)
    }

    fun reset() {
        rules.clear()
    }
}
