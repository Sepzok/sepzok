package app.sepzok.plugin

import android.app.Activity

/**
 * The channel's account plugin installs one session implementation.
 * A missing hook means this build has no account plugin.
 */
object AccountBridge {
    var activity: Activity? = null
    var deliverOauth: ((String) -> Unit)? = null
    var fusionAvailable: (() -> Boolean)? = null
    var fusionStart: ((Activity, String, String, String, String, String) -> String)? = null
    var deliverFusion: ((String) -> Unit)? = null
    var googleRequest: ((Activity, String, (String) -> Unit) -> Unit)? = null

    /** Last fusion result to replay if the page was paused under the carrier UI. */
    @Volatile
    var heldFusionResult: String? = null

    fun fusionReady(): Boolean = fusionAvailable?.invoke() == true

    fun startFusion(
        activity: Activity,
        schemeCode: String,
        authToken: String,
        apiBase: String,
        deviceId: String,
        inviteCode: String,
    ): String {
        val start = fusionStart ?: return OauthResult.fail("unavailable")
        return start(activity, schemeCode, authToken, apiBase, deviceId, inviteCode)
    }

    fun holdFusionResult(json: String?) {
        heldFusionResult = json
    }

    fun takeFusionResult(): String? {
        val json = heldFusionResult
        heldFusionResult = null
        return json
    }

    fun requestGoogle(activity: Activity, serverClientId: String, onResult: (String) -> Unit) {
        val request = googleRequest
        if (request == null) {
            onResult(OauthResult.fail("unavailable"))
            return
        }
        request(activity, serverClientId, onResult)
    }

    fun resetForTests() {
        activity = null
        deliverOauth = null
        fusionAvailable = null
        fusionStart = null
        deliverFusion = null
        heldFusionResult = null
        googleRequest = null
    }
}
