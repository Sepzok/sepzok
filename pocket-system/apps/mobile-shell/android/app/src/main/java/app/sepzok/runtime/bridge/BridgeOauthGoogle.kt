package app.sepzok.runtime.bridge

import app.sepzok.runtime.MainActivity

/** Delivers the Google account result into the host page. */
internal object BridgeOauthGoogle {
    fun deliver(activity: MainActivity, json: String) {
        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
            activity.dispatchPageEvent("sepzok-oauth", json)
        }
    }
}
