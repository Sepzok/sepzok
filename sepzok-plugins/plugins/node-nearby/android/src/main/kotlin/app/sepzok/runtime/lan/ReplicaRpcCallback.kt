package app.sepzok.runtime.lan

import org.json.JSONObject

/**
 * Async replica RPC completion: the WebView side registers `window.__sepzokReplicaRpcDone`
 * and matches results by call id, so the JS thread never blocks on a native call.
 */
object ReplicaRpcCallback {
    /** Script evaluated on the UI thread to deliver [raw] (the JSON envelope) for [callId]. */
    fun dispatchScript(callId: String, raw: String): String =
        "(function(){try{var h=window.__sepzokReplicaRpcDone;" +
            "if(typeof h==='function'){h(${JSONObject.quote(callId)},${JSONObject.quote(raw)});}" +
            "}catch(e){}})();"

    /** Envelope returned when the call id is missing, so the page can still reject. */
    fun errorEnvelope(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
}
