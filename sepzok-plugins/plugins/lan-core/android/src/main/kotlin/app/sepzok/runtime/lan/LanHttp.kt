package app.sepzok.runtime.lan

import app.sepzok.plugin.OfficialHostPolicy
import app.sepzok.plugin.OnDeviceHostFlags
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

/**
 * LAN peer HTTP must bypass the system HTTP proxy (Clash / VPN apps often set
 * one). Proxied probes to private IPs hang the JavascriptInterface thread and
 * freeze the WebView UI (Options, taps).
 *
 * Open-source builds do not open Sepzok hosts. The node address comes from
 * the paired peer, not from a fixed name in this file.
 */
object LanHttp {
    fun open(url: String): HttpURLConnection {
        if (refusesOfficialPeer(url)) {
            throw IllegalStateException("host_not_allowed")
        }
        return URL(url).openConnection(Proxy.NO_PROXY) as HttpURLConnection
    }

    fun open(url: URL): HttpURLConnection {
        if (refusesOfficialPeer(url.toString())) {
            throw IllegalStateException("host_not_allowed")
        }
        return url.openConnection(Proxy.NO_PROXY) as HttpURLConnection
    }

    fun refusesOfficialPeer(
        url: String,
        profileId: String = OnDeviceHostFlags.profileId,
    ): Boolean {
        val host =
            try {
                URL(url.trim()).host?.lowercase()?.trimEnd('.').orEmpty()
            } catch (_: Exception) {
                return false
            }
        if (host.isEmpty()) return false
        return OfficialHostPolicy.denies(host, profileId)
    }
}
