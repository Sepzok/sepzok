package app.sepzok.runtime.studio

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.util.Log
import app.sepzok.runtime.NativeCrashLog
import app.sepzok.runtime.keepalive.TaskKeepAliveCore
import app.sepzok.plugin.LlmRuntime
import app.sepzok.runtime.llm.LlmOnDeviceException
import app.sepzok.runtime.store.DurableDataRoot
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class StudioAgentCore(
    appContext: Context,
    internal val keepAlive: TaskKeepAliveCore,
    private val onDevice: LlmRuntime?,
) {
    internal val context = appContext.applicationContext
    internal val store = StudioAgentStore(context)
    internal val toolHost = StudioToolHost(context)
    internal val executor = Executors.newSingleThreadExecutor()
    internal val main = Handler(Looper.getMainLooper())
    internal val eventPush =
        StudioAgentEventPush { front, action ->
            if (front) main.postAtFrontOfQueue(action) else main.post(action)
        }
    internal val runs = ConcurrentHashMap<String, RunState>()

    private val ops = StudioAgentCoreOps(this)

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "start" -> ok(start(body))
                "abort" -> ok(abort(body))
                "resumeAsk" -> ok(resumeAsk(body))
                "injectLive" -> ok(injectLive(body))
                "status" -> ok(status(body))
                "subscribe" -> ok(subscribe(body))
                "provideFile" -> ok(ops.provideFile(body))
                "previewShow" -> ok(StudioLivePreview.show(context, body))
                "previewHide" -> ok(StudioLivePreview.hide())
                "previewReload" -> ok(StudioLivePreview.reload(context, body))
                "previewReveal" -> ok(StudioLivePreview.reveal(body))
                "previewProbeSet" -> ok(StudioLivePreview.probeSet(context, body))
                "previewProbePost" -> ok(StudioLivePreview.probePost(body))
                "previewCapture" -> {
                    val shot = StudioLivePreview.capture()
                    val url = shot.optString("dataUrl")
                    if (url.startsWith("data:image/")) {
                        ok(JSONObject().put("dataUrl", url))
                    } else {
                        err(409, shot.optString("error").ifBlank { "截不到预览" })
                    }
                }
                else -> err(400, "未知 Studio 循环方法：$method")
            }
        } catch (e: StudioRpcException) {
            err(e.status, e.message ?: "Studio 循环失败")
        } catch (e: Throwable) {
            Log.e(TAG, "studioAgentRpc failed", e)
            err(500, e.message ?: "Studio 循环异常")
        }
    }

    private fun start(body: JSONObject): JSONObject {
        val runId = UUID.randomUUID().toString()
        val pack = body.optJSONObject("pack") ?: throw StudioRpcException(400, "缺少 pack")
        val packId = pack.optString("id").trim()
        if (packId.isEmpty()) throw StudioRpcException(400, "缺少 pack.id")
        val absorb = parseAbsorb(body)
        val tools =
            jsonStringList(pack.optJSONArray("tools"))
                .filter { absorb.explore || it != "explore_readonly" }
                .toSet()
        val toolSchemas = pack.optJSONArray("toolSchemas") ?: JSONArray()
        if (tools.isEmpty()) {
            if (!StudioLoopDecide.isSuite(packId)) {
                throw StudioRpcException(400, "pack.tools 为空")
            }
        } else {
            try {
                StudioAgentTools.openaiToolsJson(tools, toolSchemas)
            } catch (e: IllegalStateException) {
                throw StudioRpcException(400, e.message ?: "缺少 pack.toolSchemas")
            }
        }
        if (body.has("files") && !body.isNull("files")) {
            throw StudioRpcException(400, "start 不得携带 files 全文")
        }
        val appId = body.optString("appId").trim()
        val index =
            StudioWorkspaceCrossing.parseIndex(body.optJSONArray("fileIndex"))
                .ifEmpty {
                    StudioWorkspaceCrossing.parseIndexObject(body.optJSONObject("fileIndex"))
                }
        val backend = DiskFileBackend(context, appId)
        val files = LinkedHashMap<String, String>()
        val onDisk = backend.list().map { it.path }.toSet()
        val missing = index.map { it.path }.filter { it !in onDisk }
        val meta = body.optJSONObject("meta") ?: JSONObject()
        val settings = body.optJSONObject("settings") ?: JSONObject()
        val cloud = body.optJSONObject("cloud") ?: JSONObject()
        val loop = pack.optJSONObject("loop") ?: JSONObject()
        val tier = body.optString("effortTier", "standard").trim().ifEmpty { "standard" }
        val limitsRaw =
            StudioAgentLoop.resolveLimits(
                tier = tier,
                packMaxTurns = if (loop.has("maxTurns")) loop.optInt("maxTurns") else null,
                packContextCharBudget =
                    if (loop.has("contextCharBudget")) loop.optInt("contextCharBudget") else null,
                packEnableThinking =
                    if (loop.has("enableThinking")) loop.optBoolean("enableThinking") else null,
                packMaxCheckPreview =
                    if (loop.has("maxCheckPreview") && !loop.isNull("maxCheckPreview")) {
                        loop.optInt("maxCheckPreview")
                    } else {
                        null
                    },
                packMaxRunTests =
                    when {
                        !loop.has("maxRunTests") -> 20
                        loop.isNull("maxRunTests") -> null
                        else -> loop.optInt("maxRunTests").coerceAtLeast(0)
                    },
            )
        val modelId = settings.optString("model").ifBlank { settings.optString("modelId") }
        val shortCtx = StudioMinicpmShortCtx.resolve(packId, loop)
        val ramMb = onDevice?.totalRamMb() ?: 0L
        val fitted =
            if (shortCtx?.fitBudgetToNctx == true && ramMb > 0) {
                val nCtx = onDevice?.contextTokens(modelId) ?: 0
                limitsRaw.copy(contextCharBudget = StudioMinicpmShortCtx.fitCharBudget(nCtx))
            } else {
                limitsRaw
            }
        val limits =
            if (shortCtx?.fitBudgetToNctx == true && ramMb > 0) {
                fitted
            } else if (
                shortCtx != null ||
                    onDevice?.shortContextFamily(modelId) == true ||
                    StudioLoopDecide.isMinicpmFamily(packId)
            ) {
                StudioAgentLoop.clampMinicpmBudget(fitted)
            } else {
                fitted
            }
        val input =
            StudioLoopInput(
                systemPrompt = pack.optString("systemPrompt"),
                userPrompt = body.optString("userPrompt"),
                history = parseHistory(body.optJSONArray("history")),
                files = files,
                entry = meta.optString("entry", "index.html").ifEmpty { "index.html" },
                name = meta.optString("name"),
                description = meta.optString("description"),
                tools = tools,
                limits = limits,
                workspaceTag =
                    run {
                        val packWorkspace = pack.optString("workspace").trim()
                        if (packWorkspace == "voxel") {
                            "voxel"
                        } else {
                            meta.optString("studioMode", packWorkspace.ifEmpty { "app" })
                        }
                    },
                requirePreview = loop.optBoolean("requirePreview", true),
                requireTests = loop.optString("requireTests", "never").ifEmpty { "never" },
                createIdeaHintJson =
                    meta.optJSONObject("createIdeaHint")?.toString(),
                taskBrief =
                    if (meta.has("taskBrief") && !meta.isNull("taskBrief")) {
                        meta.optString("taskBrief")
                    } else {
                        null
                    },
                createPlanJson = meta.optJSONObject("createPlan")?.toString(),
                iconJson = meta.optJSONObject("icon")?.toString(),
                recordDeclaration = meta.optString("recordDeclaration").takeIf { it.isNotBlank() },
                recordContractVersion = meta.optInt("recordContractVersion").takeIf { it==1 },
                requestedCapabilitiesJson = meta.optJSONArray("requestedCapabilities")?.toString(),
                quickActionsJson = meta.optJSONArray("quickActions")?.toString(),
                packageKey =
                    if (meta.has("packageKey") && !meta.isNull("packageKey")) {
                        meta.optString("packageKey").trim().ifEmpty { null }
                    } else {
                        null
                    },
                packageVersion =
                    if (meta.has("packageVersion") && !meta.isNull("packageVersion")) {
                        meta.optString("packageVersion").trim().ifEmpty { null }
                    } else {
                        null
                    },
                bindingEnvId =
                    meta.optJSONObject("binding")?.optString("envId")?.trim()?.ifEmpty { null },
                portsJson = meta.optJSONArray("ports")?.toString(),
                appSpecJson = meta.optJSONObject("appSpec")?.toString(),
                locale = parseStudioLocale(body.optString("locale")),
                fileBackend = backend,
                retryNoToolTextOnce =
                    StudioLoopDecide.deriveRetryNoToolTextOnce(
                        packId = packId,
                        workspace = pack.optString("workspace"),
                        domain = pack.optString("domain"),
                    ),
                skipEndCheck =
                    StudioLoopDecide.skipNudgeForLoop(
                        skipEndCheck = loop.optBoolean("skipEndCheck", false),
                        runEndCheck =
                            if (loop.has("runEndCheck")) {
                                loop.optBoolean("runEndCheck")
                            } else {
                                StudioLoopDecide.deriveRunEndCheck(
                                    packId = packId,
                                    workspace = pack.optString("workspace"),
                                    domain = pack.optString("domain"),
                                )
                            },
                    ),
                maxParallelToolCalls =
                    if (absorb.parallel) ToolSchedule.DEFAULT_MAX_PARALLEL else 1,
                absorbJobs = absorb.jobs,
                packId = packId,
                cloudApiBase = cloud.optString("apiBase"),
                userImages = StudioVision.parseUserAttachmentUrls(body),
                canReadImages = StudioVision.canReadImages(settings),
                shortCtx = shortCtx,
                ideaDiscussActive = body.optBoolean("ideaDiscussActive", false),
            )
        if (body.has("heapSampleVerbose")) {
            StudioHeapSample.setVerbose(body.optBoolean("heapSampleVerbose", false))
        }
        val harnessSessionId = body.optString("sessionId").trim()
        val liveOutput = body.optBoolean("liveOutput", true)
        val state =
            RunState(
                runId,
                input,
                settings,
                cloud,
                packId,
                appId,
                toolSchemas,
                harnessSessionId,
                liveOutput,
            )
        state.missingPaths.addAll(missing)
        runs[runId] = state
        ops.persist(state, input.files, JSONObject().put("phase", "running"))
        ops.startKeepAlive(state)
        executor.execute { runLoop(state) }
        return JSONObject().put("runId", runId).put("phase", "running").put("packId", packId)
    }

    private fun abort(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val state = runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        state.aborted.set(true)
        state.jobs?.cancelAll()
        state.llm?.cancel()
        state.askGate?.complete(null)
        return JSONObject().put("runId", runId).put("phase", "aborted")
    }

    private fun injectLive(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val text = body.optString("text").trim()
        if (text.isEmpty()) throw StudioRpcException(400, "缺少补充正文")
        val state = runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        if (state.phase != "running") {
            throw StudioRpcException(409, "当前不能补充")
        }
        state.liveInjects.add(text)
        return JSONObject().put("runId", runId).put("queued", true)
    }

    private fun resumeAsk(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val answer = body.optString("answer")
        val state = runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        if (state.phase != "awaiting_user") {
            throw StudioRpcException(409, "当前不是等待回答")
        }
        state.phase = "running"
        // Drop ask meta before status/subscribe can re-hydrate the same question into JS.
        val cleared = StudioAgentAskMeta.afterUserAnswered()
        state.liveAsk = cleared.liveAsk
        state.pendingAsk = cleared.pendingAsk
        ops.startKeepAlive(state)
        state.askGate?.complete(answer)
        return JSONObject().put("runId", runId).put("phase", "running")
    }

    private fun status(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val state = runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        return snapshot(state, afterSeq = null)
    }

    private fun subscribe(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val after = body.optInt("afterSeq", 0)
        val state = runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        return snapshot(state, afterSeq = after)
    }

    private fun snapshot(state: RunState, afterSeq: Int?): JSONObject {
        val body =
            state.eventSnapshot(afterSeq)
                .put("entry", state.entry)
                .put("name", state.name)
                .put("description", state.description)
                .put("packId", state.packId)
        putIconField(body, state.iconJson, state.iconTouched)
        state.recordDeclaration?.let { body.put("recordDeclaration",it) }
        state.recordContractVersion?.let { body.put("recordContractVersion",it) }
        StudioHostCapabilities.parseArray(state.requestedCapabilitiesJson)?.let {
            body.put("requestedCapabilities", it)
        }
        state.appSpecJson?.let { raw ->
            try {
                body.put("appSpec", JSONObject(raw))
            } catch (_: Exception) {
                /* keep omitted on malformed json */
            }
        }
        StudioAgentAskMeta.toJson(state.liveAsk)?.let { body.put("liveAsk", it) }
        StudioAgentAskMeta.toJson(state.pendingAsk)?.let { body.put("pendingAsk", it) }
        return body
    }

    private fun runLoop(state: RunState) {
        toolHost.destroyIdlePreview()
        try {
            ops.fillMissingFromJs(state)
            var input = state.input
            while (true) {
                val llm =
                    StudioAgentLlm(
                        settings = state.settings,
                        cloudApiBase = state.cloud.optString("apiBase"),
                        cloudAccessToken = state.cloud.optString("accessToken"),
                        onDevice = onDevice,
                        aborted = { state.aborted.get() },
                        onLive = { kind, text ->
                            ops.emit(
                                state,
                                eventJson("llm_live")
                                    .put("liveKind", kind)
                                    .put("text", text),
                            )
                        },
                        cloudRefreshToken = state.cloud.optString("refreshToken"),
                        scaleToZero = state.cloud.optBoolean("scaleToZero", false),
                        onSessionRefreshed = { token, nextRefresh ->
                            state.cloud.put("accessToken", token)
                            if (nextRefresh.isNotBlank()) {
                                state.cloud.put("refreshToken", nextRefresh)
                            }
                            CloudSessionPersist.persist(context, token, nextRefresh)
                            StudioLivePreview.evalOnChrome(
                                CloudSessionPersist.chromeApplyScript(token, nextRefresh),
                            )
                        },
                        toolSchemas = state.toolSchemas,
                        onAfterEncode = { messages, utf8Bytes ->
                            ops.recordHeapSample(state, "after_encode", messages, null, utf8Bytes)
                        },
                        liveOutput = state.liveOutput,
                        appId = state.appId.takeIf { it.isNotBlank() },
                    )
                state.llm = llm
                val tools =
                    StudioToolExecutor { name, arguments, workspace ->
                        dispatchTool(name, arguments, workspace, state)
                    }
                store.deleteAllEventLogs()
                val traceFile =
                    state.harnessSessionId
                        .takeIf { it.isNotEmpty() }
                        ?.let { StudioAppDisk.llmTraceFile(context.applicationContext.filesDir, it) }
                val eventSink =
                    StudioAgentEventSink(
                        file = traceFile,
                        sessionId = state.harnessSessionId.takeIf { it.isNotEmpty() },
                    )
                val jobs = if (input.absorbJobs) StudioAgentJobs(state.runId) else null
                state.jobs = jobs
                val result =
                    StudioAgentLoop.run(
                        input = input,
                        llm = llm,
                        tools = tools,
                        aborted = { state.aborted.get() },
                        onEvent = coreLoopEvents { ev -> ops.emitLoopEvent(state, ev) },
                        onHeapSample = { gate, messages, rawFileCalls ->
                            ops.recordHeapSample(state, gate, messages, rawFileCalls, null)
                        },
                        trace = eventSink,
                        jobs = jobs,
                        pullLiveInjects = {
                            val out = ArrayList<String>()
                            while (true) {
                                val next = state.liveInjects.poll() ?: break
                                out.add(next)
                            }
                            out
                        },
                    )
                val stockedOnState = LinkedHashMap(state.files)
                state.files.clear()
                state.files.putAll(result.files)
                state.assistantSummary = result.assistantSummary
                state.endReason = result.endReason
                if (result.endReason == "awaiting_user") {
                    state.phase = "awaiting_user"
                }
                ops.persist(state, result.files, ops.askMeta(state).put("phase", result.endReason))
                // Per-tool disk writes can lose to a JS putApp of the in-memory
                // starter. Land the finished map on the app tree before done.
                if (state.appId.isNotBlank()) {
                    val flushBodies =
                        if (result.files.isNotEmpty()) result.files else stockedOnState
                    if (flushBodies.isNotEmpty()) {
                        StudioAppDisk.persistDirty(
                            context,
                            state.appId,
                            flushBodies,
                            emptyList(),
                        )
                    }
                }
                if (result.endReason == "awaiting_user") {
                    ops.stopKeepAlive(state)
                    val gate = AskGate()
                    state.askGate = gate
                    val answer = gate.await()
                    if (state.aborted.get() || answer == null) {
                        ops.emit(state, eventJson("error").put("text", "Aborted"), terminalPhase = "aborted")
                        break
                    }
                    input =
                        input.copy(
                            history = result.messages.filter { it.role != "system" },
                            userPrompt = answer,
                            files = result.files.toMutableMap(),
                            entry = state.entry,
                            name = state.name,
                            description = state.description,
                            iconJson = state.iconJson,
                            recordDeclaration = state.recordDeclaration,
                            recordContractVersion = state.recordContractVersion,
                            requestedCapabilitiesJson = state.requestedCapabilitiesJson,
                            quickActionsJson = state.quickActionsJson,
                            packageKey = state.packageKey,
                            packageVersion = state.packageVersion,
                            bindingEnvId = state.bindingEnvId,
                            portsJson = state.portsJson,
                            appSpecJson = state.appSpecJson,
                            createPlanJson = state.createPlanJson,
                        )
                    continue
                }
                ops.emit(state, coreDoneEvent(result), terminalPhase = "done")
                break
            }
        } catch (e: StudioAgentAbortException) {
            ops.emit(state, eventJson("error").put("text", "Aborted"), terminalPhase = "aborted")
        } catch (e: Throwable) {
            Log.e(TAG, "native loop failed", e)
            val native = e as? LlmOnDeviceException ?: e.cause as? LlmOnDeviceException
            val code = native?.code?.ifBlank { null } ?: "studio_loop"
            val detail =
                native?.detail?.ifBlank { null }
                    ?: listOf(e.javaClass.simpleName, e.message?.trim().orEmpty())
                        .filter { it.isNotEmpty() }
                        .joinToString(": ")
            state.assistantSummary = e.message ?: "循环失败"
            NativeCrashLog.write(
                context,
                kind = "studio_loop",
                message = state.assistantSummary,
                extra = JSONObject().put("code", code).put("detail", detail.take(200)),
            )
            ops.emit(
                state,
                eventJson("error")
                    .put("text", state.assistantSummary)
                    .put("code", code)
                    .put("detail", detail.take(200)),
                terminalPhase = "error",
            )
        } finally {
            ops.stopKeepAlive(state)
            state.lastSampleMessages = null
            if (state.phase != "awaiting_user") {
                toolHost.destroyIdlePreview()
            }
        }
    }

    private fun dispatchTool(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
        state: RunState,
    ): StudioToolResult {
        val http =
            StudioCloudWebPage(
                apiBase = state.cloud.optString("apiBase"),
                accessToken = state.cloud.optString("accessToken"),
            )
        val result =
            StudioAgentTools.dispatch(
                name,
                arguments,
                workspace,
                preview = StudioCreateReplayLab.previewRunner(state.appId, toolHost),
                http = http,
                chromium = StudioCreateReplayLab.chromiumRunner(state.appId, toolHost),
                historyLookup =
                    StudioHistoryLookup(
                        context.applicationContext.filesDir,
                        state.appId,
                        context.applicationContext,
                    ),
                ideaComplete =
                    state.llm?.let { llm ->
                        StudioIdeaComplete { system, user, temperature ->
                            llm.completeOneshot(system, user, temperature)
                        }
                    },
                syntaxChecker = toolHost,
            )
        workspace.evictCold()
        return result
    }

    fun onTrimMemory(level: Int) = ops.onTrimMemory(level)

    fun hotCopyStats(): JSONObject = ops.hotCopyStats()

    internal fun parseStudioLocale(raw: String?): String {
        val locale = raw?.trim().orEmpty()
        if (locale == "en" || locale == "zh-CN") return locale
        throw StudioRpcException(400, "locale 须为 en 或 zh-CN")
    }

    internal fun parseAbsorb(body: JSONObject): AbsorbSnapshot {
        val raw = body.optJSONObject("absorb") ?: return AbsorbSnapshot(false, false, false)
        return AbsorbSnapshot(
            parallel = raw.optBoolean("parallel", false),
            jobs = raw.optBoolean("jobs", false),
            explore = raw.optBoolean("explore", false),
        )
    }

    internal fun parseHistory(arr: JSONArray?): List<StudioLlmMessage> {
        if (arr == null) return emptyList()
        val out = ArrayList<StudioLlmMessage>()
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i) ?: continue
            val role = row.optString("role")
            if (role != "user" && role != "assistant") continue
            out.add(StudioLlmMessage(role, row.optString("content")))
        }
        return out
    }

    internal fun putIconField(target: JSONObject, iconJson: String?, touched: Boolean) {
        if (!touched && iconJson.isNullOrBlank()) return
        if (iconJson.isNullOrBlank()) {
            target.put("icon", JSONObject.NULL)
            return
        }
        try {
            target.put("icon", JSONObject(iconJson))
        } catch (_: Exception) {
            target.put("icon", iconJson)
        }
    }

    internal fun eventJson(type: String): JSONObject = JSONObject().put("type", type)

    internal fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    internal fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    companion object {
        internal const val TAG = "StudioAgent"
        internal val SAMPLE_EVENT_KEYS =
            listOf(
                "gate",
                "javaUsedMB",
                "javaMaxMB",
                "hotFileChars",
                "hotFileCount",
                "encodeUtf8Bytes",
                "histChars",
                "histFileArgChars",
                "histSlimArgChars",
                "previewLive",
                "pssMB",
                "availMB",
            )

        @Volatile
        var eventSink: ((JSONObject) -> Unit)? = null

        @Volatile
        private var instance: StudioAgentCore? = null

        fun init(
            context: Context,
            keepAlive: TaskKeepAliveCore,
            onDevice: LlmRuntime?,
            sink: (JSONObject) -> Unit,
        ): StudioAgentCore {
            val filesDir = context.applicationContext.filesDir
            DurableDataRoot.resolveAndMigrate(filesDir)
            StudioAppDisk.migrateAllLegacyAppFiles(filesDir)
            val core = instance ?: StudioAgentCore(context, keepAlive, onDevice).also { instance = it }
            eventSink = sink
            return core
        }

        fun get(): StudioAgentCore? = instance

        fun onTrimMemory(level: Int) {
            instance?.onTrimMemory(level)
        }

        fun hotCopyStats(): JSONObject =
            instance?.hotCopyStats()
                ?: JSONObject().put("studioHotFileCount", 0).put("studioHotFileChars", 0)

        fun clearEventSink() {
            eventSink = null
        }
    }
}

// The standalone loop finishes before Core has persisted the workspace.
internal fun coreLoopEvents(
    forward: (StudioAgentLoop.JSONObjectEvent) -> Unit,
): (StudioAgentLoop.JSONObjectEvent) -> Unit = { event ->
    if (event.type != "done") forward(event)
}

internal fun coreDoneEvent(result: StudioLoopResult): JSONObject {
    val done = JSONObject().put("type", "done").put("text", result.assistantSummary)
    if (result.endReason == "finished" && !result.finishNextSteps.isNullOrEmpty()) {
        val steps = JSONArray()
        result.finishNextSteps.forEach { steps.put(it) }
        done.put("nextSteps", steps)
    }
    return done
}
