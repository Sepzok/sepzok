package app.sepzok.runtime.studio

import android.content.Context
import android.webkit.JavascriptInterface
import app.sepzok.runtime.HostCrashGuard
import app.sepzok.runtime.MainActivity
import org.json.JSONObject

/** JavascriptInterface bridges installed by StudioLivePreview.mount. */

internal class StudioPreviewRainBridge(private val context: Context) {
    @JavascriptInterface
    fun exhausted() {
        HostCrashGuard.guardBridge(context, "SepzokPreviewRain", "exhausted") {
            StudioLivePreview.notifyRainExhausted()
        }
    }
}

internal class StudioPreviewTrialBridge(private val context: Context) {
    @JavascriptInterface
    fun dismissed() {
        HostCrashGuard.guardBridge(context, "SepzokPreviewTrial", "dismissed") {
            StudioLivePreview.notifyTrialHintDismissed()
        }
    }
}

internal class StudioPreviewFocusBridge(private val context: Context, private val activity: MainActivity?) {
    @JavascriptInterface
    fun onFocusInput(hostToken: String, json: String) {
        HostCrashGuard.guardBridge(context, "SepzokPreviewFocus", "onFocusInput") {
            val host = activity ?: return@guardBridge
            if (!host.validHostBridgeToken(hostToken)) return@guardBridge
            try {
                JSONObject(json)
            } catch (_: Exception) {
                return@guardBridge
            }
            val quoted = JSONObject.quote(json)
            StudioLivePreview.evalOnChrome(
                "window.dispatchEvent(new CustomEvent('sepzok-preview-focus-input',{detail:JSON.parse($quoted)}))",
            )
        }
    }
}

internal class StudioPreviewProbeBridge(
    private val context: Context,
    private val activity: MainActivity?,
) {
    @JavascriptInterface
    fun post(hostToken: String, json: String) {
        HostCrashGuard.guardBridge(context, "SepzokPreviewProbe", "post") {
            val host = activity ?: return@guardBridge
            if (!host.validHostBridgeToken(hostToken)) return@guardBridge
            StudioLivePreview.notifyProbe(json)
        }
    }
}
