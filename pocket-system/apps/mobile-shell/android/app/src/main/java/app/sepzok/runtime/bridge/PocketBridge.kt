package app.sepzok.runtime.bridge

import app.sepzok.plugin.HostActivitySession
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.MotionRelease
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.plugins.InstalledPlugins
import app.sepzok.runtime.canPinShortcut
import app.sepzok.runtime.isShortcutPinned
import app.sepzok.runtime.pushHostHttpToDocument
import app.sepzok.runtime.requestPinShortcut
import app.sepzok.runtime.shareOutbound
import app.sepzok.runtime.R
import android.annotation.SuppressLint
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.content.res.Configuration
import android.content.res.Resources
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Rect
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.ActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import app.sepzok.runtime.AppLogDump
import app.sepzok.runtime.BackdropProbe
import app.sepzok.runtime.BuildConfig
import app.sepzok.plugin.AccountBridge
import app.sepzok.runtime.PricingOverlay
import app.sepzok.runtime.HostBridgeSession
import app.sepzok.runtime.MainActivity
import app.sepzok.runtime.NativeCrashLog
import app.sepzok.runtime.PocketBridgeGuard
import app.sepzok.plugin.AlertBridge
import app.sepzok.plugin.BillingBridge
import app.sepzok.runtime.clipboard.ClipboardCore
import app.sepzok.plugin.ActivityBridge
import app.sepzok.plugin.PageRpcResult
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.runtime.gateway.GatewayCore
import app.sepzok.runtime.gateway.GatewayStore
import app.sepzok.runtime.gateway.HostHttpCore
import app.sepzok.runtime.keepalive.KeepAliveWebViewPolicy
import app.sepzok.runtime.keepalive.TaskKeepAliveCore
import app.sepzok.plugin.LlmRuntimeBridge
import app.sepzok.runtime.pack.PlayerIndexAssetHandler
import app.sepzok.runtime.store.DataStoreCore
import app.sepzok.runtime.store.DurableDataRoot
import app.sepzok.runtime.store.PublicFileStore
import app.sepzok.runtime.store.SecureStoreCore
import app.sepzok.runtime.store.UserFileStore
import app.sepzok.runtime.studio.StudioCreateReplayLab
import app.sepzok.runtime.studio.StudioHeapSample
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.ArrayDeque
import java.util.Locale
import org.json.JSONObject

internal class PocketBridge(
    private val activity: MainActivity,
    private val gateway: GatewayCore,
    private val taskKeepAlive: TaskKeepAliveCore,
) {
    private val dataStoreCore =
        DataStoreCore(
            DurableDataRoot.resolveAndMigrate(activity.applicationContext.filesDir),
        )
    private val secureStoreCore = SecureStoreCore(activity.applicationContext)
    private val activityPluginGeneration: Int
    private val clipboardCore = ClipboardCore(activity.applicationContext)
    private val publicFileStore = PublicFileStore(activity.applicationContext)
    private val userFileStore = UserFileStore(activity.applicationContext)
    private val hostHttp =
        HostHttpCore { _, detail ->
            activity.pushHostHttpToDocument(detail)
        }

    init {
        BillingBridge.activity = activity
        BillingBridge.topFrameUrl = { activity.pricingFrameUrl() }
        BillingBridge.openPricingPage = { url ->
            var opened = false
            activity.runOnMainSync { opened = activity.openPricingOverlay(url) }
            opened
        }
        // The close request arrives inside the pricing WebView's own message
        // callback; that WebView must stay alive until the reply is posted.
        BillingBridge.closePricingPage = {
            val showing = PricingOverlay.isShowing()
            if (showing) Handler(Looper.getMainLooper()).post { activity.closePricingOverlay() }
            showing
        }
        AccountBridge.activity = activity
        AccountBridge.deliverOauth = { json -> BridgeOauthGoogle.deliver(activity, json) }
        AccountBridge.deliverFusion = { json ->
            activity.runOnUiThread {
                if (activity.isFinishing || activity.isDestroyed) {
                    AccountBridge.holdFusionResult(json)
                    return@runOnUiThread
                }
                activity.dispatchPageEvent("sepzok-fusion-auth", json)
                // The carrier page pauses this activity. A script posted then can be dropped.
                if (MainActivity.isResumed()) AccountBridge.holdFusionResult(null)
                else AccountBridge.holdFusionResult(json)
            }
        }
        InstalledPlugins.register(object : HostContext {
            override val appContext: Context = activity.applicationContext
            override val devBuild: Boolean = BuildConfig.DEV_BUILD
            override fun activitySession(): HostActivitySession = activity.hostActivitySession
            override fun editionOn(capabilityId: String): Boolean =
                app.sepzok.runtime.edition.shippingEditionOn(capabilityId)
        })
        HostAbsentServices.register(activity)
        activityPluginGeneration = ActivityBridge.generation
    }

    fun release() {
        if (activityPluginGeneration == ActivityBridge.generation) {
            ActivityBridge.release?.invoke()
            ActivityBridge.call = null
            ActivityBridge.release = null
        }
        MotionRelease.release?.invoke()
        MotionRelease.release = null
        if (BillingBridge.activity === activity) {
            BillingBridge.activity = null
            BillingBridge.topFrameUrl = null
            BillingBridge.openPricingPage = null
            BillingBridge.closePricingPage = null
        }
        if (AccountBridge.activity === activity) {
            AccountBridge.activity = null
            AccountBridge.deliverOauth = null
            AccountBridge.deliverFusion = null
        }
    }

    private fun guardedRpc(
        bridge: String,
        method: String,
        userMessage: String,
        code: String,
        block: () -> String,
    ): String = BridgeRpc.guarded(bridge, method, userMessage, code, block)

    private inline fun hostRpc(
        hostToken: String?,
        method: String?,
        denyMessage: String,
        bridge: String,
        userMessage: String,
        code: String,
        crossinline block: (method: String) -> String,
    ): String {
        BridgeRpc.denyUnlessHostMethod(
            activity.validHostBridgeToken(hostToken),
            method,
            denyMessage,
        )?.let { return it }
        val m = BridgeRpc.methodOrEmpty(method)
        return BridgeRpc.guarded(bridge, m, userMessage, code) { block(m) }
    }

    @JavascriptInterface
    fun canPinShortcut(): Boolean = activity.canPinShortcut()

    @JavascriptInterface
    fun isShortcutPinned(token: String?, appId: String): Boolean =
        HostBridgeSession.isShortcutPinned(activity.validHostBridgeToken(token)) {
            activity.isShortcutPinned(appId)
        }

    @JavascriptInterface
    fun notifyHostFirstPaint(token: String?) {
        HostBridgeSession.notifyHostFirstPaint(activity.validHostBridgeToken(token)) {
            activity.runOnUiThread { activity.dismissLastFrame() }
        }
    }

    /** JS reports home/scene so cold-start cover only refreshes there. */
    @JavascriptInterface
    fun setHostLastFrameEligible(token: String?, eligible: String?) {
        HostBridgeSession.setHostLastFrameEligible(activity.validHostBridgeToken(token)) {
            val text = eligible?.trim().orEmpty()
            val on =
                text == "1" || text.equals("true", ignoreCase = true)
            activity.runOnUiThread { activity.applyHostLastFrameEligible(on) }
        }
    }

    /**
     * Phone display setting (not the app theme). WebView
     * prefers-color-scheme follows the Activity theme and is wrong here.
     */
    @JavascriptInterface
    fun systemColorScheme(): String = MainActivity.systemColorSchemeValue()

    /**
     * Process + device memory snapshot for on-device diagnostics.
     * JS heap (performance.memory) does not include WebView/native RSS.
     */
    @JavascriptInterface
    fun setHeapSampleVerbose(token: String?, on: String?) {
        HostBridgeSession.setHeapSampleVerbose(activity.validHostBridgeToken(token)) {
            val text = on?.trim().orEmpty()
            StudioHeapSample.setVerbose(text == "1" || text.equals("true", ignoreCase = true))
        }
    }

    @JavascriptInterface
    fun createReplayLabAllowed(): Boolean = BuildConfig.DEBUG

    /**
     * Cold-start privacy gate exit: finish the Activity so the user
     * who declines the first-launch agreements leaves the app instead
     * of entering it. Token-guarded like the other host bridges.
     */
    @JavascriptInterface
    fun exitApp(token: String?) {
        HostBridgeSession.exitApp(activity.validHostBridgeToken(token)) {
            activity.runOnUiThread { activity.finish() }
        }
    }

    @JavascriptInterface
    fun setProductRemixDocument(token: String?, json: String?): String =
        HostBridgeSession.setProductRemixDocument(activity.validHostBridgeToken(token)) {
        guardedRpc(
            "setProductRemixDocument",
            "set",
            "做同款回放设置失败",
            "product_remix_replay_error",
        ) {
            StudioCreateReplayLab.setProductDocument(json.orEmpty())
        }
        }

    @JavascriptInterface
    fun setCreateReplayLab(token: String?, id: String?): String =
        HostBridgeSession.setCreateReplayLab(activity.validHostBridgeToken(token)) {
        guardedRpc(
            "setCreateReplayLab",
            "set",
            "回放实验室设置失败",
            "create_replay_lab_error",
        ) {
            StudioCreateReplayLab.set(
                id.orEmpty(),
                activity.applicationContext,
                BuildConfig.DEBUG,
            )
        }
        }

    @JavascriptInterface
    fun memoryInfo(token: String?): String =
        HostBridgeSession.memoryInfo(activity.validHostBridgeToken(token)) {
            BridgeMemoryInfo.handle(activity)
        }

    @JavascriptInterface
    fun pinShortcut(token: String?, appId: String, label: String, iconPngBase64: String?) {
        HostBridgeSession.pinShortcut(activity.validHostBridgeToken(token)) {
            activity.runOnUiThread {
                activity.requestPinShortcut(appId, label, iconPngBase64)
            }
        }
    }

    /** One-shot: returns share JSON (text/url/image), then clears. Empty if none. */
    @JavascriptInterface
    fun consumeSharePayload(token: String?): String =
        HostBridgeSession.consumeSharePayload(activity.validHostBridgeToken(token)) {
            try {
                activity.consumeSharePayload()
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("读取分享内容失败", e)
            }
        }

    /** Last native / WebView / abnormal-exit JSON. Does not clear. Empty if none. */
    @JavascriptInterface
    fun peekLastCrash(token: String?): String =
        HostBridgeSession.peekLastCrash(activity.validHostBridgeToken(token)) {
            try {
                NativeCrashLog.peek(activity.applicationContext)
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("读取崩溃记录失败", e)
            }
        }

    /** JSON array of recent crash objects. Does not clear. */
    @JavascriptInterface
    fun peekCrashRing(token: String?): String =
        HostBridgeSession.peekCrashRing(activity.validHostBridgeToken(token)) {
            try {
                NativeCrashLog.peekRing(activity.applicationContext)
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("读取崩溃记录失败", e)
            }
        }

    /** One-shot last native / WebView crash JSON, then clears. Empty if none. */
    @JavascriptInterface
    fun consumeLastCrash(token: String?): String =
        HostBridgeSession.consumeLastCrash(activity.validHostBridgeToken(token)) {
            try {
                NativeCrashLog.consume(activity.applicationContext)
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("读取崩溃记录失败", e)
            }
        }

    @JavascriptInterface
    fun consumeCrashRing(token: String?): String =
        HostBridgeSession.consumeCrashRing(activity.validHostBridgeToken(token)) {
            try {
                NativeCrashLog.consumeRing(activity.applicationContext)
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("读取崩溃记录失败", e)
            }
        }

    /** Persist a JS fatal so a later force-stop still leaves a crash file. */
    @JavascriptInterface
    fun noteJsCrash(token: String?, json: String?): String =
        HostBridgeSession.noteJsCrash(activity.validHostBridgeToken(token)) {
            try {
                NativeCrashLog.noteJsCrash(activity.applicationContext, json)
                "{\"ok\":true}"
            } catch (e: Throwable) {
                PocketBridgeGuard.simpleError("记录崩溃信息失败", e)
            }
        }

    /** Outbound share → system chooser. JSON in, `{ ok, error? }` out. */
    @JavascriptInterface
    fun shareOutbound(token: String?, json: String?): String =
        HostBridgeSession.shareOutbound(activity.validHostBridgeToken(token)) {
            guardedRpc("shareOutbound", "share", "系统分享失败", "share_outbound_error") {
                activity.shareOutbound(json ?: "")
            }
        }

    /**
     * Save a host file into Downloads/随造 (hostToken required).
     * methods: available | begin | append | finish | cancel
     */
    @JavascriptInterface
    fun savePublicFileRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可保存到下载目录（缺少 host bridge token）",
            "savePublicFileRpc",
            "存不到这台手机",
            "public_file_bridge_error",
        ) { publicFileStore.rpc(it, bodyJson) }
    }

    /**
     * Save a light-app file into Pictures / Movies / Downloads (hostToken).
     * methods: available | begin | append | finish | cancel
     */
    @JavascriptInterface
    fun saveUserFileRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可保存到这台手机（缺少 host bridge token）",
            "saveUserFileRpc",
            "存不到这台手机",
            "user_file_bridge_error",
        ) { userFileStore.rpc(it, bodyJson) }
    }

    /**
     * Project coding folder (SAF tree). methods: pick | status | clear | list | read |
     * write | edit | delete | rename | run_command
     */
    @JavascriptInterface
    fun projectFsRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可选择项目文件夹（缺少 host bridge token）",
            "projectFsRpc",
            "项目文件夹操作失败",
            "project_fs_error",
        ) { BridgeProjectFs.handle(activity, it, bodyJson) }
    }

    /**
     * Capture the visible WebView as a JPEG data URL.
     * [hostToken] must match the top-level injected token (iframes cannot obtain it).
     * Returns `{ ok, dataUrl?, error? }`.
     */
    /**
     * Composited RGB samples of a CSS rect. hostToken required.
     * Returns `{ ok, composited, left?: {r,g,b}, right?: {r,g,b} }`.
     * Failure is inconclusive — never a software [View.draw] of the page.
     */
    @JavascriptInterface
    fun sampleBackdropProbe(hostToken: String?, specJson: String?): String {
        if (!activity.validHostBridgeToken(hostToken)) {
            return JSONObject()
                .put("ok", false)
                .put("composited", false)
                .put("error", "仅宿主页面可探测毛玻璃")
                .toString()
        }
        return try {
            BackdropProbe.sampleSync(activity, specJson ?: "")
        } catch (e: Throwable) {
            PocketBridgeGuard.simpleError("毛玻璃探测失败", e)
        }
    }

    @JavascriptInterface
    fun captureVisible(hostToken: String?): String {
        if (!activity.validHostBridgeToken(hostToken)) {
            return JSONObject()
                .put("ok", false)
                .put("error", "仅宿主页面可截取画面（缺少 host bridge token）")
                .toString()
        }
        return try {
            activity.captureVisibleJpegSync()
        } catch (e: Throwable) {
            PocketBridgeGuard.simpleError("截图失败，请稍后再试", e)
        }
    }

    /**
     * In-process gateway RPC.
     * [hostToken] must match the top-level injected token (iframes cannot obtain it).
     * [principal] is authoritative for invoke/confirm/capabilities.list.
     * Privileged methods (all except health) also require [secret] == host session.
     * Returns JSON envelope `{ ok, status, body }`.
     */
    @JavascriptInterface
    fun gatewayRpc(
        hostToken: String?,
        secret: String?,
        principal: String?,
        method: String?,
        bodyJson: String?,
    ): String =
        BridgeGateway.handle(
            gateway,
            activity.validHostBridgeToken(hostToken),
            secret,
            principal,
            method,
            bodyJson,
        )

    @JavascriptInterface
    fun gatewayTransport(): String = "android-bridge"

    /**
     * Allowlisted host HTTPS. [hostToken] required.
     * methods: request | cancel
     * request returns `{ ok, pending }` then emits `sepzok-host-http`.
     */
    @JavascriptInterface
    fun hostHttpRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用（缺少 host bridge token）",
            "hostHttpRpc",
            "请求失败",
            "host_http_error",
        ) { BridgeHostHttp.handle(hostHttp, it, bodyJson) }
    }

    /**
     * LAN room RPC. [hostToken] must match top-level SPA token (iframes cannot obtain it).
     * Returns JSON envelope `{ ok, status, body }`.
     */
    @JavascriptInterface
    fun lanRpc(hostToken: String?, method: String?, bodyJson: String?): String =
        hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用局域网桥（缺少 host bridge token）",
            "lanRpc",
            "局域网联机异常，请稍后再试",
            "lan_bridge_error",
        ) { methodName ->
            PeerNativeHooks.lanRpc?.invoke(methodName, bodyJson)
                ?: PeerNativeHooks.absent("局域网桥未安装")
        }

    /**
     * Nearby package transfer RPC (host library). [hostToken] required.
     * methods: available | startSend | joinReceive | getStatus | cancel
     */
    @JavascriptInterface
    fun packageTransferRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用传包桥（缺少 host bridge token）",
            "packageTransferRpc",
            "传包服务异常，请稍后再试",
            "package_transfer_bridge_error",
        ) { methodName ->
            PeerNativeHooks.transferRpc?.invoke(methodName, bodyJson)
                ?: PeerNativeHooks.absent("传包桥未安装")
        }
    }

    /**
     * Async variant of [openAppReplicaRpc]: returns immediately; the result is delivered via
     * `window.__sepzokReplicaRpcDone(callId, raw)` on the UI thread so the WebView JS thread
     * never blocks on LAN / BLE work.
     */
    @JavascriptInterface
    fun openAppReplicaRpcStart(
        hostToken: String?,
        method: String?,
        bodyJson: String?,
        callId: String?,
    ) {
        if (!activity.validHostBridgeToken(hostToken)) return
        val id = callId?.trim().orEmpty()
        if (id.isEmpty()) return
        val start = PeerNativeHooks.replicaStart
        if (start == null) {
            val raw = PeerNativeHooks.absent("互联服务未安装")
            activity.runOnUiThread {
                if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                activity.dispatchPageScript(PageRpcResult.script(id, raw))
            }
            return
        }
        start(method, bodyJson, id)
    }

    /**
     * Open App LAN replica (hostToken required).
     * methods: available | start | stop | status | setPeerToken | notePeer |
     * requestPair | acceptPair | rejectPair | listOffers | alignNow
     */
    @JavascriptInterface
    fun openAppReplicaRpc(hostToken: String?, method: String?, bodyJson: String?): String =
        hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用副本桥（缺少 host bridge token）",
            "openAppReplicaRpc",
            "副本服务异常，请稍后再试",
            "open_app_replica_bridge_error",
        ) { methodName ->
            PeerNativeHooks.replicaRpc?.invoke(methodName, bodyJson)
                ?: PeerNativeHooks.absent("互联服务未安装")
        }

    /**
     * Same-Wi-Fi display-cast HTTP (hostToken required).
     * methods: available | start | status | stop
     */
    @JavascriptInterface
    fun displayLanRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用大屏桥（缺少 host bridge token）",
            "displayLanRpc",
            "同一 Wi-Fi 大屏异常，请稍后再试",
            "display_lan_bridge_error",
        ) { methodName ->
            PeerNativeHooks.displayRpc?.invoke(methodName, bodyJson)
                ?: PeerNativeHooks.absent("大屏桥未安装")
        }
    }

    /**
     * Foreground-service keep-alive for Studio Agent / AI streams (hostToken required).
     * methods: start | update | stop | available
     */
    @JavascriptInterface
    fun taskKeepAliveRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用任务保活桥（缺少 host bridge token）",
            "taskKeepAliveRpc",
            "任务保活异常，请稍后再试",
            "task_keepalive_bridge_error",
        ) { taskKeepAlive.rpc(it, bodyJson) }
    }

    /**
     * Studio Agent loop in the foreground service (hostToken required).
     * methods: start | abort | resumeAsk | status | subscribe
     */
    @JavascriptInterface
    fun studioAgentRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用 Studio 循环桥（缺少 host bridge token）",
            "studioAgentRpc",
            "Studio 循环异常，请稍后再试",
            "studio_agent_bridge_error",
        ) {
            BridgeStudioAgent.handle(
                activity,
                taskKeepAlive,
                LlmRuntimeBridge.runtime,
                it,
                bodyJson,
            )
        }
    }

    /**
     * One bridge for every native plugin. The host token is checked here;
     * the method allowlist lives in the generated contract.
     */
    /**
     * Every plugin method needs the host token. Pay methods that cannot carry
     * the token use [PayFrameChannel] on the pricing overlay WebView, which sees the
     * calling frame. This entry cannot: JavascriptInterface has no frame URL.
     */
    @JavascriptInterface
    fun pluginCall(hostToken: String?, pluginId: String?, method: String?, bodyJson: String?): String {
        val tokenOk = activity.validHostBridgeToken(hostToken)
        BridgeRpc.denyUnlessHostMethod(
            tokenOk,
            method,
            "仅宿主页面可调用插件桥（缺少 host bridge token）",
        )?.let { return it }
        val id = pluginId?.trim().orEmpty()
        val m = BridgeRpc.methodOrEmpty(method)
        return guardedRpc("pluginCall", m, "插件调用失败", "plugin_call_error") {
            PluginRegistry.call(id, m, bodyJson)
        }
    }

    /**
     * Durable files under filesDir/sepzok-data (hostToken required).
     * methods: stat | readChunk | writeBegin | writeChunk | writeEnd |
     * delete | list | mkdir | exists | rmrf | rename
     */
    @JavascriptInterface
    fun dataStoreRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用本机应用库桥（缺少 host bridge token）",
            "dataStoreRpc",
            "本机应用库异常，请稍后再试",
            "data_store_bridge_error",
        ) { dataStoreCore.rpc(it, bodyJson) }
    }

    /**
     * Keystore-backed host secrets (hostToken required).
     * methods: get | set | remove
     */
    @JavascriptInterface
    fun secureStoreRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        BridgeRpc.denyUnlessHostMethod(activity.validHostBridgeToken(hostToken), method, "仅宿主页面可调用安全存储桥（缺少 host bridge token）")?.let { return it }
        val m = BridgeRpc.methodOrEmpty(method)
        return guardedRpc(
            "secureStoreRpc",
            m,
            "本机安全存储异常，请稍后再试",
            "secure_store_bridge_error",
        ) {
            secureStoreCore.rpc(m, bodyJson)
        }
    }

    @JavascriptInterface
    fun emuDevSessionRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        if (!activity.validHostBridgeToken(hostToken)) {
            return BridgeRpc.deny("仅宿主页面可调用测试会话桥")
        }
        val m = BridgeRpc.methodOrEmpty(method).ifEmpty { "get" }
        return guardedRpc(
            "emuDevSessionRpc",
            m,
            "测试会话桥异常，请稍后再试",
            "emu_dev_session_bridge_error",
        ) {
            BridgeEmuDevSession.handle(
                activity.applicationContext,
                BuildConfig.DEBUG,
                m,
                bodyJson,
            )
        }
    }

    /**
     * System clipboard (hostToken required).
     * methods: write | read | available
     */
    @JavascriptInterface
    fun clipboardRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用剪贴板桥（缺少 host bridge token）",
            "clipboardRpc",
            "剪贴板异常，请稍后再试",
            "clipboard_bridge_error",
        ) { clipboardCore.rpc(it, bodyJson) }
    }

    /**
     * Own-process log dump for Settings → Developer (hostToken required).
     * methods: available | dump
     */
    @JavascriptInterface
    fun appLogRpc(hostToken: String?, method: String?, bodyJson: String?): String {
        return hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用本机日志桥（缺少 host bridge token）",
            "appLogRpc",
            "读取本机日志失败，请再试",
            "app_log_internal_error",
        ) { AppLogDump.rpc(it) }
    }

    /**
     * Status bar theme while a light app runs, backdrop-paint trust, and handing
     * https links to the system browser (hostToken required).
     * methods: set | clear | backdropPaintTrust | openExternal
     * openExternal body: { "url": "https://…" }
     * set body: { "themeColor": "#hex", "colorScheme": "light" | "dark" }
     * Keeps edge-to-edge transparent bar; SPA paints --pocket-status-bar-bg.
     * Native side only syncs icon contrast (light/dark appearance).
     * backdropPaintTrust body: none. Replies in body `{ "mode": "css" | "probe", "brand", "model" }`
     * (see [BackdropPaintTrust]); brand / model are Build fields for the probe report.
     * A rejected token gets the standard deny envelope; callers treat it as `probe`.
     */
    @JavascriptInterface
    fun systemUiRpc(hostToken: String?, method: String?, bodyJson: String?): String =
        hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用状态栏桥（缺少 host bridge token）",
            "systemUiRpc",
            "状态栏设置异常，请稍后再试",
            "system_ui_bridge_error",
        ) { BridgeSystemUi.handle(activity, it, bodyJson) }

    /**
     * Sync Android application locales with the SPA language setting.
     * methods: set
     * set body: { "locale": "zh-CN" | "en" }
     */
    @JavascriptInterface
    fun localeRpc(hostToken: String?, method: String?, bodyJson: String?): String =
        hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用语言桥（缺少 host bridge token）",
            "localeRpc",
            "语言设置异常，请稍后再试",
            "locale_bridge_error",
        ) { BridgeLocale.handle(activity, it, bodyJson) }

    /**
     * Independent network audit + kill switch. [hostToken] required.
     * methods: setBlocked | getBlocked | tail | clear
     */
    @JavascriptInterface
    fun networkAuditRpc(hostToken: String?, method: String?, bodyJson: String?): String =
        hostRpc(
            hostToken,
            method,
            "仅宿主页面可调用网络审计桥（缺少 host bridge token）",
            "networkAuditRpc",
            "网络审计异常，请稍后再试",
            "network_audit_bridge_error",
        ) { BridgeNetworkAudit.handle(it, bodyJson) }
}
