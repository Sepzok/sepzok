package app.sepzok.runtime

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import app.sepzok.runtime.bridge.PayFrameChannel
import app.sepzok.runtime.edition.EditionCaps
import app.sepzok.runtime.network.NetworkAudit
import org.json.JSONObject

/** Back key on the pricing layer: history first, otherwise close. */
object PricingOverlayBack {
    enum class Action {
        GO_BACK,
        CLOSE,
    }

    fun decide(overlayOpen: Boolean, canGoBack: Boolean): Action? {
        if (!overlayOpen) return null
        return if (canGoBack) Action.GO_BACK else Action.CLOSE
    }
}

fun isBillingReturnUri(uri: Uri?, applicationId: String): Boolean =
    uri != null && isBillingReturn(uri.scheme, uri.host, uri.path, applicationId)

fun isBillingReturn(scheme: String?, host: String?, path: String?, applicationId: String): Boolean {
    if (applicationId.isBlank() || scheme != applicationId) return false
    if (host != "billing" || path == null) return false
    return path == "/return" || path.startsWith("/return/")
}

/**
 * Full-screen pricing WebView above the host SPA. Keeps the main WebView on the
 * studio document; pay frame messages go through this layer only.
 */
object PricingOverlay {
    private const val BILLING_RETURN_SCRIPT =
        "try{window.dispatchEvent(new Event('sepzok:billing-return'));}catch(e){}"

    @Volatile
    private var activityRef: MainActivity? = null

    @Volatile
    private var root: FrameLayout? = null

    @Volatile
    private var overlayWebView: WebView? = null

    @Volatile
    private var overlayUrl: String = ""

    fun attach(activity: MainActivity, contentRoot: FrameLayout) {
        activityRef = activity
        root = contentRoot
    }

    fun detach(activity: MainActivity) {
        if (activityRef !== activity) return
        teardown(activity, dispatchReturn = false)
        activityRef = null
        root = null
    }

    fun isShowing(): Boolean = overlayWebView != null

    /** Set on open and every page start, so callers off the main thread never touch WebView.url. */
    fun currentUrl(): String? = overlayUrl.takeIf { it.isNotEmpty() }

    fun open(activity: MainActivity, url: String): Boolean {
        val href = url.trim()
        if (href.isEmpty()) return false
        val parent = root ?: return false
        val existing = overlayWebView
        if (existing != null) {
            existing.loadUrl(href)
            overlayUrl = href
            existing.visibility = View.VISIBLE
            return true
        }
        val overlay = buildWebView(activity)
        parent.addView(
            overlay,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
        PayFrameChannel.install(overlay)
        overlayWebView = overlay
        overlayUrl = href
        overlay.loadUrl(href)
        return true
    }

    fun close(activity: MainActivity, dispatchReturn: Boolean = true): Boolean {
        if (overlayWebView == null) return false
        teardown(activity, dispatchReturn)
        return true
    }

    /** `<applicationId>://billing/return` from external checkout: close the layer, tell the host. */
    fun handleReturnIntent(activity: MainActivity, intent: Intent?): Boolean {
        if (intent?.action != Intent.ACTION_VIEW) return false
        if (!isBillingReturnUri(intent.data, activity.packageName)) return false
        activity.runOnUiThread {
            if (!close(activity)) activity.dispatchPageScript(BILLING_RETURN_SCRIPT)
        }
        return true
    }

    fun handleBack(activity: MainActivity): Boolean {
        val view = overlayWebView ?: return false
        when (PricingOverlayBack.decide(true, view.canGoBack())) {
            PricingOverlayBack.Action.GO_BACK -> view.goBack()
            PricingOverlayBack.Action.CLOSE -> close(activity)
            null -> return false
        }
        return true
    }

    private fun teardown(activity: MainActivity, dispatchReturn: Boolean) {
        val view = overlayWebView ?: return
        overlayWebView = null
        overlayUrl = ""
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
        if (dispatchReturn) activity.dispatchPageScript(BILLING_RETURN_SCRIPT)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun buildWebView(activity: MainActivity): WebView {
        val overlay =
            WebView(activity).apply {
                overScrollMode = View.OVER_SCROLL_NEVER
                isVerticalScrollBarEnabled = true
                isHorizontalScrollBarEnabled = false
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
            }
        overlay.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode =
                when (HostPageMixedContent.mode(EditionCaps.cleartextHttp())) {
                    HostPageMixedContentMode.ALLOW -> WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                    HostPageMixedContentMode.BLOCK -> WebSettings.MIXED_CONTENT_NEVER_ALLOW
                }
            allowFileAccess = false
            allowContentAccess = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }
        activity.bindPreviewOverlayChrome(overlay)
        overlay.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            if (v is WebView) activity.injectCachedInsets(v)
        }
        overlay.webViewClient =
            object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? =
                    HostCrashGuard.guardIntercept(
                        context = activity.applicationContext,
                        surface = "pricing_overlay",
                        url = request.url?.toString(),
                        fallback = { null },
                    ) {
                        val href = request.url.toString()
                        if (NetworkAudit.shouldBlock(href)) {
                            NetworkAudit.record(request.method ?: "GET", href, true)
                            return@guardIntercept NetworkAudit.blockedResponse()
                        }
                        null
                    }

                override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                    if (!url.isNullOrBlank()) overlayUrl = url.trim()
                    activity.injectCachedInsets(view)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    if (!url.isNullOrBlank()) overlayUrl = url.trim()
                    activity.injectCachedInsets(view)
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?,
                ): Boolean {
                    val didCrash =
                        if (Build.VERSION.SDK_INT >= 26) detail?.didCrash() == true else true
                    NativeCrashLog.write(
                        activity.applicationContext,
                        kind = "webview_renderer",
                        message =
                            if (didCrash) {
                                "Pricing WebView renderer crashed"
                            } else {
                                "Pricing WebView renderer killed"
                            },
                        extra =
                            JSONObject()
                                .put("didCrash", didCrash)
                                .put("surface", "pricing_overlay"),
                    )
                    if (overlayWebView === view) {
                        teardown(activity, dispatchReturn = false)
                    } else {
                        try {
                            view?.destroy()
                        } catch (_: Throwable) {
                        }
                    }
                    return true
                }
            }
        return overlay
    }
}