package app.sepzok.runtime

import app.sepzok.plugin.AccountBridge
import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.AlertBridge
import app.sepzok.plugin.DeclaredApkPermissions
import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostPermissions
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.HostContract
import app.sepzok.plugin.DetectBridge
import app.sepzok.plugin.LocationBridge
import app.sepzok.plugin.RuntimePermissionGate
import app.sepzok.plugin.OcrBridge
import app.sepzok.plugin.PackBridge
import app.sepzok.plugin.PluginRegistry
import app.sepzok.plugin.UpdateBridge
import app.sepzok.runtime.bridge.PocketBridge

import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.content.res.Resources
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.provider.Settings
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import app.sepzok.runtime.edition.EditionCaps
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import app.sepzok.runtime.BuildConfig
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.sepzok.runtime.gateway.GatewayCore
import app.sepzok.runtime.gateway.GatewayStore
import app.sepzok.runtime.network.NetworkAudit
import app.sepzok.runtime.keepalive.KeepAliveWebViewPolicy
import app.sepzok.runtime.keepalive.TaskKeepAliveCore
import app.sepzok.runtime.studio.StudioAgentCore
import app.sepzok.runtime.studio.StudioLivePreview
import app.sepzok.plugin.HostCameraBridge
import app.sepzok.plugin.PageAssetRoutes
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.runtime.pack.PlayerIndexAssetHandler
import app.sepzok.plugin.MemoryRuntimeBridge
import app.sepzok.plugin.VideoRuntimeBridge
import app.sepzok.runtime.assetkit.addInstalledAssetKits
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.plugin.SpeechCaptureBridge
import java.io.File
import java.util.ArrayDeque
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

/**
 * Offline Sepzok app: serves bundled SPA from assets via a virtual HTTPS origin
 * so Vite absolute paths (/assets/..., /icons/...) resolve correctly.
 *
 * Supports per-app home-screen shortcuts via [ShortcutManager.requestPinShortcut],
 * deep links `index.html?open={appId}`, system share / VIEW of package JSON
 * via [PocketBridge.consumeSharePayload], outbound share via
 * [PocketBridge.shareOutbound], and in-process gateway via [PocketBridge.gatewayRpc].
 */
class MainActivity : AppCompatActivity() {

    internal lateinit var webView: WebView

    internal fun webViewReady(): Boolean = ::webView.isInitialized

    internal fun cameraCaptureReady(): Boolean = ::cameraCapture.isInitialized
    private var lastFrameView: ImageView? = null
    private val lastFrameHandler = Handler(Looper.getMainLooper())
    private val lastFrameTimeout = Runnable { dismissLastFrame() }
    private var lastFrameCaptureAttemptAtMs: Long = 0L
    /** JS home/scene only — other surfaces must not refresh the cold cover. */
    @Volatile private var hostLastFrameEligible: Boolean = false
    private val foregroundLastFrameCapture =
        object : Runnable {
            override fun run() {
                if (isDestroyed || isFinishing) return
                if (resumedActivity !== this@MainActivity) return
                captureLastFrameIfNeeded(urgent = false)
                lastFrameHandler.postDelayed(
                    this,
                    HostColdStartPolicy.FOREGROUND_CAPTURE_MIN_INTERVAL_MS,
                )
            }
        }
    private lateinit var gateway: GatewayCore
    private val alertHostResumed: () -> Boolean = { isResumed() }
    private val alertPageDelivery: (String) -> Unit = { raw ->
        pushAlertEventToDocument(JSONObject(raw))
    }
    private lateinit var taskKeepAlive: TaskKeepAliveCore
    internal lateinit var cameraCapture: app.sepzok.runtime.camera.CameraCaptureCore
    private var pocketBridge: PocketBridge? = null
    private val speechNativeListener: (JSONObject) -> Unit = { event ->
        pushSpeechOnDeviceEventToDocument(event)
    }

    private val speechRecordChunkListener: (JSONObject) -> Unit = { event ->
        pushSpeechRecordChunkToDocument(event)
    }
    private val llmNativeListener: (JSONObject) -> Unit = { event ->
        pushLlmOnDeviceEventToDocument(event)
    }
    private val imageNativeListener: (JSONObject) -> Unit = { event ->
        pushImageOnDeviceEventToDocument(event)
    }
    private val ocrNativeListener: (JSONObject) -> Unit = { event ->
        pushOcrOnDeviceEventToDocument(event)
    }
    private val videoNativeListener: (JSONObject) -> Unit = { event ->
        pushVideoEditEventToDocument(event)
    }
    private val detectNativeListener: (JSONObject) -> Unit = { event ->
        pushDetectOnDeviceEventToDocument(event)
    }
    private val decisionNativeListener: (JSONObject) -> Unit = { event ->
        pushDecisionOnDeviceEventToDocument(event)
    }
    private val capabilityStreamListener: (JSONObject) -> Unit = { event ->
        pushCapabilityStreamToDocument(event)
    }

    private val resumeListeners = mutableListOf<() -> Unit>()

    private val backHandler = Handler(Looper.getMainLooper())
    private var backGen = 0
    private var backPending = false

    private val uiBeatHandler = Handler(Looper.getMainLooper())
    private var lastUiBeatMs = 0L
    private var anrWatchActive = false
    private val anrExecutor = java.util.concurrent.Executors.newSingleThreadScheduledExecutor()
    private var anrFuture: java.util.concurrent.ScheduledFuture<*>? = null
    private val uiBeat =
        object : Runnable {
            override fun run() {
                lastUiBeatMs = SystemClock.uptimeMillis()
                if (anrWatchActive) uiBeatHandler.postDelayed(this, 1500)
            }
        }

    /**
     * Serialized runtime permission dialogs (alert / remind / WebView / host permission plugin).
     * Same-permission requests from different plugins share one dialog; see [RuntimePermissionGate].
     */
    private val runtimePermissionGate: RuntimePermissionGate by lazy {
        RuntimePermissionGate(
            isGranted = { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED },
            launch = { runtimePermissionLauncher.launch(it) },
        )
    }

    private val runtimePermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
            runtimePermissionGate.onLaunchResult(result)
        }

    private val activityResultQueue = ArrayDeque<(Int, Intent?) -> Unit>()

    private val activityResultLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            activityResultQueue.pollFirst()?.invoke(result.resultCode, result.data)
        }

    private val apkDeclaredPermissions: Set<String> by lazy {
        DeclaredApkPermissions.load(applicationContext)
    }

    internal val hostActivitySession: HostActivitySession =
        object : HostActivitySession {
            override val packageName: String
                get() = this@MainActivity.packageName

            override fun checkSelfPermission(permission: String): Int =
                this@MainActivity.checkSelfPermission(permission)

            override fun isPermissionDeclared(permission: String): Boolean =
                permission in apkDeclaredPermissions

            override fun shouldShowRequestPermissionRationale(permission: String): Boolean =
                this@MainActivity.shouldShowRequestPermissionRationale(permission)

            override fun requestRuntimePermissions(
                permissions: Array<String>,
                onResult: (Map<String, Boolean>) -> Unit,
            ) {
                this@MainActivity.requestRuntimePermissions(permissions, onResult)
            }

            override fun startActivity(intent: Intent): Boolean =
                try {
                    this@MainActivity.startActivity(intent)
                    true
                } catch (_: Exception) {
                    false
                }

            override fun launchForResult(
                intent: Intent,
                onResult: (resultCode: Int, data: Intent?) -> Unit,
            ) {
                activityResultQueue.addLast(onResult)
                activityResultLauncher.launch(intent)
            }

            override fun openApplicationSettings() {
                val details =
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.parse("package:$packageName")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                if (!startActivity(details)) {
                    startActivity(Intent(Settings.ACTION_SETTINGS))
                }
            }

            override fun postPageEvent(eventName: String, detailJson: String) {
                dispatchPageEvent(eventName, detailJson)
            }

            override fun runOnMain(block: () -> Unit) {
                runOnUiThread(block)
            }

            override fun addResumeListener(listener: () -> Unit): () -> Unit {
                resumeListeners.add(listener)
                return { resumeListeners.remove(listener) }
            }

            override fun notificationsEnabled(): Boolean =
                NotificationManagerCompat.from(this@MainActivity).areNotificationsEnabled()

            @Suppress("NewApi")
            override fun canScheduleExactAlarms(): Boolean {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
                val manager =
                    getSystemService(android.app.AlarmManager::class.java)
                        ?: return false
                return manager.canScheduleExactAlarms()
            }

            @Suppress("NewApi")
            override fun canUseFullScreenIntent(): Boolean {
                if (Build.VERSION.SDK_INT < 34) return true
                val manager =
                    getSystemService(android.app.NotificationManager::class.java)
                        ?: return false
                return manager.canUseFullScreenIntent()
            }

            override fun setKeepScreenOn(on: Boolean) {
                if (on) {
                    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }

            override fun setRequestedOrientation(orientation: Int) {
                this@MainActivity.requestedOrientation = orientation
            }

            override fun runOnMainSync(block: () -> Unit): Boolean =
                this@MainActivity.runOnMainSync(block)

            override fun runPageScript(script: String) {
                if (isFinishing || isDestroyed || !::webView.isInitialized) return
                dispatchPageScript(script)
            }

            override fun pageActivity(): Activity = this@MainActivity

            override fun pageResumed(): Boolean = isResumed()

            override fun pageReady(): Boolean = webViewReady()
        }

    /** Pending geolocation origin waiting on OS location grant. */
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null

    /** WebView file chooser (album / camera) callback. */
    internal var filePathCallback: ValueCallback<Array<Uri>>? = null
    internal var cameraOutputUri: Uri? = null
    /** True only while waiting on ACTION_IMAGE_CAPTURE (never for album / Photo Picker). */
    internal var fileChooserExpectCamera = false

    /** Android 14+ helper; typed [Any] so API 34 classes stay out of this file. */
    internal var screenshotFeedback: Any? = null

    internal val pickVisualMediaLauncher =
        registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            deliverFileChooserUris(if (uri != null) arrayOf(uri) else null)
        }

    internal val pickMultipleVisualMediaLauncher =
        registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { uris ->
            deliverFileChooserUris(if (uris.isNotEmpty()) uris.toTypedArray() else null)
        }

    private val llmImportLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
            val runtime = LlmRuntimeBridge.runtime
            if (uri != null && runtime != null) {
                runtime.rpc(
                    "importUri",
                    JSONObject().put("uri", uri.toString()).toString(),
                )
            }
        }

    private val videoAlbumLauncher =
        registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            VideoRuntimeBridge.runtime?.onPickedVideo(uri)
        }
    private val ocrAlbumLauncher =
        registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            OcrBridge.onPicked?.invoke(uri)
        }

    private var ocrCameraOutputUri: Uri? = null
    private val ocrCameraLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
            val uri = ocrCameraOutputUri
            ocrCameraOutputUri = null
            OcrBridge.onPicked?.invoke(if (ok) uri else null)
        }

    private val detectAlbumLauncher =
        registerForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
            DetectBridge.onPicked?.invoke(uri)
        }

    private var detectCameraOutputUri: Uri? = null
    private val detectCameraLauncher =
        registerForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
            val uri = detectCameraOutputUri
            detectCameraOutputUri = null
            DetectBridge.onPicked?.invoke(if (ok) uri else null)
        }

    private var transferPickFilesCallback: ((List<Uri>) -> Unit)? = null

    private val transferPickAlbumLauncher =
        registerForActivityResult(ActivityResultContracts.PickMultipleVisualMedia()) { uris ->
            deliverTransferPickedUris(uris)
        }

    private val transferPickDocumentsLauncher =
        registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
            for (uri in uris) {
                try {
                    contentResolver.takePersistableUriPermission(
                        uri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION,
                    )
                } catch (_: SecurityException) {
                }
            }
            deliverTransferPickedUris(uris)
        }

    private var projectTreePickLatch: CountDownLatch? = null
    private var projectTreePickUri: Uri? = null
    private val projectTreePickLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
            projectTreePickUri = uri
            projectTreePickLatch?.countDown()
            projectTreePickLatch = null
        }

    /** Blocking SAF folder pick for project coding (bridge thread). */
    fun pickProjectTreeBlocking(timeoutSec: Long = 180): Uri? {
        val latch = CountDownLatch(1)
        projectTreePickLatch = latch
        projectTreePickUri = null
        runOnUiThread {
            try {
                projectTreePickLauncher.launch(null)
            } catch (e: Throwable) {
                projectTreePickUri = null
                latch.countDown()
                projectTreePickLatch = null
            }
        }
        latch.await(timeoutSec, TimeUnit.SECONDS)
        return projectTreePickUri
    }

    internal val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback
            filePathCallback = null
            val expectCamera = fileChooserExpectCamera
            fileChooserExpectCamera = false
            if (callback == null) {
                cameraOutputUri = null
                return@registerForActivityResult
            }
            val uris = urisFromChooserResult(result)
            if (uris != null && uris.isNotEmpty()) {
                cameraOutputUri = null
                callback.onReceiveValue(uris)
                return@registerForActivityResult
            }
            val cameraUri = cameraOutputUri
            cameraOutputUri = null
            // Album / GET_CONTENT must never fall back to an empty capture file URI.
            if (expectCamera && result.resultCode == RESULT_OK && cameraUri != null) {
                callback.onReceiveValue(arrayOf(cameraUri))
            } else {
                callback.onReceiveValue(null)
            }
        }

    private fun deliverFileChooserUris(uris: Array<Uri>?) {
        val callback = filePathCallback
        filePathCallback = null
        cameraOutputUri = null
        fileChooserExpectCamera = false
        callback?.onReceiveValue(uris)
    }

    private fun deliverTransferPickedUris(uris: List<Uri>) {
        val cb = transferPickFilesCallback
        transferPickFilesCallback = null
        cb?.invoke(uris)
    }

    private fun launchShareFilePicker(source: String, onDone: (List<Uri>) -> Unit) {
        transferPickFilesCallback = onDone
        if (source == "album" &&
            ActivityResultContracts.PickVisualMedia.isPhotoPickerAvailable(this)
        ) {
            transferPickAlbumLauncher.launch(
                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo),
            )
            return
        }
        transferPickDocumentsLauncher.launch(
            if (source == "album") arrayOf("image/*", "video/*") else arrayOf("*/*"),
        )
    }

    /** Prefer FileChooserParams.parseResult; OEM galleries often need clipData / data. */
    private fun urisFromChooserResult(result: ActivityResult): Array<Uri>? {
        val parsed =
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        if (parsed != null && parsed.isNotEmpty()) return parsed
        if (result.resultCode != RESULT_OK) return null
        val data = result.data ?: return null
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            val list = ArrayList<Uri>(clip.itemCount)
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { list.add(it) }
            }
            if (list.isNotEmpty()) return list.toTypedArray()
        }
        data.data?.let { return arrayOf(it) }
        return null
    }

    /**
     * Opaque token injected only into the top-level SPA document.
     * Sandbox iframes (no allow-same-origin) cannot read it; required for
     * privileged [SepzokAndroid.gatewayRpc] (everything except health).
     */
    private val hostBridgeToken: String = GatewayStore.randomHex(32)
    private val sensorCapture = SensorCaptureAccept(hostBridgeToken)

    internal fun validHostBridgeToken(presented: String?): Boolean =
        HostBridgeToken.accepted(hostBridgeToken, presented)

    internal fun hostBridgeTokenValue(): String = hostBridgeToken

    /** Main WebView top frame URL (host SPA). Payment overlay URL is separate. */
    @Volatile
    private var hostMainFrameUrl: String = ""

    /** Pricing layer URL; null while the layer is closed. Pay methods key off its origin. */
    internal fun pricingFrameUrl(): String? = PricingOverlay.currentUrl()

    internal fun openPricingOverlay(url: String): Boolean = PricingOverlay.open(this, url)

    internal fun closePricingOverlay(): Boolean = PricingOverlay.close(this)

    /** Pending payload for SPA import (text, URL, or full package JSON). */
    @Volatile
    private var pendingSharePayload: String? = null

    /** Last system-bar / IME insets in raw px; re-injected after each page load. */
    private var lastInsetTopPx = 0
    private var lastInsetRightPx = 0
    private var lastInsetBottomPx = 0
    private var lastInsetLeftPx = 0
    private var lastImeBottomPx = 0

    /** WebView height in raw px. innerHeight can sit short of the system bars. */
    private var lastLayoutHeightPx = 0

    /** Document-start copy of the inset script, so the next load has --safe-* before first paint. */
    private var insetDocumentStart: ScriptHandler? = null
    private var insetDocumentStartKey: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        NativeCrashLog.install(applicationContext)
        // Before super: one edge-to-edge path. Transparent bars; SPA paints --safe-*.
        // Do not leave Android's contrast/title scrim on the same strip.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }

        PeerNativeHooks.pickFiles = { source, onDone ->
            launchShareFilePicker(source, onDone)
        }
        HostCameraBridge.ready = { cameraCaptureReady() }
        HostCameraBridge.available = { cameraCaptureReady() && cameraCapture.isAvailable() }
        HostCameraBridge.rpc = { method, body ->
            if (!cameraCaptureReady()) null else cameraCapture.rpc(method, body ?: "{}")
        }
        UpdateBridge.activity = this
        UpdateBridge.emit = { json -> pushAppUpdateEventToDocument(JSONObject(json)) }
        UpdateBridge.markInstallerLaunched = { host ->
            HostStartNavigation.markInstallerLaunched(host)
        }
        PackBridge.activity = this
        applyPlayerTaskDescription()
        AlertBridge.hostResumed = alertHostResumed
        AlertBridge.deliverToPage = alertPageDelivery
        sensorCapture.install()
        taskKeepAlive = TaskKeepAliveCore(applicationContext)
        val pocketApp = application as PocketApp
        cameraCapture = app.sepzok.runtime.camera.CameraCaptureCore(applicationContext)
        val llmRuntime = LlmRuntimeBridge.runtime
        StudioAgentCore.init(applicationContext, taskKeepAlive, llmRuntime) { event ->
            pushStudioAgentEventToDocument(event)
        }
        OcrBridge.requestPick = { source ->
            runOnUiThread { launchOcrPicker(source) }
        }
        VideoRuntimeBridge.runtime?.onNeedPick = { _, _ ->
            runOnUiThread { launchVideoPicker() }
        }
        DetectBridge.requestPick = { source ->
            runOnUiThread { launchDetectPicker(source) }
        }
        gateway = pocketApp.gateway
        pocketApp.openLlmImportPicker = {
            runOnUiThread {
                llmImportLauncher.launch(arrayOf("*/*"))
            }
            true
        }
        pocketApp.addSpeechListener(speechNativeListener)
        SpeechCaptureBridge.addChunkListener(speechRecordChunkListener)
        pocketApp.addLlmListener(llmNativeListener)
        pocketApp.addImageListener(imageNativeListener)
        pocketApp.addOcrListener(ocrNativeListener)
        pocketApp.addVideoListener(videoNativeListener)
        pocketApp.addDetectListener(detectNativeListener)
        pocketApp.addDecisionListener(decisionNativeListener)
        pocketApp.addCapabilityStreamListener(capabilityStreamListener)
        llmRuntime?.ensureLegacyCatalogMigrated()
        llmRuntime?.maybeWarmFromInstalled()
        webView = WebView(this)
        // Host SPA owns scroll. Never rubber-band, pinch-zoom, or leave a stuck offset.
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isVerticalScrollBarEnabled = false
        webView.isHorizontalScrollBarEnabled = false
        webView.setOnScrollChangeListener { v, scrollX, scrollY, _, _ ->
            if (scrollX != 0 || scrollY != 0) v.scrollTo(0, 0)
        }
        StudioLivePreview.attach(this, webView)
        HostWindowFill.apply(
            this,
            webView,
            ContextCompat.getColor(this, R.color.host_cold_start_bg),
        )
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        // System bars + IME are applied via CSS variables on the document (not WebView padding).
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, windowInsets ->
            val bars = hostWindowBarInsets(windowInsets)
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(0, 0, 0, 0)
            applyInsetsToDocument(
                topPx = bars.top,
                rightPx = bars.right,
                bottomPx = bars.bottom,
                leftPx = bars.left,
                imeBottomPx = ime.bottom,
            )
            WindowInsetsCompat.CONSUMED
        }
        webView.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            if (v.height <= 0 || v.height == lastLayoutHeightPx) return@addOnLayoutChangeListener
            injectCachedInsets(v as WebView)
        }
        attachHostContent()
        ViewCompat.requestApplyInsets(webView)
        // Sync early if root insets are already available (reduces first-frame overlap).
        ViewCompat.getRootWindowInsets(webView)?.let { rootInsets ->
            val bars = hostWindowBarInsets(rootInsets)
            val ime = rootInsets.getInsets(WindowInsetsCompat.Type.ime())
            applyInsetsToDocument(
                topPx = bars.top,
                rightPx = bars.right,
                bottomPx = bars.bottom,
                leftPx = bars.left,
                imeBottomPx = ime.bottom,
            )
        }

        val assetsHandler = WebViewAssetLoader.AssetsPathHandler(this)
        val assetLoaderBuilder =
            WebViewAssetLoader.Builder()
                .setDomain(ASSET_DOMAIN)
        if (BuildConfig.PLAYER) {
            assetLoaderBuilder.addPathHandler(
                "/",
                PlayerIndexAssetHandler(this, assetsHandler),
            )
        } else {
            assetLoaderBuilder.addPathHandler("/", assetsHandler)
        }

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode =
                when (HostPageMixedContent.mode(EditionCaps.cleartextHttp())) {
                    HostPageMixedContentMode.ALLOW -> WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                    HostPageMixedContentMode.BLOCK -> WebSettings.MIXED_CONTENT_NEVER_ALLOW
                }
            allowFileAccess = false
            // Needed so <input type=file> / capture can read content:// URIs.
            allowContentAccess = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }

        LocationBridge.requestPermissions = locationPermissionRequest
        AssetKitBridge.bindPage(this) { raw ->
            pushAssetKitEventToDocument(JSONObject(raw))
        }
        pocketBridge =
            PocketBridge(
                this,
                gateway,
                taskKeepAlive,
            )
        for ((prefix, handler) in PageAssetRoutes.entries()) {
            assetLoaderBuilder.addPathHandler(
                prefix,
                WebViewAssetLoader.PathHandler { path ->
                    val asset = handler(path) ?: return@PathHandler null
                    WebResourceResponse(asset.mime, null, asset.stream)
                },
            )
        }
        assetLoaderBuilder.addInstalledAssetKits(filesDir)
        val assetLoader = assetLoaderBuilder.build()
        webView.addJavascriptInterface(pocketBridge!!, "SepzokAndroid")

        webView.webChromeClient = hostWebChromeClient(geolocation = true)

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest,
            ): WebResourceResponse? =
                HostCrashGuard.guardIntercept(
                    context = applicationContext,
                    surface = "main_webview",
                    url = request.url?.toString(),
                    fallback = { null },
                ) {
                    val local = assetLoader.shouldInterceptRequest(request.url)
                    if (local != null) return@guardIntercept local
                    val href = request.url.toString()
                    if (NetworkAudit.shouldBlock(href)) {
                        NetworkAudit.record(request.method ?: "GET", href, true)
                        return@guardIntercept NetworkAudit.blockedResponse()
                    }
                    null
                }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                noteTopFrameUrl(url)
                injectCachedInsets(view)
                injectNativeGatewaySession(view)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                noteTopFrameUrl(url)
                if (view != null) {
                    dispatchPageScript(
                        "document.documentElement?.classList.add('android-shell')",
                        view,
                    )
                }
                injectCachedInsets(view)
                injectNativeGatewaySession(view)
            }

            override fun onRenderProcessGone(
                view: WebView?,
                detail: RenderProcessGoneDetail?,
            ): Boolean {
                val didCrash = if (Build.VERSION.SDK_INT >= 26) detail?.didCrash() == true else true
                NativeCrashLog.write(
                    applicationContext,
                    kind = "webview_renderer",
                    message = if (didCrash) "WebView renderer crashed" else "WebView renderer killed",
                    extra = JSONObject().put("didCrash", didCrash),
                )
                runOnUiThread { recreate() }
                return true
            }
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (PricingOverlay.handleBack(this@MainActivity)) {
                        return
                    }
                    if (StudioLivePreview.isShowing()) {
                        StudioLivePreview.hide()
                        return
                    }
                    if (backPending) {
                        android.util.Log.w("PocketBack", "back already pending")
                        return
                    }
                    backPending = true
                    val token = ++backGen
                    val t0 = SystemClock.uptimeMillis()
                    val timeout =
                        Runnable {
                            if (!backPending || token != backGen) return@Runnable
                            val waitMs = SystemClock.uptimeMillis() - t0
                            NativeCrashLog.writeIfAbsent(
                                applicationContext,
                                kind = "back_timeout",
                                message = "返回键等待页面无响应 ${waitMs}ms",
                                extra = JSONObject().put("waitMs", waitMs),
                            )
                            android.util.Log.w("PocketBack", "js back timeout waitMs=$waitMs")
                        }
                    val force =
                        Runnable {
                            if (!backPending || token != backGen) return@Runnable
                            backGen++
                            backPending = false
                            val waitMs = SystemClock.uptimeMillis() - t0
                            android.util.Log.w("PocketBack", "js back force home waitMs=$waitMs")
                            returnToHostHome()
                        }
                    backHandler.postDelayed(timeout, 500)
                    backHandler.postDelayed(force, 2000)
                    // Live __sepzokHandleBack only. Missing / throw / 'home' reload
                    // host home. 'exit' leaves the task. Never finish from
                    // stale __sepzokLastBack.view or WebView.goBack().
                    dispatchPageScript(
                        "(function(){try{var h=window.__sepzokHandleBack;if(typeof h!=='function')return 'home';var r=h();if(r===true||r==='1')return '1';if(r===false||r==='exit')return 'exit';return 'home';}catch(e){return 'home';}})()",
                    ) { result ->
                        runOnUiThread {
                            if (token != backGen) return@runOnUiThread
                            backPending = false
                            backHandler.removeCallbacks(timeout)
                            backHandler.removeCallbacks(force)
                            val waitMs = SystemClock.uptimeMillis() - t0
                            val raw = result?.trim('"') ?: "home"
                            val handled = raw == "1" || raw == "true"
                            val finishHome = raw == "exit"
                            val hist = webView.copyBackForwardList()
                            android.util.Log.i(
                                "PocketBack",
                                "jsHandled=$handled finishHome=$finishHome raw=$result waitMs=$waitMs canGoBack=${webView.canGoBack()} nativeHist=${hist.size} nativeIndex=${hist.currentIndex}",
                            )
                            dispatchPageScript("window.__sepzokBackWaitMs=$waitMs")
                            dispatchPageScript(
                                "(function(){try{return JSON.stringify(window.__sepzokLastBack||null)}catch(e){return 'null';}})()",
                            ) { dump ->
                                android.util.Log.i("PocketBack", "lastBack=$dump")
                            }
                            if (handled) return@runOnUiThread
                            if (finishHome) {
                                finish()
                                return@runOnUiThread
                            }
                            returnToHostHome()
                        }
                    }
                }
            },
        )

        captureIncomingShare(intent)
        loadStartUrl(intent)
        PricingOverlay.handleReturnIntent(this, intent)
        PluginRegistry.dispatchHostReady(object : HostContext {
            override val appContext: Context = applicationContext
            override val devBuild: Boolean = BuildConfig.DEV_BUILD
            override fun activitySession(): HostActivitySession = hostActivitySession
            override fun editionOn(capabilityId: String): Boolean =
                app.sepzok.runtime.edition.shippingEditionOn(capabilityId)
        })
        registerScreenshotFeedback()
        bindTaskKeepAliveWebView()
    }

    private val keepAliveLeaseListener: (Int) -> Unit = { count ->
        runOnUiThread { applyTaskKeepAliveWebViewPolicy(count) }
    }

    private val keepAliveResumeListener: () -> Unit = {
        runOnUiThread { resumeWebViewForKeepAlive() }
    }

    private fun bindTaskKeepAliveWebView() {
        TaskKeepAliveCore.setLeaseCountListener(keepAliveLeaseListener)
        TaskKeepAliveCore.setWebViewResumeListener(keepAliveResumeListener)
        applyTaskKeepAliveWebViewPolicy(
            if (TaskKeepAliveCore.hasActiveLeases()) 1 else 0,
        )
    }

    private fun resumeWebViewForKeepAlive() {
        if (isDestroyed) return
        if (!::webView.isInitialized) return
        webView.onResume()
        webView.resumeTimers()
    }

    private fun applyTaskKeepAliveWebViewPolicy(leaseCount: Int) {
        if (isDestroyed) return
        if (!::webView.isInitialized) return
        if (KeepAliveWebViewPolicy.shouldResumeTimersOnPause(leaseCount)) {
            resumeWebViewForKeepAlive()
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        webView.setRendererPriorityPolicy(
            WebView.RENDERER_PRIORITY_IMPORTANT,
            KeepAliveWebViewPolicy.waivedWhenNotVisible(leaseCount),
        )
    }

    override fun onResume() {
        super.onResume()
        resumedActivity = this
        NativeCrashLog.noteLifecycle(applicationContext, "resume")
        startAnrWatch()
        resumeListeners.toList().forEach { it() }
        resumeWebViewForKeepAlive()
        AccountBridge.takeFusionResult()?.let { json ->
            if (!isFinishing && !isDestroyed && ::webView.isInitialized) {
                dispatchPageEvent("sepzok-fusion-auth", json)
            }
        }
        pokeHostViewportAfterResume()
        pushSystemColorSchemeToDocument()
        if (hostLastFrameEligible) {
            armForegroundLastFrameCapture()
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        // Focus leaves before onPause; the WebView is still painted here.
        if (!hasFocus) {
            captureLastFrameIfNeeded(urgent = true)
        }
    }

    override fun onPause() {
        disarmForegroundLastFrameCapture()
        captureLastFrameIfNeeded(urgent = true)
        NativeCrashLog.noteLifecycle(applicationContext, "pause")
        NetworkAudit.flush()
        stopAnrWatch()
        if (resumedActivity === this) {
            resumedActivity = null
        }
        MemoryRuntimeBridge.runtime?.onAppBackgrounded()
        if (
            KeepAliveWebViewPolicy.shouldResumeTimersOnPause(
                if (TaskKeepAliveCore.hasActiveLeases()) 1 else 0,
            )
        ) {
            resumeWebViewForKeepAlive()
        }
        super.onPause()
    }

    override fun onStop() {
        if (
            KeepAliveWebViewPolicy.shouldResumeTimersOnPause(
                if (TaskKeepAliveCore.hasActiveLeases()) 1 else 0,
            )
        ) {
            resumeWebViewForKeepAlive()
        }
        super.onStop()
    }

    private fun armForegroundLastFrameCapture() {
        lastFrameHandler.removeCallbacks(foregroundLastFrameCapture)
        lastFrameHandler.postDelayed(
            foregroundLastFrameCapture,
            HostColdStartPolicy.FOREGROUND_CAPTURE_MIN_INTERVAL_MS,
        )
    }

    private fun disarmForegroundLastFrameCapture() {
        lastFrameHandler.removeCallbacks(foregroundLastFrameCapture)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        MemoryRuntimeBridge.runtime?.onTrimMemory(level)
        StudioAgentCore.onTrimMemory(level)
    }

    /**
     * Status + nav + cutout. Caption is already in [WindowInsetsCompat.Type.systemBars].
     * WebView CSS px must use devicePixelRatio, not [Resources.displayMetrics].density.
     */
    private fun hostWindowBarInsets(windowInsets: WindowInsetsCompat) =
        windowInsets.getInsets(
            WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
        )

    /**
     * Push WindowInsets into CSS variables (WebView CSS px via devicePixelRatio).
     * Single source for android-shell safe-area + IME; WebView padding stays 0.
     */
    private fun applyInsetsToDocument(
        topPx: Int,
        rightPx: Int,
        bottomPx: Int,
        leftPx: Int,
        imeBottomPx: Int,
    ) {
        lastInsetTopPx = topPx
        lastInsetRightPx = rightPx
        lastInsetBottomPx = bottomPx
        lastInsetLeftPx = leftPx
        lastImeBottomPx = imeBottomPx
        if (::webView.isInitialized) {
            injectCachedInsets(webView)
        }
    }

    internal fun injectCachedInsets(view: WebView?) {
        if (view == null) return
        if (view.height > 0) lastLayoutHeightPx = view.height
        val keyboardOpen = if (lastImeBottomPx > lastInsetBottomPx) "true" else "false"
        val script = insetInjectionScript(keyboardOpen)
        syncDocumentStartInsets(view, script)
        dispatchPageScript(script, view)
    }

    /**
     * Same script for the live document and for the next navigation.
     * Main frame only: sandbox iframes must not receive the full host inset.
     */
    private fun insetInjectionScript(keyboardOpen: String): String =
        """
        (function applyInsets(){
          try { if (window.top !== window) return; } catch (e) { return; }
          // Document-start can precede <html>. A newer inset dispatch supersedes this one.
          var pending = window.__sepzokPendingInsets;
          if (pending) {
            pending.disconnect();
            delete window.__sepzokPendingInsets;
          }
          var r = document.documentElement;
          if (!r) {
            var observer = new MutationObserver(function() {
              if (!document.documentElement || window.__sepzokPendingInsets !== observer) return;
              applyInsets();
            });
            window.__sepzokPendingInsets = observer;
            observer.observe(document, { childList: true });
            return;
          }
          var dpr = window.devicePixelRatio || 1;
          if (dpr < 0.01) dpr = 1;
          function cssPx(raw) { return (Number(raw) / dpr) + 'px'; }
          r.classList.add('android-shell');
          r.style.setProperty('--android-inset-top', cssPx($lastInsetTopPx));
          r.style.setProperty('--android-inset-right', cssPx($lastInsetRightPx));
          r.style.setProperty('--android-inset-bottom', cssPx($lastInsetBottomPx));
          r.style.setProperty('--android-inset-left', cssPx($lastInsetLeftPx));
          r.style.setProperty('--safe-top', cssPx($lastInsetTopPx));
          r.style.setProperty('--safe-right', cssPx($lastInsetRightPx));
          r.style.setProperty('--safe-bottom', cssPx($lastInsetBottomPx));
          r.style.setProperty('--safe-left', cssPx($lastInsetLeftPx));
          r.style.setProperty('--android-ime-bottom', cssPx($lastImeBottomPx));
          r.style.setProperty('--keyboard-inset', '0px');
          var layoutRaw = $lastLayoutHeightPx;
          if (layoutRaw > 0) {
            var layoutCss = cssPx(layoutRaw);
            r.style.setProperty('--android-layout-height', layoutCss);
            r.style.setProperty('--vvh', layoutCss);
          }
          r.classList.toggle('keyboard-open', $keyboardOpen);
          try { window.dispatchEvent(new Event('sepzok-android-layout')); } catch (e) {}
        })();
        """.trimIndent()

    /** Re-register when inset values change. Older WebViews keep onPageStarted injection. */
    private fun syncDocumentStartInsets(view: WebView, script: String) {
        if (insetDocumentStartKey == DOCUMENT_START_UNAVAILABLE) return
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            insetDocumentStartKey = DOCUMENT_START_UNAVAILABLE
            return
        }
        if (script == insetDocumentStartKey) return
        try {
            insetDocumentStart?.remove()
            insetDocumentStart = null
            insetDocumentStart =
                WebViewCompat.addDocumentStartJavaScript(view, script, setOf("*"))
            insetDocumentStartKey = script
        } catch (_: RuntimeException) {
            insetDocumentStart = null
            insetDocumentStartKey = DOCUMENT_START_UNAVAILABLE
        }
    }

    private fun attachHostContent() {
        val root = FrameLayout(this)
        root.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
        val overlay =
            ImageView(this).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                visibility = View.GONE
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
        lastFrameView = overlay
        root.addView(
            overlay,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
        setContentView(root)
        PricingOverlay.attach(this, root)
        maybeShowLastFrame(intent)
    }

    private fun maybeShowLastFrame(start: Intent?) {
        if (
            !HostColdStartPolicy.shouldShowLastFrame(
                hasFrame = HostLastFrameStore.hasFrame(this),
                hasOpenParam = extractOpenParam(start) != null,
                hasSharePayload = pendingSharePayload != null,
                action = start?.action,
                frameAgeMs = HostLastFrameStore.ageMs(this),
            )
        ) {
            return
        }
        val bitmap = HostLastFrameStore.decode(this) ?: return
        if (!isUsableLastFrame(bitmap)) {
            bitmap.recycle()
            HostLastFrameStore.file(this).delete()
            return
        }
        val overlay = lastFrameView ?: return
        overlay.setImageBitmap(bitmap)
        overlay.visibility = View.VISIBLE
        lastFrameHandler.removeCallbacks(lastFrameTimeout)
        lastFrameHandler.postDelayed(lastFrameTimeout, HostColdStartPolicy.DISMISS_TIMEOUT_MS)
    }

    internal fun dismissLastFrame() {
        lastFrameHandler.removeCallbacks(lastFrameTimeout)
        val overlay = lastFrameView ?: return
        overlay.visibility = View.GONE
        overlay.setImageDrawable(null)
    }

    private fun pokeHostViewportAfterResume() {
        if (isDestroyed) return
        if (!::webView.isInitialized) return
        webView.invalidate()
        injectCachedInsets(webView)
        dispatchPageScript(
            """
            (function(){
              try {
                var apply = window.__sepzokApplyHostViewport;
                if (typeof apply === 'function') apply('resume');
              } catch (e) {}
            })();
            """.trimIndent(),
        )
    }

    internal fun applyHostLastFrameEligible(eligible: Boolean) {
        val was = hostLastFrameEligible
        hostLastFrameEligible = eligible
        if (eligible) {
            if (!was) armForegroundLastFrameCapture()
        } else {
            disarmForegroundLastFrameCapture()
        }
    }

    private fun captureLastFrameIfNeeded(urgent: Boolean = true) {
        val now = SystemClock.uptimeMillis()
        if (
            !HostColdStartPolicy.shouldAttemptCapture(
                isFinishing = isFinishing,
                overlayVisible = lastFrameView?.visibility == View.VISIBLE,
                onHomeSurface = hostLastFrameEligible,
                nowMs = now,
                lastAttemptAtMs = lastFrameCaptureAttemptAtMs,
                urgent = urgent,
            )
        ) {
            return
        }
        if (!::webView.isInitialized) return
        val view = webView
        val w = view.width
        val h = view.height
        if (w <= 0 || h <= 0) return
        lastFrameCaptureAttemptAtMs = now
        val (destW, destH) = MainActivityCapture.captureDestSize(w, h)
        if (Build.VERSION.SDK_INT >= 26) {
            val loc = IntArray(2)
            view.getLocationInWindow(loc)
            val src = Rect(loc[0], loc[1], loc[0] + w, loc[1] + h)
            val bitmap =
                try {
                    Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                } catch (_: Exception) {
                    return
                }
            try {
                PixelCopy.request(
                    window,
                    src,
                    bitmap,
                    { result ->
                        if (result == PixelCopy.SUCCESS && isUsableLastFrame(bitmap)) {
                            persistLastFrame(bitmap)
                        } else {
                            bitmap.recycle()
                        }
                    },
                    lastFrameHandler,
                )
            } catch (_: Exception) {
                bitmap.recycle()
            }
            return
        }
        val bitmap =
            try {
                Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
            } catch (_: Exception) {
                return
            }
        try {
            val canvas = Canvas(bitmap)
            if (destW != w || destH != h) {
                canvas.scale(destW.toFloat() / w, destH.toFloat() / h)
            }
            view.draw(canvas)
        } catch (_: Exception) {
            bitmap.recycle()
            return
        }
        if (!isUsableLastFrame(bitmap)) {
            bitmap.recycle()
            return
        }
        persistLastFrame(bitmap)
    }

    private fun isUsableLastFrame(bitmap: Bitmap): Boolean {
        val w = bitmap.width
        val h = bitmap.height
        if (w < 8 || h < 8) return false
        val xs = intArrayOf(w / 6, w / 2, (w * 5) / 6)
        val ys = intArrayOf(h / 6, h / 2, (h * 5) / 6)
        var near = 0
        var n = 0
        for (y in ys) {
            for (x in xs) {
                n += 1
                if (HostColdStartPolicy.isNearColdStartFill(bitmap.getPixel(x, y))) {
                    near += 1
                }
            }
        }
        return HostColdStartPolicy.isUsableLastFrame(w, h, n, near)
    }

    private fun persistLastFrame(bitmap: Bitmap) {
        val app = applicationContext
        Thread {
            HostLastFrameStore.write(app, bitmap)
            bitmap.recycle()
        }.start()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        captureIncomingShare(intent)
        if (PricingOverlay.handleReturnIntent(this, intent)) return
        if (
            ::webView.isInitialized &&
            HostStartNavigation.shouldReloadWebView(
                action = intent.action,
                hasOpenParam = extractOpenParam(intent) != null,
                hasSharePayload = pendingSharePayload != null,
            )
        ) {
            loadStartUrl(intent)
        }
    }

    private fun loadStartUrl(intent: Intent?) {
        webView.loadUrl(buildStartUrl(intent))
    }

    /** Bare host home. Do not reuse buildStartUrl(intent) (open=/share=). */
    private fun hostHomeUrl(): String = "https://$ASSET_DOMAIN/index.html?home=1"

    private fun returnToHostHome() {
        if (BuildConfig.PLAYER) return
        webView.loadUrl(hostHomeUrl())
    }

    private fun buildStartUrl(intent: Intent?): String {
        val open = extractOpenParam(intent)
        if (open != null) {
            return "https://$ASSET_DOMAIN/index.html?open=${Uri.encode(open)}"
        }
        if (pendingSharePayload != null) {
            return "https://$ASSET_DOMAIN/index.html?share=1"
        }
        if (
            !BuildConfig.PLAYER &&
            HostStartNavigation.consumeForceHomeAfterUpdate(this)
        ) {
            return "https://$ASSET_DOMAIN/index.html?home=1"
        }
        return "https://$ASSET_DOMAIN/index.html"
    }

    private fun extractOpenParam(intent: Intent?): String? {
        if (intent == null) return null
        intent.data?.getQueryParameter("open")?.trim()?.takeIf { it.isNotEmpty() }?.let { return it }
        intent.getStringExtra(EXTRA_OPEN)?.trim()?.takeIf { it.isNotEmpty() }?.let { return it }
        return null
    }

    private fun captureIncomingShare(intent: Intent?) {
        if (intent == null) return
        if (intent.action == Intent.ACTION_VIEW && isBillingReturnUri(intent.data, packageName)) {
            pendingSharePayload = null
            return
        }
        MainActivitySharePayload.maybeCaptureLlmImport(intent)
        when (intent.action) {
            Intent.ACTION_SEND -> {
                pendingSharePayload = MainActivitySharePayload.buildSendPayload(this, intent)
            }
            Intent.ACTION_VIEW -> {
                val data = intent.data
                // Deep-link open= is handled via URL params, not share payload.
                if (data?.getQueryParameter("open")?.isNotBlank() == true) {
                    pendingSharePayload = null
                    return
                }
                if (data != null) {
                    val text = MainActivitySharePayload.readUriText(this, data)
                    pendingSharePayload = when {
                        text == null -> null
                        text == SHARE_TOO_LARGE_MARKER ->
                            MainActivitySharePayload.shareErrorJson("too_large")
                        text == SHARE_READ_ERROR_MARKER ->
                            MainActivitySharePayload.shareErrorJson("read_error")
                        else -> MainActivitySharePayload.buildShareJson(
                            mimeType = intent.type?.takeIf { it.isNotBlank() } ?: "application/json",
                            text = text,
                            url = ShareText.httpUrl(text),
                            imageMime = null,
                            imageBase64 = null,
                            imageName = null,
                        )
                    }
                } else {
                    pendingSharePayload = null
                }
            }
            else -> {
                // Launcher / other — drop stale share so it cannot resurrect on next load.
                pendingSharePayload = null
            }
        }
    }

    fun consumeSharePayload(): String {
        val payload = pendingSharePayload
        pendingSharePayload = null
        return payload ?: ""
    }

    private fun noteTopFrameUrl(url: String?) {
        val next = url?.trim().orEmpty()
        if (next.isNotEmpty()) hostMainFrameUrl = next
    }

    private fun pushSystemColorSchemeToDocument() {
        val detail = JSONObject().put("colorScheme", systemColorSchemeValue())
        dispatchPageEvent("sepzap-system-color-scheme", detail.toString())
    }

    private fun injectNativeGatewaySession(view: WebView?) {
        if (view == null) return
        if (!HostBridgePageGate.allowSecretInject(hostMainFrameUrl)) return
        val secretJson = JSONObject.quote(gateway.hostSessionSecret())
        val baseJson = JSONObject.quote(GatewayCore.NATIVE_BASE_URL)
        val tokenJson = JSONObject.quote(hostBridgeToken)
        val script =
            """
            (function(){
              window.__sepzokHostBridgeToken = $tokenJson;
              window.__sepzokDistribution = ${JSONObject.quote(BuildConfig.DISTRIBUTION)};
              window.__sepzokRegion = ${JSONObject.quote(BuildConfig.EDITION_REGION)};
              window.__sepzokShipping = {
                profileId: ${JSONObject.quote(BuildConfig.EDITION_ID)},
                region: ${JSONObject.quote(BuildConfig.EDITION_REGION)},
                legalPack: ${JSONObject.quote(BuildConfig.EDITION_LEGAL_PACK)}
              };
              try {
                var key = 'sepzok.gateway.v1';
                var cur = {};
                try { cur = JSON.parse(localStorage.getItem(key) || localStorage.getItem('zaoget.gateway.v1') || localStorage.getItem('pocket.gateway.v1') || '{}') || {}; } catch (e) { cur = {}; }
                cur.baseUrl = $baseJson;
                cur.hostSessionSecret = $secretJson;
                localStorage.setItem(key, JSON.stringify(cur));
                document.documentElement.setAttribute('data-sepzok-native-gateway', '1');
                try { window.dispatchEvent(new Event('sepzok-gateway-changed')); } catch (e2) {}
              } catch (e) {}
            })();
            """.trimIndent()
        dispatchPageScript(script, view)
    }

    /** One page-event channel. Callers keep their event names; the script is written once. */
    internal fun dispatchPageEvent(eventName: String, detailJson: String) {
        if (!::webView.isInitialized) return
        check(eventName.matches(Regex("^[a-z0-9-]+$"))) { "page event name" }
        val quoted = JSONObject.quote(detailJson)
        val script =
            """
            (function(){
              try {
                var detail = JSON.parse($quoted);
                window.dispatchEvent(new CustomEvent('$eventName', { detail: detail }));
              } catch (e) {}
            })();
            """.trimIndent()
        dispatchPageScript(script)
    }

    /** Every host-page script leaves through this function, including [dispatchPageEvent]. */
    internal fun dispatchPageScript(
        script: String,
        target: WebView? = null,
        result: ((String) -> Unit)? = null,
    ) {
        val view = target ?: if (::webView.isInitialized) webView else return
        runOnUiThread {
            view.evaluateJavascript(script) { value ->
                result?.invoke(value ?: "")
            }
        }
    }

    private fun launchOcrPicker(source: String) {
        if (source == "camera") {
            val dir = File(cacheDir, "camera").apply { mkdirs() }
            val photo = File(dir, "ocr_${System.currentTimeMillis()}.jpg")
            val uri =
                FileProvider.getUriForFile(
                    this,
                    "${applicationContext.packageName}.fileprovider",
                    photo,
                )
            ocrCameraOutputUri = uri
            ocrCameraLauncher.launch(uri)
            return
        }
        ocrAlbumLauncher.launch(
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
        )
    }

    private fun launchVideoPicker() {
        videoAlbumLauncher.launch(
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.VideoOnly),
        )
    }

    private fun launchDetectPicker(source: String) {
        if (source == "camera") {
            val dir = File(cacheDir, "camera").apply { mkdirs() }
            val photo = File(dir, "detect_${System.currentTimeMillis()}.jpg")
            val uri =
                FileProvider.getUriForFile(
                    this,
                    "${applicationContext.packageName}.fileprovider",
                    photo,
                )
            detectCameraOutputUri = uri
            detectCameraLauncher.launch(uri)
            return
        }
        detectAlbumLauncher.launch(
            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
        )
    }

    /**
     * Queue a runtime permission dialog. Continuations run on the UI thread after the result.
     * Empty [permissions] invokes [onResult] immediately with an empty map.
     */
    internal fun requestRuntimePermissions(
        permissions: Array<String>,
        onResult: (Map<String, Boolean>) -> Unit,
    ) {
        runtimePermissionGate.request(permissions, onResult)
    }

    fun bindPreviewOverlayChrome(overlay: WebView) {
        overlay.webChromeClient = hostWebChromeClient(geolocation = false)
    }

    private fun hostWebChromeClient(geolocation: Boolean): WebChromeClient {
        return object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                runOnUiThread { handleWebPermissionRequest(request) }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?,
            ) {
                if (!geolocation) {
                    callback?.invoke(origin, false, false)
                    return
                }
                if (origin == null || callback == null) return
                runOnUiThread { handleGeolocationPrompt(origin, callback) }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?,
            ): Boolean {
                if (filePathCallback == null) return false
                runOnUiThread {
                    HostFileChooser.open(this@MainActivity, filePathCallback, fileChooserParams)
                }
                return true
            }
        }
    }

    private fun handleWebPermissionRequest(request: PermissionRequest) {
        val resources = request.resources ?: emptyArray()
        val groups = HostPermissions.groupsForWebResources(resources)
        if (groups.isEmpty()) {
            // e.g. protected media id — grant if no OS dangerous permission needed
            request.grant(resources)
            return
        }
        if (groups.any { !HostPermissions.groupDeclaredInPackage(hostActivitySession, it) }) {
            request.deny()
            return
        }
        val missing =
            groups
                .flatMap { HostPermissions.missingRuntime(hostActivitySession, it).asList() }
                .distinct()
                .toTypedArray()
        if (missing.isEmpty()) {
            request.grant(resources)
            return
        }
        requestRuntimePermissions(missing) { _ ->
            val ok = groups.all { HostPermissions.isGroupGranted(hostActivitySession, it) }
            if (ok) request.grant(resources) else request.deny()
        }
    }

    private val locationPermissionRequest: (Array<String>, (Boolean) -> Unit) -> Unit =
        { permissions, done ->
            requestRuntimePermissions(permissions) { _ -> done(true) }
        }

    private fun handleGeolocationPrompt(
        origin: String,
        callback: GeolocationPermissions.Callback,
    ) {
        val prompt = LocationBridge.prompt
        if (prompt == null) {
            callback.invoke(origin, false, false)
            return
        }
        pendingGeoCallback?.invoke(pendingGeoOrigin, false, false)
        pendingGeoOrigin = origin
        pendingGeoCallback = callback
        prompt.invoke(origin) { granted ->
            runOnUiThread {
                if (pendingGeoOrigin != origin || pendingGeoCallback !== callback) return@runOnUiThread
                pendingGeoOrigin = null
                pendingGeoCallback = null
                callback.invoke(origin, granted, false)
            }
        }
    }

    override fun onDestroy() {
        disarmForegroundLastFrameCapture()
        lastFrameHandler.removeCallbacks(lastFrameTimeout)
        stopAnrWatch()
        TaskKeepAliveCore.clearLeaseCountListener(keepAliveLeaseListener)
        TaskKeepAliveCore.clearWebViewResumeListener(keepAliveResumeListener)
        StudioAgentCore.clearEventSink()
        StudioLivePreview.detach(this)
        PricingOverlay.detach(this)
        if (isFinishing) {
            NativeCrashLog.noteLifecycle(applicationContext, "destroy")
        }
        unregisterScreenshotFeedback()
        if (AlertBridge.hostResumed === alertHostResumed) AlertBridge.hostResumed = null
        if (AlertBridge.deliverToPage === alertPageDelivery) AlertBridge.deliverToPage = null
        sensorCapture.clear()
        PeerNativeHooks.shutdownAll()
        PageAssetRoutes.clear()
        if (LocationBridge.requestPermissions === locationPermissionRequest) {
            LocationBridge.requestPermissions = null
        }
        if (UpdateBridge.owner === this) {
            UpdateBridge.shutdown?.invoke()
            UpdateBridge.call = null
            UpdateBridge.shutdown = null
            UpdateBridge.owner = null
        }
        PackBridge.release(this)
        AssetKitBridge.releasePage(this)
        (application as? PocketApp)?.let { app ->
            app.openLlmImportPicker = null
            app.removeSpeechListener(speechNativeListener)
            SpeechCaptureBridge.removeChunkListener(speechRecordChunkListener)
            app.removeLlmListener(llmNativeListener)
            app.removeImageListener(imageNativeListener)
            app.removeOcrListener(ocrNativeListener)
            app.removeVideoListener(videoNativeListener)
            app.removeDetectListener(detectNativeListener)
            app.removeDecisionListener(decisionNativeListener)
            app.removeCapabilityStreamListener(capabilityStreamListener)
        }
        pocketBridge?.release()
        pocketBridge = null
        super.onDestroy()
    }

    private fun startAnrWatch() {
        lastUiBeatMs = SystemClock.uptimeMillis()
        anrWatchActive = true
        uiBeatHandler.removeCallbacks(uiBeat)
        uiBeatHandler.post(uiBeat)
        anrFuture?.cancel(false)
        anrFuture =
            anrExecutor.scheduleWithFixedDelay(
                {
                    if (!anrWatchActive) return@scheduleWithFixedDelay
                    val lag = SystemClock.uptimeMillis() - lastUiBeatMs
                    if (lag > 5000) {
                        NativeCrashLog.writeIfAbsent(
                            applicationContext,
                            kind = "anr_suspect",
                            message = "主线程无响应 ${lag}ms",
                            extra = JSONObject().put("lagMs", lag),
                        )
                    }
                },
                2,
                2,
                java.util.concurrent.TimeUnit.SECONDS,
            )
    }

    private fun stopAnrWatch() {
        anrWatchActive = false
        uiBeatHandler.removeCallbacks(uiBeat)
        anrFuture?.cancel(false)
        anrFuture = null
    }

    /**
     * Run [block] on the main thread without deadlocking when the WebView
     * bridge already invokes us on the UI thread (CountDownLatch + runOnUiThread
     * would hang until timeout and leave orientation unset → blank fullscreen).
     */
    internal fun runOnMainSync(block: () -> Unit): Boolean {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
            return true
        }
        val latch = CountDownLatch(1)
        var ok = false
        runOnUiThread {
            try {
                block()
                ok = true
            } finally {
                latch.countDown()
            }
        }
        return latch.await(2, TimeUnit.SECONDS) && ok
    }

    private fun registerScreenshotFeedback() {
        if (Build.VERSION.SDK_INT < 34) return
        MainActivityCapture.registerScreenshotFeedback(this)
    }

    private fun unregisterScreenshotFeedback() {
        if (Build.VERSION.SDK_INT < 34) return
        MainActivityCapture.unregisterScreenshotFeedback(this)
    }

    internal fun hostWebViewOrNull(): WebView? = if (::webView.isInitialized) webView else null

    fun captureVisibleJpegSync(): String {
        var dataUrl: String? = null
        val ok =
            runOnMainSync {
                if (::webView.isInitialized) {
                    dataUrl = MainActivityCapture.drawWebViewJpeg(this, webView)
                }
            }
        return JSONObject()
            .put("ok", ok && dataUrl != null)
            .put("dataUrl", dataUrl ?: JSONObject.NULL)
            .toString()
    }

    private fun applyPlayerTaskDescription() {
        if (!BuildConfig.PLAYER) return
        val name =
            try {
                assets.open("player/export-meta.json").use { input ->
                    JSONObject(String(input.readBytes(), Charsets.UTF_8)).optString("name").trim()
                }
            } catch (_: Throwable) {
                ""
            }
        val label = name.ifEmpty { getString(R.string.app_name).trim() }
        setTaskDescription(ActivityManager.TaskDescription(label))
        title = label
    }

    companion object {
        internal const val ASSET_DOMAIN = "appassets.androidplatform.net"
        private const val DOCUMENT_START_UNAVAILABLE = "\u0000unavailable"
        const val EXTRA_OPEN = HostContract.OPEN_EXTRA

        /** System night mode, not the Activity theme / WebView color-scheme. */
        fun systemColorSchemeValue(): String {
            val night =
                Resources.getSystem().configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            return if (night == Configuration.UI_MODE_NIGHT_YES) "dark" else "light"
        }

        @Volatile
        private var resumedActivity: MainActivity? = null

        fun isResumed(): Boolean = resumedActivity != null
        const val SHARE_TOO_LARGE_MARKER = "__sepzok_share_too_large__"
        const val SHARE_READ_ERROR_MARKER = "__sepzok_share_read_error__"
    }
}
