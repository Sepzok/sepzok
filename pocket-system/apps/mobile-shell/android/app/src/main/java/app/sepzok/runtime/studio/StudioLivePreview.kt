package app.sepzok.runtime.studio

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.ViewTreeObserver
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import app.sepzok.runtime.HostCrashGuard
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.NativeCrashLog
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.lang.ref.WeakReference
import java.nio.charset.StandardCharsets
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * User-visible preview: a sibling WebView over the Studio chrome isolate.
 * Serves one path at a time from disk. Chrome JS never receives file bodies.
 */
object StudioLivePreview {
    private const val REVEAL_EXPIRE_MS = 8000L
    private const val REVEAL_DONE_PAD_MS = 150L
    internal val main = Handler(Looper.getMainLooper())
    @Volatile private var activityRef: WeakReference<Activity>? = null
    @Volatile private var chromeRef: WeakReference<WebView>? = null
    @Volatile private var overlay: FrameLayout? = null
    @Volatile private var web: WebView? = null
    @Volatile private var appId: String = ""
    @Volatile private var loadedFrame: StudioLivePreviewFrame.FrameKey? = null
    @Volatile private var lastShowBody: JSONObject? = null
    @Volatile private var lastCornerRadiusPx: Int = 0
    @Volatile private var lastRain: JSONObject? = null
    @Volatile private var frameReady: Boolean = false
    @Volatile private var trialHintSuppressed: Boolean = false
    @Volatile private var pendingLoadKey: StudioLivePreviewFrame.FrameKey? = null
    @Volatile private var probeScripts: List<StudioPreviewProbes.Probe> = emptyList()
    private var layoutListener: ViewTreeObserver.OnGlobalLayoutListener? = null

    private val PROBE_ID_PATTERN = Regex("^[A-Za-z0-9._-]+$")

    /**
     * Corp reveal inside the preview document (glass only, chassis untouched):
     * "0" blank, "1" skeleton, "2" scan + top-down wipe, null settled.
     */
    @Volatile private var revealPhase: String? = null
    @Volatile private var revealStartRequested = false
    @Volatile private var revealDurationMs = 1200L
    private val revealExpire = Runnable { endReveal(notify = true) }
    private val revealDone = Runnable { endReveal(notify = true) }

    fun attach(activity: Activity, chrome: WebView) {
        activityRef = WeakReference(activity)
        chromeRef = WeakReference(chrome)
    }

    fun detach(activity: Activity) {
        if (activityRef?.get() === activity) {
            hide()
            activityRef = null
            chromeRef = null
        }
    }

    fun show(context: Context, body: JSONObject): JSONObject {
        val id = body.optString("appId").trim()
        val entry = body.optString("entry", "index.html").ifBlank { "index.html" }
        if (id.isEmpty()) return JSONObject().put("ok", false).put("error", "缺少 appId")
        if (StudioLivePreviewFrame.liveEntrySrc(entry) == null) {
            return JSONObject().put("ok", false).put("error", "入口名无效")
        }
        if (id != appId) trialHintSuppressed = false
        appId = id
        val next = JSONObject(body.toString())
        if (trialHintSuppressed) next.put("trialHint", "")
        lastShowBody = next
        main.post { mount(context, id, entry, visible = true, body = next) }
        return JSONObject().put("ok", true).put("appId", id).put("entry", entry)
    }

    fun reload(context: Context, body: JSONObject): JSONObject {
        val id = body.optString("appId").trim().ifEmpty { appId }
        val entry = body.optString("entry", "index.html").ifBlank { "index.html" }
        if (id.isEmpty()) return JSONObject().put("ok", false).put("error", "缺少 appId")
        if (StudioLivePreviewFrame.liveEntrySrc(entry) == null) {
            return JSONObject().put("ok", false).put("error", "入口名无效")
        }
        if (id != appId) trialHintSuppressed = false
        appId = id
        loadedFrame = null
        val merged = StudioLivePreviewLayout.mergeShowBody(lastShowBody, body)
        if (trialHintSuppressed) merged.put("trialHint", "")
        lastShowBody = merged
        main.post { mount(context, id, entry, visible = overlay != null, body = merged) }
        return JSONObject().put("ok", true)
    }

    fun hide(): JSONObject {
        main.post { teardown() }
        return JSONObject().put("ok", true)
    }

    /**
     * arm: blank glass; skeleton: pulsing placeholder; start: scan once the document is ready;
     * cancel: settle without an event. Phases live in the preview document, so the chassis is
     * never clipped.
     */
    fun reveal(body: JSONObject): JSONObject {
        when (body.optString("action")) {
            "arm" -> {
                revealPhase = "0"
                revealStartRequested = false
                main.post {
                    main.removeCallbacks(revealDone)
                    main.removeCallbacks(revealExpire)
                    main.postDelayed(revealExpire, REVEAL_EXPIRE_MS)
                    applyRevealPhase()
                }
            }
            "skeleton" -> {
                if (revealPhase != null) revealPhase = "1"
                main.post { applyRevealPhase() }
            }
            "start" -> {
                revealDurationMs = body.optLong("durationMs", 1200L).coerceIn(200L, 5000L)
                revealStartRequested = true
                main.post { maybeStartReveal() }
            }
            "cancel" -> main.post { endReveal(notify = false) }
            else -> return JSONObject().put("ok", false).put("error", "未知 previewReveal 动作")
        }
        return JSONObject().put("ok", true)
    }

    private fun applyRevealPhase() {
        val child = web ?: return
        if (!frameReady) return
        val phase = revealPhase
        val script =
            if (phase == null) {
                "document.documentElement.removeAttribute('data-scan')"
            } else {
                "document.documentElement.setAttribute('data-scan','$phase')"
            }
        child.evaluateJavascript(script, null)
    }

    private fun endReveal(notify: Boolean) {
        main.removeCallbacks(revealExpire)
        main.removeCallbacks(revealDone)
        revealPhase = null
        revealStartRequested = false
        applyRevealPhase()
        if (notify) {
            chromeRef?.get()?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('sepzok-preview-reveal',{detail:{type:'done'}}))",
                null,
            )
        }
    }

    private fun maybeStartReveal() {
        if (revealPhase == null || !revealStartRequested) return
        if (web == null || !frameReady || revealPhase == "2") return
        revealPhase = "2"
        applyRevealPhase()
        main.removeCallbacks(revealExpire)
        main.postDelayed(revealDone, revealDurationMs + REVEAL_DONE_PAD_MS)
    }

    /** JPEG of the isolate overlay. Does not copy the chrome WebView. */
    fun capture(): JSONObject {
        val activity = activityRef?.get()
        val frame = overlay
        if (activity == null || frame == null) {
            return JSONObject().put("ok", false).put("error", "预览未显示")
        }
        if (frame.visibility != View.VISIBLE || frame.width < 2 || frame.height < 2) {
            return JSONObject().put("ok", false).put("error", "预览未显示")
        }
        val dataUrl = captureOverlayJpeg(activity, frame)
        if (dataUrl.isNullOrBlank() || !dataUrl.startsWith("data:image/")) {
            return JSONObject().put("ok", false).put("error", "截不到预览")
        }
        return JSONObject().put("ok", true).put("dataUrl", dataUrl)
    }

    fun rain(body: JSONObject): JSONObject {
        val variant = body.optString("variant", "off")
        if (body.has("files") && !body.isNull("files")) {
            return JSONObject().put("ok", false).put("error", "previewRain 不得携带 files")
        }
        lastRain =
            if (variant == "off" || variant.isBlank()) {
                JSONObject().put("variant", "off")
            } else {
                JSONObject()
                    .put("variant", variant)
                    .put("source", body.optString("source", ""))
                    .put("persist", body.optBoolean("persist", false))
                    .put("active", body.optBoolean("active", true))
            }
        main.post { applyRain() }
        return JSONObject().put("ok", true)
    }

    fun notifyRainExhausted() {
        main.post {
            chromeRef?.get()?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('sepzok-preview-rain',{detail:{type:'exhausted'}}))",
                null,
            )
        }
    }

    fun notifyTrialHintDismissed() {
        main.post {
            trialHintSuppressed = true
            lastShowBody?.put("trialHint", "")
            chromeRef?.get()?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('sepzok-preview-trial',{detail:{type:'dismissed'}}))",
                null,
            )
            applyTrial()
        }
    }

    fun evalOnChrome(script: String) {
        main.post {
            chromeRef?.get()?.evaluateJavascript(script, null)
        }
    }

    fun probeSet(context: Context, body: JSONObject): JSONObject {
        val next = parseProbeList(body)
        val prev = probeScripts
        probeScripts = next
        if (prev != next && loadedFrame != null && lastShowBody != null) {
            loadedFrame = null
            val show = lastShowBody!!
            val id = appId
            val entry = show.optString("entry", "index.html").ifBlank { "index.html" }
            main.post {
                mount(context, id, entry, visible = overlay != null, body = show)
            }
        }
        return JSONObject().put("ok", true)
    }

    fun probePost(body: JSONObject): JSONObject {
        val message =
            body.optJSONObject("message")
                ?: throw StudioRpcException(400, "缺少 message")
        val probeId = message.optString("probe").trim()
        val msgType = message.optString("type").trim()
        if (probeId.isEmpty() || msgType.isEmpty()) {
            throw StudioRpcException(400, "probe 与 type 不能为空")
        }
        val payload = JSONObject(message.toString())
        payload.put("source", "sepzok-probe-host")
        val payloadStr = payload.toString()
        if (payloadStr.length > 65536) {
            throw StudioRpcException(400, "消息过大")
        }
        if (!isProbeChannelReady()) {
            throw StudioRpcException(409, "预览未显示")
        }
        val quoted = JSONObject.quote(payloadStr)
        main.post {
            val child = web ?: return@post
            child.evaluateJavascript(
                "window.__sepzokProbePost&&window.__sepzokProbePost(JSON.parse($quoted))",
                null,
            )
        }
        return JSONObject().put("ok", true)
    }

    fun notifyProbe(json: String) {
        val obj =
            try {
                JSONObject(json)
            } catch (_: Exception) {
                return
            }
        if (obj.optString("source") != "sepzok-probe") return
        val probeId = obj.optString("probe").trim()
        val msgType = obj.optString("type").trim()
        if (probeId.isEmpty() || msgType.isEmpty()) return
        main.post {
            chromeRef?.get()?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('sepzok-preview-probe',{detail:JSON.parse(${JSONObject.quote(json)})}))",
                null,
            )
        }
    }

    private fun isProbeChannelReady(): Boolean {
        val frame = overlay ?: return false
        if (frame.visibility != View.VISIBLE) return false
        if (web == null || !frameReady) return false
        return true
    }

    private fun parseProbeList(body: JSONObject): List<StudioPreviewProbes.Probe> {
        if (!body.has("probes") || body.isNull("probes")) return emptyList()
        val arr = body.optJSONArray("probes") ?: return emptyList()
        if (arr.length() == 0) return emptyList()
        if (arr.length() > 8) throw StudioRpcException(400, "探针数量不能超过 8 个")
        val out = ArrayList<StudioPreviewProbes.Probe>(arr.length())
        val seen = HashSet<String>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: throw StudioRpcException(400, "探针项格式无效")
            val id = item.optString("id").trim()
            val script = item.optString("script")
            if (id.isEmpty()) throw StudioRpcException(400, "探针 id 不能为空")
            if (id.length > 64) throw StudioRpcException(400, "探针 id 过长")
            if (!PROBE_ID_PATTERN.matches(id)) {
                throw StudioRpcException(400, "探针 id 格式无效")
            }
            if (script.isBlank()) throw StudioRpcException(400, "探针脚本不能为空")
            if (script.length > 200_000) throw StudioRpcException(400, "探针脚本过长")
            if (!seen.add(id)) throw StudioRpcException(400, "探针 id 重复")
            out.add(StudioPreviewProbes.Probe(id, script))
        }
        return out.toList()
    }

    fun isShowing(): Boolean {
        val frame = overlay
        return frame != null && frame.visibility == View.VISIBLE
    }

    private fun parseLayout(body: JSONObject, chrome: WebView): OverlayLayoutPx? {
        fun d(key: String): Double = body.optDouble(key, Double.NaN)
        return StudioLivePreviewLayout.overlayLayoutPx(
            visualLeft = d("left"),
            visualTop = d("top"),
            visualWidth = d("width"),
            visualHeight = d("height"),
            viewportWidth = d("viewportWidth"),
            viewportHeight = d("viewportHeight"),
            chromeLeftPx = chrome.left,
            chromeTopPx = chrome.top,
            chromeWidthPx = chrome.width,
            chromeHeightPx = chrome.height,
            cssWidth = d("cssWidth"),
            cssHeight = d("cssHeight"),
            bezel = body.optBoolean("bezel", false),
        )
    }

    private fun applyRect(frame: FrameLayout, rect: OverlayLayoutPx) {
        val params =
            (frame.layoutParams as? FrameLayout.LayoutParams)
                ?: FrameLayout.LayoutParams(rect.width, rect.height)
        params.width = rect.width
        params.height = rect.height
        params.leftMargin = rect.left
        params.topMargin = rect.top
        frame.layoutParams = params
        lastCornerRadiusPx = rect.cornerRadiusPx
        frame.clipToOutline = rect.cornerRadiusPx > 0
        frame.outlineProvider =
            object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    val radius = lastCornerRadiusPx.toFloat()
                    outline.setRoundRect(0, 0, view.width, view.height, radius)
                }
            }
        frame.invalidateOutline()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun mount(
        context: Context,
        id: String,
        entry: String,
        visible: Boolean,
        body: JSONObject,
    ) {
        val activity = activityRef?.get() ?: return
        if (activity.isFinishing || activity.isDestroyed) return
        val chrome = chromeRef?.get() ?: return
        val parent = chrome.parent as? ViewGroup ?: return
        val rect = parseLayout(body, chrome)
        if (rect == null) {
            overlay?.visibility = View.GONE
            return
        }
        if (overlay == null) {
            val frame = FrameLayout(activity)
            val child = WebView(activity)
            child.setBackgroundColor(Color.TRANSPARENT)
            child.settings.javaScriptEnabled = true
            child.settings.domStorageEnabled = true
            child.settings.mediaPlaybackRequiresUserGesture = false
            child.settings.useWideViewPort = true
            child.settings.loadWithOverviewMode = false
            child.settings.setSupportZoom(false)
            child.settings.builtInZoomControls = false
            child.settings.displayZoomControls = false
            child.settings.textZoom = 100
            child.overScrollMode = View.OVER_SCROLL_NEVER
            child.isVerticalScrollBarEnabled = false
            child.isHorizontalScrollBarEnabled = false
            child.setOnScrollChangeListener { v, scrollX, scrollY, _, _ ->
                if (scrollX != 0 || scrollY != 0) v.scrollTo(0, 0)
            }
            val appCtx = context.applicationContext
            child.addJavascriptInterface(StudioPreviewRainBridge(appCtx), "SepzokPreviewRain")
            child.addJavascriptInterface(StudioPreviewTrialBridge(appCtx), "SepzokPreviewTrial")
            val mainActivity = activity as? MainActivity
            child.addJavascriptInterface(StudioPreviewFocusBridge(appCtx, mainActivity), "SepzokPreviewFocus")
            child.addJavascriptInterface(
                StudioPreviewProbeBridge(appCtx, mainActivity),
                "SepzokPreviewProbe",
            )
            mainActivity?.bindPreviewOverlayChrome(child)
            child.webViewClient =
                object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        frameReady = true
                        applyRain()
                        applyTrial()
                        applySurfaceMark()
                        applyRevealPhase()
                        maybeStartReveal()
                    }

                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest,
                    ): WebResourceResponse? =
                        HostCrashGuard.guardIntercept(
                            context = context,
                            surface = "studio_live_preview",
                            url = request.url?.toString(),
                        ) {
                            val url = request.url
                            if (url.host != StudioLivePreviewFrame.PREVIEW_HOST) return@guardIntercept null
                            val path = url.path ?: return@guardIntercept previewMiss(404, "Not Found")
                            if (path == StudioLivePreviewFrame.PATH || path.startsWith("${StudioLivePreviewFrame.PATH}/")) {
                                val entry = url.getQueryParameter("entry")?.ifBlank { null } ?: "index.html"
                                val cssW =
                                    url.getQueryParameter("w")?.toIntOrNull()
                                        ?: return@guardIntercept previewMiss(400, "Bad Request")
                                val cssH =
                                    url.getQueryParameter("h")?.toIntOrNull()
                                        ?: return@guardIntercept previewMiss(400, "Bad Request")
                                val bezel = url.getQueryParameter("bezel") != "0"
                                val hostToken =
                                    (activityRef?.get() as? MainActivity)?.hostBridgeTokenValue().orEmpty()
                                val html =
                                    StudioLivePreviewFrame.html(
                                        entry,
                                        cssW,
                                        cssH,
                                        bezel,
                                        revealPhase,
                                        hostToken,
                                    ) ?: return@guardIntercept previewMiss(400, "Bad Request")
                                val bytes = html.toByteArray(StandardCharsets.UTF_8)
                                return@guardIntercept WebResourceResponse(
                                    "text/html",
                                    "utf-8",
                                    200,
                                    "OK",
                                    mapOf("Cache-Control" to "no-store"),
                                    ByteArrayInputStream(bytes),
                                )
                            }
                            if (path.startsWith("/live/")) {
                                val filePath = path.removePrefix("/live/").trimStart('/')
                                val file =
                                    StudioAppDisk.readFile(context, appId, filePath)
                                        ?: return@guardIntercept previewMiss(404, "Not Found")
                                val wrapped = StudioSandboxStorage.wrapIfHtml(filePath, file)
                                val body =
                                    StudioLivePreviewFrame.injectLiveFocusInputReporterIfHtml(
                                        filePath,
                                        StudioPreviewProbes.injectIfHtml(
                                            filePath,
                                            wrapped,
                                            probeScripts,
                                        ),
                                    )
                                val bytes = body.toByteArray(StandardCharsets.UTF_8)
                                return@guardIntercept WebResourceResponse(
                                    mimeFor(filePath),
                                    "utf-8",
                                    200,
                                    "OK",
                                    mapOf("Cache-Control" to "no-store"),
                                    ByteArrayInputStream(bytes),
                                )
                            }
                            previewMiss(404, "Not Found")
                        }

                    override fun onRenderProcessGone(
                        view: WebView?,
                        detail: RenderProcessGoneDetail?,
                    ): Boolean {
                        val didCrash =
                            if (Build.VERSION.SDK_INT >= 26) detail?.didCrash() == true else true
                        NativeCrashLog.write(
                            context.applicationContext,
                            kind = "webview_renderer",
                            message =
                                if (didCrash) {
                                    "Preview WebView renderer crashed"
                                } else {
                                    "Preview WebView renderer killed"
                                },
                            extra =
                                JSONObject()
                                    .put("didCrash", didCrash)
                                    .put("surface", "studio_live_preview"),
                        )
                        if (web === view) {
                            teardown()
                        } else {
                            try {
                                view?.destroy()
                            } catch (_: Throwable) {
                            }
                        }
                        return true
                    }
                }
            frame.addView(
                child,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                ),
            )
            frame.setBackgroundColor(Color.TRANSPARENT)
            frame.elevation = chrome.elevation + 1f
            parent.addView(
                frame,
                FrameLayout.LayoutParams(rect.width, rect.height).apply {
                    leftMargin = rect.left
                    topMargin = rect.top
                },
            )
            overlay = frame
            web = child
        }
        val frame = overlay ?: return
        applyRect(frame, rect)
        frame.visibility = if (visible) View.VISIBLE else View.GONE
        val child = web ?: return
        child.setInitialScale(rect.initialScalePercent)
        val cssW = body.optDouble("cssWidth").toInt().coerceAtLeast(2)
        val cssH = body.optDouble("cssHeight").toInt().coerceAtLeast(2)
        val bezel = body.optBoolean("bezel", false)
        val key = StudioLivePreviewFrame.FrameKey(id, entry, cssW, cssH, bezel)
        when (StudioLivePreviewFrame.documentLoadAction(loadedFrame, key, child.width)) {
            StudioLivePreviewFrame.DocumentLoadAction.SKIP -> applyTrial()
            StudioLivePreviewFrame.DocumentLoadAction.LOAD_NOW,
            StudioLivePreviewFrame.DocumentLoadAction.WAIT_LAYOUT,
            -> {
                scheduleDocumentLoad(child, key, cssW, cssH, bezel, entry)
            }
        }
    }

    private fun scheduleDocumentLoad(
        child: WebView,
        key: StudioLivePreviewFrame.FrameKey,
        cssW: Int,
        cssH: Int,
        bezel: Boolean,
        entry: String,
    ) {
        fun tryLoad() {
            if (web !== child) return
            when (StudioLivePreviewFrame.documentLoadAction(loadedFrame, key, child.width)) {
                StudioLivePreviewFrame.DocumentLoadAction.SKIP -> {
                    clearPendingLoad(child)
                }
                StudioLivePreviewFrame.DocumentLoadAction.WAIT_LAYOUT -> {
                    // Replace any prior waiter so a newer FrameKey is not dropped
                    // by a listener that still closes over the old key.
                    clearPendingLoad(child)
                    pendingLoadKey = key
                    val listener =
                        ViewTreeObserver.OnGlobalLayoutListener {
                            if (web !== child) {
                                clearPendingLoad(child)
                                return@OnGlobalLayoutListener
                            }
                            if (pendingLoadKey != key) return@OnGlobalLayoutListener
                            if (child.width <= 0) return@OnGlobalLayoutListener
                            clearPendingLoad(child)
                            tryLoad()
                        }
                    layoutListener = listener
                    child.viewTreeObserver.addOnGlobalLayoutListener(listener)
                    child.requestLayout()
                }
                StudioLivePreviewFrame.DocumentLoadAction.LOAD_NOW -> {
                    clearPendingLoad(child)
                    loadedFrame = key
                    frameReady = false
                    val bezelQ = if (bezel) "1" else "0"
                    child.loadUrl(
                        "https://${StudioLivePreviewFrame.PREVIEW_HOST}${StudioLivePreviewFrame.PATH}?entry=${Uri.encode(entry)}&w=$cssW&h=$cssH&bezel=$bezelQ",
                    )
                }
            }
        }
        child.post { tryLoad() }
    }

    private fun clearPendingLoad(child: WebView?) {
        pendingLoadKey = null
        val listener = layoutListener ?: return
        layoutListener = null
        if (child == null) return
        val observer = child.viewTreeObserver
        if (!observer.isAlive) return
        observer.removeOnGlobalLayoutListener(listener)
    }

    private fun teardown() {
        val child = web
        clearPendingLoad(child)
        overlay?.let { frame ->
            (frame.parent as? ViewGroup)?.removeView(frame)
        }
        child?.destroy()
        web = null
        overlay = null
        loadedFrame = null
        lastShowBody = null
        lastCornerRadiusPx = 0
        lastRain = null
        frameReady = false
        trialHintSuppressed = false
    }

    internal fun scaledCaptureDimensions(
        w: Int,
        h: Int,
        maxEdge: Int = 720,
    ): Pair<Int, Int>? {
        if (w < 2 || h < 2 || maxEdge < 2) return null
        val longest = maxOf(w, h)
        if (longest <= maxEdge) return Pair(w, h)
        // Multiply before division so the long edge cannot lose a pixel to floating-point rounding.
        fun scaled(edge: Int) = (edge.toLong() * maxEdge / longest).toInt().coerceAtLeast(2)
        return Pair(scaled(w), scaled(h))
    }

    private fun applyRain() {
        val child = web ?: return
        if (!frameReady) return
        val payload = lastRain ?: JSONObject().put("variant", "off")
        val quoted = JSONObject.quote(payload.toString())
        child.evaluateJavascript(
            "window.__sepzokPreviewRain&&window.__sepzokPreviewRain.set(JSON.parse($quoted))",
            null,
        )
    }

    /** Once per document load: the Test label, then it fades on its own. */
    private fun applySurfaceMark() {
        val child = web ?: return
        if (!frameReady) return
        val text = lastShowBody?.optString("surfaceMark", "") ?: ""
        child.evaluateJavascript(
            "window.__sepzokSurfaceMark&&window.__sepzokSurfaceMark(${JSONObject.quote(text)})",
            null,
        )
    }

    private fun applyTrial() {
        val child = web ?: return
        if (!frameReady) return
        val text = lastShowBody?.optString("trialHint", "") ?: ""
        val dismiss = lastShowBody?.optString("trialHintDismiss", "") ?: ""
        val quotedText = JSONObject.quote(text)
        val quotedDismiss = JSONObject.quote(dismiss.ifBlank { "Close" })
        child.evaluateJavascript(
            "window.__sepzokTrialHint&&window.__sepzokTrialHint($quotedText,$quotedDismiss)",
            null,
        )
    }

    /** Preview host is fully intercepted. Returning null would let the request leave the device. */
    private fun previewMiss(status: Int, reason: String): WebResourceResponse =
        WebResourceResponse(
            "text/plain",
            "utf-8",
            status,
            reason,
            mapOf("Cache-Control" to "no-store"),
            ByteArrayInputStream(ByteArray(0)),
        )

    private fun mimeFor(path: String): String {
        val ext = path.substringAfterLast('.', "")
        return when (ext) {
            "js", "mjs" -> "application/javascript"
            "css" -> "text/css"
            "html", "htm" -> "text/html"
            "json" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            else -> "text/plain"
        }
    }
}
