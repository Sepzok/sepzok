package app.sepzok.plugin

import org.json.JSONObject

/** JSON the page reads from the account event. */
object OauthResult {
    fun ok(idToken: String): String =
        JSONObject()
            .put("ok", true)
            .put("provider", "google")
            .put("idToken", idToken)
            .toString()

    fun fail(code: String): String =
        JSONObject()
            .put("ok", false)
            .put("code", code)
            .toString()
}
