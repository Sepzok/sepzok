package app.sepzok.runtime.studio

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import app.sepzok.runtime.HostCrashGuard
import app.sepzok.runtime.NativeCrashLog
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Hidden application WebViews for Chromium tools.
 * interact_preview reuses one WebView per workspace file hash (excluding tests/).
 * check_preview / run_tests use short-lived views.
 */
class StudioToolHost(
    appContext: Context,
) : StudioPreviewRunner, StudioChromiumRunner, StudioScriptSyntaxChecker {
    internal val context = appContext.applicationContext
    internal val main = Handler(Looper.getMainLooper())
    private val liveLock = Any()
    private var liveWeb: WebView? = null
    private var liveHash: String? = null
    private var liveBridge: HostBridge? = null
    private val syntaxLock = Any()
    private val syntaxWebRef = AtomicReference<WebView?>(null)
    private val pendingSyntaxLatch = AtomicReference<CountDownLatch?>(null)

    override fun run(
        workspace: StudioWorkspace,
        entry: String,
        waitMs: Int,
    ): StudioPreviewResult {
        val page =
            runShortLived(
                workspace = workspace,
                entry = entry,
                waitMs = waitMs.coerceIn(200, 4_000).toLong(),
                helpers = true,
                interact = false,
                test = false,
                extras = emptyList(),
                afterReady = null,
            )
        return StudioAgentPreview.assemble(
            errors = page.errors,
            consoles = page.consoles,
            srcdoc = "",
        )
    }

    override fun interact(
        workspace: StudioWorkspace,
        arguments: String,
    ): StudioToolResult {
        val args =
            try {
                JSONObject(arguments)
            } catch (_: Exception) {
                JSONObject()
            }
        val action = args.optString("action").trim()
        if (action !in INTERACT_ACTIONS) {
            return StudioToolResult("action 须为 snapshot、click、fill、screenshot 或 wait", isError = true)
        }
        val max = MAX_INTERACT_PREVIEW_PER_RUN
        if (workspace.interactPreviewCount >= max) {
            return StudioToolResult(
                "本轮 interact_preview 已达上限（$max）。不要再空转查看预览；不挡 finish。",
                isError = true,
            )
        }
        workspace.interactPreviewCount += 1
        val timeoutMs = args.optInt("timeoutMs", 1500).coerceIn(0, 4_000)
        StudioHostBridgeContract.prepareStarterRecords(workspace)
        val hash = StudioAppTests.interactHash(workspace) +
            "|permissions=" + workspace.requestedCapabilitiesJson + "|" + workspace.recordDeclaration
        val page = ensureLivePage(workspace, hash)
        val rebuilt = page.rebuilt
        val commandWait = (timeoutMs + 2_000).coerceIn(2_000, 8_000).toLong()
        val ref = args.optString("ref").ifEmpty { null }
        // Match web runPreviewInteract: rebuild invalidates prior refs before click/fill/wait.
        if (StudioInteractOutcome.staleRefAfterRebuild(rebuilt, action, ref)) {
            val snapParsed = runInteractCommand(page, """{"action":"snapshot"}""", commandWait)
            val snapText =
                snapParsed.rawResult?.let { raw ->
                    try {
                        val obj = JSONObject(raw)
                        when (val snap = obj.opt("snapshot")) {
                            null, JSONObject.NULL -> ""
                            else -> snap.toString()
                        }
                    } catch (_: Exception) {
                        raw
                    }
                }
            return StudioInteractOutcome.assembleStaleRef(
                snapshot = snapText,
                logs = snapParsed.logs,
            )
        }
        val parsed = runInteractCommand(page, arguments, commandWait)
        var dataUrl = parsed.dataUrl
        if (action == "screenshot" && (parsed.needHostShot || dataUrl.isNullOrBlank())) {
            val shotDone = CountDownLatch(1)
            val shotOut = AtomicReference<String?>()
            main.post {
                val web = page.web
                shotOut.set(if (web != null) drawPreviewJpeg(web) else null)
                shotDone.countDown()
            }
            shotDone.await(1_000, TimeUnit.MILLISECONDS)
            dataUrl = shotOut.get() ?: dataUrl
        }
        val outcome =
            StudioInteractOutcome.assemble(
                action = action,
                jsPayload = parsed.rawResult,
                dataUrl = dataUrl,
                pageOk = parsed.ok && page.errors.isEmpty(),
                pageErrors = page.errors.toList() + listOfNotNull(parsed.error?.takeIf { it.isNotBlank() }),
                logs = parsed.logs,
                rebuilt = rebuilt,
            )
        if (action == "screenshot" && outcome.images.isNotEmpty()) {
            workspace.interactPreviewScreenshotCount += 1
        }
        return outcome
    }

    override fun runTests(workspace: StudioWorkspace, arguments: String): StudioToolResult {
        val args =
            try {
                JSONObject(arguments)
            } catch (_: Exception) {
                JSONObject()
            }
        val suiteRaw = args.optString("suite").ifBlank { "all" }
        val suite =
            if (suiteRaw == "ui" || suiteRaw == "unit" || suiteRaw == "all") suiteRaw else "all"
        val waitMs = args.optInt("waitMs", 3_000).coerceIn(0, 8_000).toLong().coerceAtLeast(200)
        val uiPaths = StudioAppTests.listUiTestPaths(workspace)
        val unitPaths = StudioAppTests.listUnitTestPaths(workspace)
        val wantUi = suite == "ui" || suite == "all"
        val wantUnit = suite == "unit" || suite == "all"
        if (uiPaths.isEmpty() && unitPaths.isEmpty()) {
            return StudioToolResult(
                StudioAppTests.formatRunTests(
                    ok = true,
                    empty = true,
                    unsupported = false,
                    suite = suite,
                    message = "未找到可跑测试文件（tests/ui.js / tests/unit.js 等）",
                    results = JSONArray(),
                    runtimeErrors = emptyList(),
                    screenshotCount = 0,
                    runCount = 1,
                ),
            )
        }
        if (wantUi) {
            StudioAppTests.thinUiTestRejectMessage(workspace)?.let {
                return StudioToolResult(it, isError = true)
            }
        }
        if (suite == "ui" && uiPaths.isEmpty()) {
            return StudioToolResult("suite=ui 无对应测试文件", isError = true)
        }
        if (suite == "unit" && unitPaths.isEmpty()) {
            return StudioToolResult("suite=unit 无对应测试文件", isError = true)
        }
        val extras = ArrayList<String>()
        if (wantUi) extras.addAll(uiPaths.map { workspace.file(it).orEmpty() })
        if (wantUnit) extras.addAll(unitPaths.map { workspace.file(it).orEmpty() })
        val page =
            runShortLived(
                workspace = workspace,
                entry = workspace.entry,
                waitMs = waitMs,
                helpers = true,
                interact = false,
                test = true,
                extras = extras,
                afterReady = null,
                waitForTestDone = true,
            )
        val done = StudioAppTests.parseDonePayload(page.testPayload)
        val results = done?.optJSONArray("results") ?: JSONArray()
        val screenshots = done?.optJSONArray("screenshots") ?: JSONArray()
        val images = ArrayList<String>()
        for (i in 0 until screenshots.length()) {
            val url = screenshots.optJSONObject(i)?.optString("dataUrl").orEmpty()
            StudioInteractOutcome.clipDataUrl(url)?.let { images.add(it) }
        }
        val caseOk =
            (0 until results.length()).all { i ->
                results.optJSONObject(i)?.optBoolean("ok", false) == true
            }
        val ok =
            done != null &&
                done.optBoolean("ok", false) &&
                caseOk &&
                page.errors.isEmpty()
        val empty = false
        val message = done?.optString("message").orEmpty().ifBlank {
            if (done == null) "测试超时：未收到 pocketTest.run/done 结果。UI 须调用 pocketTest.run(...)；unit 须 run 或 done。"
            else ""
        }
        val body =
            StudioAppTests.formatRunTests(
                ok = ok,
                empty = empty,
                unsupported = false,
                suite = suite,
                message = message,
                results = results,
                runtimeErrors = page.errors,
                screenshotCount = images.size,
                runCount = 1,
            )
        return StudioToolResult(body, isError = !ok, images = images)
    }

    override fun runModuleTool(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
    ): StudioToolResult {
        return when (name) {
            "install_generated_sprite" -> installGenerated(workspace, arguments, "sprite")
            else -> runBareModulePage(name)
        }
    }

    override fun checkScript(source: String, label: String): String? {
        synchronized(syntaxLock) {
            val web = ensureSyntaxWeb() ?: return null
            val quoted =
                JSONObject.quote(source)
                    .replace("\u2028", "\\u2028")
                    .replace("\u2029", "\\u2029")
            val script =
                "(function(s){try{new Function(s);return JSON.stringify({ok:true});}" +
                    "catch(e){return JSON.stringify({ok:false,msg:String((e&&e.message)||e)});}})($quoted)"
            val latch = CountDownLatch(1)
            val resultRef = AtomicReference<String?>(null)
            pendingSyntaxLatch.set(latch)
            try {
                main.post {
                    val active = syntaxWebRef.get()
                    if (active !== web) {
                        latch.countDown()
                        return@post
                    }
                    try {
                        active.evaluateJavascript(script) { raw ->
                            resultRef.set(raw)
                            latch.countDown()
                        }
                    } catch (err: Throwable) {
                        android.util.Log.w("StudioToolHost", "syntax evaluate failed for $label", err)
                        latch.countDown()
                    }
                }
                if (!latch.await(3, TimeUnit.SECONDS)) {
                    android.util.Log.w("StudioToolHost", "syntax check timed out for $label")
                    resetSyntaxWebLocked()
                    return null
                }
            } finally {
                pendingSyntaxLatch.compareAndSet(latch, null)
            }
            val raw = resultRef.get()?.trim().orEmpty()
            if (raw.isEmpty() || raw == "null") return null
            val decoded =
                try {
                    val v = org.json.JSONTokener(raw).nextValue()
                    v as? String ?: raw
                } catch (_: Exception) {
                    raw
                }
            return try {
                val obj = JSONObject(decoded)
                if (obj.optBoolean("ok", true)) null
                else obj.optString("msg").ifBlank { "SyntaxError" }
            } catch (_: Exception) {
                null
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun ensureSyntaxWeb(): WebView? {
        syntaxWebRef.get()?.let { return it }
        val ready = CountDownLatch(1)
        val created = AtomicReference<WebView?>(null)
        main.post {
            try {
                val web = WebView(context)
                web.settings.javaScriptEnabled = true
                web.settings.domStorageEnabled = false
                web.settings.allowFileAccess = false
                web.settings.allowContentAccess = false
                web.webViewClient =
                    object : WebViewClient() {
                        override fun onPageFinished(view: WebView?, url: String?) {
                            ready.countDown()
                        }

                        override fun onRenderProcessGone(
                            view: WebView?,
                            detail: RenderProcessGoneDetail?,
                        ): Boolean {
                            syntaxWebRef.compareAndSet(view, null)
                            pendingSyntaxLatch.getAndSet(null)?.countDown()
                            try {
                                view?.destroy()
                            } catch (_: Throwable) {
                            }
                            ready.countDown()
                            return true
                        }
                    }
                created.set(web)
                syntaxWebRef.set(web)
                web.loadUrl("about:blank")
            } catch (err: Throwable) {
                android.util.Log.w("StudioToolHost", "syntax WebView init failed", err)
                ready.countDown()
            }
        }
        if (!ready.await(3, TimeUnit.SECONDS)) {
            android.util.Log.w("StudioToolHost", "syntax WebView init timed out")
            val stale = created.get()
            if (stale != null) {
                syntaxWebRef.compareAndSet(stale, null)
                main.post { try { stale.destroy() } catch (_: Throwable) {} }
            }
            return null
        }
        val web = created.get() ?: return null
        return if (syntaxWebRef.get() === web) web else null
    }

    private fun resetSyntaxWebLocked() {
        val web = syntaxWebRef.getAndSet(null)
        pendingSyntaxLatch.getAndSet(null)?.countDown()
        if (web != null) main.post { try { web.destroy() } catch (_: Throwable) {} }
    }

    fun destroyIdlePreview() {
        synchronized(liveLock) {
            val web = liveWeb
            liveWeb = null
            liveHash = null
            liveBridge = null
            if (web != null) main.post { web.destroy() }
        }
        synchronized(syntaxLock) {
            resetSyntaxWebLocked()
        }
    }

    fun previewLive(): Boolean = synchronized(liveLock) { liveWeb != null }

    internal data class PageRun(
        val web: WebView?,
        val errors: List<String>,
        val consoles: List<String>,
        val testPayload: String?,
        val bridge: HostBridge?,
        val rebuilt: Boolean = false,
    )

    internal class HostBridge(
        val context: Context,
        val errors: MutableList<String>,
        val consoles: MutableList<String>,
        val ready: CountDownLatch,
        val interactLatch: AtomicReference<CountDownLatch?> = AtomicReference(null),
        val interactPayload: AtomicReference<String?> = AtomicReference(null),
        val testLatch: CountDownLatch? = null,
        val testPayload: AtomicReference<String?> = AtomicReference(null),
    ) {
        @JavascriptInterface
        fun noteError(kind: String?, message: String?) {
            HostCrashGuard.guardBridge(context, "StudioToolHost", "noteError") {
                val msg = message?.trim().orEmpty()
                if (msg.isEmpty()) return@guardBridge
                synchronized(errors) {
                    if (kind == "console" || kind == "interact") consoles.add(msg) else errors.add(msg)
                }
            }
        }

        @JavascriptInterface
        fun noteReady() {
            HostCrashGuard.guardBridge(context, "StudioToolHost", "noteReady") {
                ready.countDown()
            }
        }

        @JavascriptInterface
        fun noteInteract(json: String?) {
            HostCrashGuard.guardBridge(context, "StudioToolHost", "noteInteract") {
                if (!json.isNullOrBlank()) interactPayload.set(json)
                interactLatch.get()?.countDown()
            }
        }

        @JavascriptInterface
        fun noteTest(json: String?) {
            HostCrashGuard.guardBridge(context, "StudioToolHost", "noteTest") {
                if (!json.isNullOrBlank()) testPayload.set(json)
                val type =
                    try {
                        JSONObject(json ?: "{}").optString("type")
                    } catch (_: Exception) {
                        ""
                    }
                if (type == "done" || json?.contains("\"type\":\"done\"") == true) {
                    testLatch?.countDown()
                }
            }
        }

        fun beginInteract() {
            interactPayload.set(null)
            interactLatch.set(CountDownLatch(1))
        }

        fun finishInteractEmpty() {
            interactLatch.get()?.countDown()
        }

        fun waitInteract(ms: Long): String? {
            interactLatch.get()?.await(ms, TimeUnit.MILLISECONDS)
            return interactPayload.get()
        }
    }

    private fun ensureLivePage(workspace: StudioWorkspace, hash: String): PageRun {
        synchronized(liveLock) {
            val existing = liveWeb
            val existingBridge = liveBridge
            if (existing != null && existingBridge != null && liveHash == hash) {
                val (errorsCopy, consolesCopy) =
                    synchronized(existingBridge.errors) {
                        Pair(existingBridge.errors.toList(), existingBridge.consoles.toList())
                    }
                return PageRun(
                    web = existing,
                    errors = errorsCopy,
                    consoles = consolesCopy,
                    testPayload = null,
                    bridge = existingBridge,
                    rebuilt = false,
                )
            }
            if (existing != null) {
                val old = existing
                liveWeb = null
                liveHash = null
                liveBridge = null
                main.post { old.destroy() }
            }
        }
        val errors = ArrayList<String>()
        val consoles = ArrayList<String>()
        val ready = CountDownLatch(1)
        val webRef = AtomicReference<WebView>()
        val bridgeRef = AtomicReference<HostBridge>()
        val entry = workspace.entry.ifBlank { "index.html" }
        main.post {
            val web = WebView(context)
            webRef.set(web)
            layoutPreview(web)
            val bridge =
                configureApp(
                    web = web,
                    workspace = workspace,
                    errors = errors,
                    consoles = consoles,
                    ready = ready,
                    injectHelpers = true,
                    injectInteract = true,
                    injectTest = false,
                    extras = emptyList(),
                    testLatch = null,
                )
            bridgeRef.set(bridge)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }
            web.loadUrl("https://$ASSET_DOMAIN/preview/$entry")
        }
        ready.await(4_000, TimeUnit.MILLISECONDS)
        val web = webRef.get()
        synchronized(liveLock) {
            liveWeb = web
            liveHash = hash
            liveBridge = bridgeRef.get()
        }
        return PageRun(
            web = web,
            errors = errors,
            consoles = consoles,
            testPayload = null,
            bridge = bridgeRef.get(),
            rebuilt = true,
        )
    }

    private fun runShortLived(
        workspace: StudioWorkspace,
        entry: String,
        waitMs: Long,
        helpers: Boolean,
        interact: Boolean,
        test: Boolean,
        extras: List<String>,
        afterReady: (() -> Unit)?,
        waitForTestDone: Boolean = false,
    ): PageRun {
        val errors = ArrayList<String>()
        val consoles = ArrayList<String>()
        val ready = CountDownLatch(1)
        val testLatch = if (waitForTestDone) CountDownLatch(1) else null
        val webRef = AtomicReference<WebView>()
        val bridgeRef = AtomicReference<HostBridge>()
        val resolvedEntry = entry.ifBlank { workspace.entry }.ifBlank { "index.html" }
        main.post {
            val web = WebView(context)
            webRef.set(web)
            layoutPreview(web)
            val bridge =
                configureApp(
                    web = web,
                    workspace = workspace,
                    errors = errors,
                    consoles = consoles,
                    ready = ready,
                    injectHelpers = helpers,
                    injectInteract = interact,
                    injectTest = test,
                    extras = extras,
                    testLatch = testLatch,
                )
            bridgeRef.set(bridge)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }
            web.loadUrl("https://$ASSET_DOMAIN/preview/$resolvedEntry")
        }
        val started = System.currentTimeMillis()
        ready.await(waitMs.coerceAtLeast(200), TimeUnit.MILLISECONDS)
        afterReady?.invoke()
        if (testLatch != null) {
            testLatch.await(waitMs, TimeUnit.MILLISECONDS)
        } else {
            val remain = waitMs - (System.currentTimeMillis() - started)
            if (remain > 0) Thread.sleep(remain)
        }
        val (consolesCopy, errorsCopy) =
            synchronized(errors) {
                Pair(consoles.toList(), errors.toList())
            }
        val payload = bridgeRef.get()?.testPayload?.get()
        main.post { webRef.get()?.destroy() }
        return PageRun(
            web = null,
            errors = errorsCopy,
            consoles = consolesCopy,
            testPayload = payload,
            bridge = null,
        )
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureApp(
        web: WebView,
        workspace: StudioWorkspace,
        errors: MutableList<String>,
        consoles: MutableList<String>,
        ready: CountDownLatch,
        injectHelpers: Boolean,
        injectInteract: Boolean,
        injectTest: Boolean,
        extras: List<String>,
        testLatch: CountDownLatch?,
    ): HostBridge {
        StudioHostBridgeContract.prepareStarterRecords(workspace)
        val bridge =
            HostBridge(
                context = context,
                errors = errors,
                consoles = consoles,
                ready = ready,
                testLatch = testLatch,
            )
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.addJavascriptInterface(bridge, "StudioToolHost")
        web.webViewClient =
            object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? =
                    HostCrashGuard.guardIntercept(
                        context = context,
                        surface = "studio_tool_host",
                        url = request.url?.toString(),
                        onError = { err ->
                            synchronized(errors) {
                                errors.add(
                                    "Preview intercept error: ${err.javaClass.simpleName}: ${err.message.orEmpty()}",
                                )
                            }
                        },
                    ) {
                        val url = request.url
                        if (url.host != ASSET_DOMAIN) return@guardIntercept null
                        val path =
                            url.path?.removePrefix("/preview/")?.trimStart('/')
                                ?: return@guardIntercept null
                        StudioAgentHarness.scriptFor(path)?.let {
                            return@guardIntercept textResponse("application/javascript", it)
                        }
                        val raw = workspace.file(path) ?: return@guardIntercept null
                        val mime = mimeFor(path)
                        val body =
                            if (mime.contains("html")) {
                                StudioAgentHarness.inject(
                                    StudioAgentHarness.withPreviewRecords(raw, workspace),
                                    helpers = injectHelpers,
                                    interact = injectInteract,
                                    test = injectTest,
                                    extras = extras,
                                )
                            } else {
                                raw
                            }
                        textResponse(mime, body)
                    }

                override fun onPageFinished(view: WebView?, url: String?) {
                    ready.countDown()
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?,
                ): Boolean {
                    val didCrash =
                        if (Build.VERSION.SDK_INT >= 26) detail?.didCrash() == true else true
                    NativeCrashLog.write(
                        context,
                        kind = "webview_renderer",
                        message =
                            if (didCrash) {
                                "ToolHost WebView renderer crashed"
                            } else {
                                "ToolHost WebView renderer killed"
                            },
                        extra =
                            JSONObject()
                                .put("didCrash", didCrash)
                                .put("surface", "studio_tool_host"),
                    )
                    synchronized(errors) {
                        errors.add("WebView renderer gone (didCrash=$didCrash)")
                    }
                    synchronized(liveLock) {
                        if (liveWeb === view) {
                            liveWeb = null
                            liveHash = null
                            liveBridge = null
                        }
                    }
                    ready.countDown()
                    testLatch?.countDown()
                    bridge.finishInteractEmpty()
                    try {
                        view?.destroy()
                    } catch (_: Throwable) {
                    }
                    return true
                }
            }
        return bridge
    }

    private fun textResponse(mime: String, body: String): WebResourceResponse {
        val bytes = body.toByteArray(StandardCharsets.UTF_8)
        return WebResourceResponse(
            mime,
            "utf-8",
            200,
            "OK",
            mapOf("Access-Control-Allow-Origin" to "*"),
            ByteArrayInputStream(bytes),
        )
    }

    internal fun layoutPreview(web: WebView) {
        val density = context.resources.displayMetrics.density
        val w = (390 * density).toInt().coerceIn(320, 1080)
        val h = (844 * density).toInt().coerceIn(480, 1920)
        web.measure(
            View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY),
        )
        web.layout(0, 0, w, h)
    }

    private fun drawPreviewJpeg(web: WebView): String? {
        val w = web.width
        val h = web.height
        if (w <= 0 || h <= 0) return null
        var bitmap: Bitmap? = null
        return try {
            val destW = w.coerceAtMost(720)
            val destH = (h.toLong() * destW / w).toInt().coerceAtLeast(1)
            bitmap = Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            if (destW != w || destH != h) {
                canvas.scale(destW.toFloat() / w, destH.toFloat() / h)
            }
            canvas.drawColor(0xFFFFFFFF.toInt())
            web.draw(canvas)
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, out)
            val bytes = out.toByteArray()
            if (bytes.isEmpty()) return null
            StudioInteractOutcome.clipDataUrl(
                "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP),
            )
        } catch (_: Throwable) {
            null
        } finally {
            bitmap?.let { if (!it.isRecycled) it.recycle() }
        }
    }

    private fun mimeFor(path: String): String {
        val ext = path.substringAfterLast('.', "")
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
            ?: when (ext) {
                "js", "mjs" -> "application/javascript"
                "css" -> "text/css"
                "html", "htm" -> "text/html"
                "json" -> "application/json"
                "svg" -> "image/svg+xml"
                else -> "text/plain"
            }
    }

    companion object {
        /** Keep in sync with previewInteract.ts MAX_INTERACT_PREVIEW_PER_RUN. */
        const val MAX_INTERACT_PREVIEW_PER_RUN = 80
        private const val ASSET_DOMAIN = "appassets.androidplatform.net"
        private val INTERACT_ACTIONS = setOf("snapshot", "click", "fill", "screenshot", "wait")
    }
}
