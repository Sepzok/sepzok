package app.sepzok.runtime.studio

import android.content.Context
import app.sepzok.runtime.store.SecureStoreCore
import org.json.JSONObject

/**
 * Write a Studio refresh back to the same ticket store the WebView reads.
 * Do not log access or refresh values.
 */
object CloudSessionPersist {
    const val SESSION_KEY = "sepzok.cloud.sessionToken"
    const val REFRESH_KEY = "sepzok.cloud.refreshToken"

    fun persist(context: Context, access: String, refresh: String?) {
        val token = access.trim()
        if (token.isEmpty()) return
        val store = SecureStoreCore(context.applicationContext)
        store.rpc(
            "set",
            JSONObject().put("key", SESSION_KEY).put("value", token).toString(),
        )
        val next = refresh?.trim().orEmpty()
        if (next.length >= 32) {
            store.rpc(
                "set",
                JSONObject().put("key", REFRESH_KEY).put("value", next).toString(),
            )
        }
    }

    fun chromeApplyScript(access: String, refresh: String?): String {
        val payload =
            JSONObject()
                .put("sessionToken", access.trim())
                .put("refreshToken", refresh?.trim().orEmpty())
        return "(function(){var fn=window.__sepzokApplyNativeSession;" +
            "if(typeof fn==='function')fn($payload);})()"
    }
}
