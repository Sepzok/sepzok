package app.sepzok.plugin

import android.net.Uri
import java.io.InputStream
import org.json.JSONObject

/**
 * Hooks the host page calls for LAN rooms, nearby transfer, cast, and replica.
 * A missing hook means that plugin is not in this build.
 */
object PeerNativeHooks {
    var lanRpc: ((String, String?) -> String)? = null
    var transferRpc: ((String, String?) -> String)? = null
    var displayRpc: ((String, String?) -> String)? = null
    var replicaRpc: ((String, String?) -> String)? = null
    var replicaStart: ((String?, String?, String) -> Unit)? = null
    var pickFiles: ((String, (List<Uri>) -> Unit) -> Unit)? = null
    val shutdowns = mutableListOf<() -> Unit>()

    fun absent(message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", 503)
            .put("body", JSONObject().put("error", message))
            .toString()

    fun shutdownAll() {
        val pending = shutdowns.toList()
        shutdowns.clear()
        lanRpc = null
        transferRpc = null
        displayRpc = null
        replicaRpc = null
        replicaStart = null
        pickFiles = null
        HostCameraBridge.ready = null
        HostCameraBridge.available = null
        HostCameraBridge.rpc = null
        for (stop in pending) stop()
    }
}

object PageAssetRoutes {
    data class Asset(val mime: String, val stream: InputStream)

    private val routes = linkedMapOf<String, (String) -> Asset?>()

    fun put(prefix: String, handler: (String) -> Asset?) {
        routes[prefix] = handler
    }

    fun entries(): List<Pair<String, (String) -> Asset?>> = routes.map { it.key to it.value }

    fun clear() {
        routes.clear()
    }
}

object PageRpcResult {
    fun script(callId: String, raw: String): String =
        "(function(){try{var h=window.__sepzokReplicaRpcDone;" +
            "if(typeof h==='function'){h(${JSONObject.quote(callId)},${JSONObject.quote(raw)});}" +
            "}catch(e){}})();"
}

object HostMediaLimits {
    const val CAMERA_MAX_SHORT_SIDE = 720
}

object HostCameraBridge {
    var ready: (() -> Boolean)? = null
    var available: (() -> Boolean)? = null
    var rpc: ((String, String?) -> String?)? = null
}
