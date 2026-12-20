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
import app.sepzok.runtime.store.DurableDataRoot
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

internal class StudioAgentCoreOps(private val core: StudioAgentCore) {
    fun emitLoopEvent(state: RunState, ev: StudioAgentLoop.JSONObjectEvent) {
        val json = core.eventJson(ev.type)
        if (ev.text != null) json.put("text", ev.text)
        if (ev.turn != null) json.put("turn", ev.turn)
        if (ev.toolName != null) json.put("toolName", ev.toolName)
        if (ev.toolArgs != null) json.put("toolArgs", ev.toolArgs)
        if (ev.toolResult != null) json.put("toolResult", ev.toolResult)
        if (ev.isError != null) json.put("isError", ev.isError)
        if (ev.entry != null) json.put("entry", ev.entry)
        if (ev.name != null) json.put("name", ev.name)
        if (ev.toolName == "set_icon" && ev.icon.isNullOrBlank()) {
            json.put("icon", JSONObject.NULL)
        } else if (!ev.icon.isNullOrBlank()) {
            try {
                json.put("icon", JSONObject(ev.icon))
            } catch (_: Exception) {
                json.put("icon", ev.icon)
            }
        }
        if (ev.previewCheckOk != null) json.put("previewCheckOk", ev.previewCheckOk)
        if (ev.toolName == "update_task_brief") {
            json.put("taskBrief", ev.taskBrief ?: JSONObject.NULL)
        }
        StudioAgentEventLog.putCreatePlanField(json, ev.toolName, ev.createPlan)
        if (!ev.createPlan.isNullOrBlank()) {
            state.createPlanJson = ev.createPlan
            StudioAppDisk.writeCreatePlanMeta(core.context, state.appId, ev.createPlan)
        }
        if (ev.emitQuickActions) {
            if (ev.quickActions.isNullOrBlank() || ev.quickActions == "null") {
                json.put("quickActions", JSONObject.NULL)
                state.quickActionsJson = null
            } else {
                try {
                    json.put("quickActions", JSONArray(ev.quickActions))
                    state.quickActionsJson = ev.quickActions
                } catch (_: Exception) {
                    json.put("quickActions", JSONObject.NULL)
                    state.quickActionsJson = null
                }
            }
            persistDirty(state, emptyMap(), emptyList(), askMeta(state))
        }
        if (ev.emitPackageMeta) {
            if (ev.packageKey.isNullOrBlank()) {
                json.put("packageKey", JSONObject.NULL)
                state.packageKey = null
            } else {
                json.put("packageKey", ev.packageKey)
                state.packageKey = ev.packageKey
            }
            if (ev.packageVersion.isNullOrBlank()) {
                json.put("packageVersion", JSONObject.NULL)
                state.packageVersion = null
            } else {
                json.put("packageVersion", ev.packageVersion)
                state.packageVersion = ev.packageVersion
            }
            if (ev.ports.isNullOrBlank() || ev.ports == "null") {
                json.put("ports", JSONObject.NULL)
                state.portsJson = null
            } else {
                try {
                    json.put("ports", JSONArray(ev.ports))
                    state.portsJson = ev.ports
                } catch (_: Exception) {
                    json.put("ports", JSONObject.NULL)
                    state.portsJson = null
                }
            }
            persistDirty(state, emptyMap(), emptyList(), askMeta(state))
        }
        if (ev.question != null) json.put("question", ev.question)
        if (ev.purpose != null) json.put("purpose", ev.purpose)
        if (ev.options != null) {
            val arr = JSONArray()
            ev.options.forEach { arr.put(it) }
            json.put("options", arr)
        }
        if (ev.optionActions != null) {
            val arr = JSONArray()
            ev.optionActions.forEach { arr.put(it) }
            json.put("optionActions", arr)
        }
        if (!ev.nextSteps.isNullOrEmpty()) {
            val arr = JSONArray()
            ev.nextSteps.forEach { arr.put(it) }
            json.put("nextSteps", arr)
        }
        val nextAsk =
            StudioAgentAskMeta.applyEvent(
                type = ev.type,
                question = ev.question ?: ev.text,
                options = ev.options,
                purpose = ev.purpose,
                optionActions = ev.optionActions,
                prev = StudioAgentAskMeta.State(state.liveAsk, state.pendingAsk),
            )
        val askChanged =
            nextAsk.liveAsk != state.liveAsk || nextAsk.pendingAsk != state.pendingAsk
        state.liveAsk = nextAsk.liveAsk
        state.pendingAsk = nextAsk.pendingAsk
        if (ev.type == "studio_heap_compact") {
            compactNow(state, "loop_heap", ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW)
            return
        }
        var metaChanged = false
        if (ev.entry != null && ev.entry != state.entry) {
            state.entry = ev.entry
            metaChanged = true
        }
        if (ev.name != null && ev.name != state.name) {
            state.name = ev.name
            metaChanged = true
        }
        if (ev.toolName == "set_icon") {
            val nextIcon = ev.icon?.takeIf { it.isNotBlank() }
            if (nextIcon != state.iconJson || !state.iconTouched) {
                state.iconJson = nextIcon
                state.iconTouched = true
                metaChanged = true
            }
        } else if (!ev.icon.isNullOrBlank() && ev.icon != state.iconJson) {
            state.iconJson = ev.icon
            metaChanged = true
        }
        val restored = ev.type == "tool_end" && ev.toolName == "restore_app_version" && ev.isError != true
        if ((restored || ev.recordDeclaration != null) && ev.recordDeclaration != state.recordDeclaration) {
            state.recordDeclaration = ev.recordDeclaration
            metaChanged = true
        }
        if ((restored || ev.recordContractVersion != null) && ev.recordContractVersion != state.recordContractVersion) {
            state.recordContractVersion = ev.recordContractVersion
            metaChanged = true
        }
        if ((restored || ev.requestedCapabilities != null) && ev.requestedCapabilities != state.requestedCapabilitiesJson) {
            state.requestedCapabilitiesJson = ev.requestedCapabilities
            metaChanged = true
        }
        if (ev.appSpec != null && ev.appSpec != state.appSpecJson) {
            state.appSpecJson = ev.appSpec
            metaChanged = true
        }
        if (ev.files != null || ev.deletedPaths != null || ev.dirtyPaths != null) {
            ev.files?.let { patch ->
                captureAppVersionOnce(state, patch, ev.deletedPaths ?: emptyList())
                persistDirty(state, patch, ev.deletedPaths, askMeta(state))
                StudioAppDisk.persistDirty(core.context, state.appId, patch, ev.deletedPaths ?: emptyList())
                for ((path, body) in patch) {
                    state.files[path] = StudioWorkspaceCrossing.crossingBody(path, body)
                    state.input.files[path] = state.files[path] ?: body
                }
            }
            ev.deletedPaths?.let { paths ->
                val arr = JSONArray()
                for (path in paths) {
                    arr.put(path)
                    state.files.remove(path)
                    state.input.files.remove(path)
                }
                json.put("deletedPaths", arr)
                if (ev.files == null) {
                    captureAppVersionOnce(state, emptyMap(), paths)
                    persistDirty(state, emptyMap(), paths, askMeta(state))
                    StudioAppDisk.persistDirty(core.context, state.appId, emptyMap(), paths)
                }
            }
            val dirtyPaths = ev.dirtyPaths ?: ev.files?.keys?.toList()
            if (dirtyPaths != null) {
                val arr = JSONArray()
                for (path in dirtyPaths) arr.put(path)
                json.put("dirtyPaths", arr)
            }
            updateKeepAliveText(state, ev.toolName ?: ev.type)
        }
        val persistedFiles = ev.files != null || ev.deletedPaths != null
        if (!persistedFiles && (askChanged || metaChanged)) {
            persistDirty(state, emptyMap(), emptyList(), askMeta(state))
        }
        emit(state, json)
    }

    fun emit(state: RunState, json: JSONObject, terminalPhase: String? = null) {
        val seq = state.enqueueEvent(json, terminalPhase)
        val payload =
            JSONObject()
                .put("runId", state.runId)
                .put("seq", seq)
                .put("event", json)
        core.eventPush.submit(payload) { next -> StudioAgentCore.eventSink?.invoke(next) }
    }

    fun askMeta(state: RunState): JSONObject {
        val extra = JSONObject().put("phase", state.phase)
        StudioAgentAskMeta.toJson(state.liveAsk)?.let { extra.put("liveAsk", it) }
        StudioAgentAskMeta.toJson(state.pendingAsk)?.let { extra.put("pendingAsk", it) }
        return extra
    }

    fun persistMeta(state: RunState, extra: JSONObject): JSONObject {
        val meta =
            JSONObject()
                .put("runId", state.runId)
                .put("entry", state.entry)
                .put("name", state.name)
                .put("description", state.description)
                .put("packId", state.packId)
        core.putIconField(meta, state.iconJson, state.iconTouched)
        // Declared only; the host never infers capabilities from code.
        state.recordDeclaration?.let { meta.put("recordDeclaration",it) }
        state.recordContractVersion?.let { meta.put("recordContractVersion",it) }
        StudioHostCapabilities.parseArray(state.requestedCapabilitiesJson)?.let {
            meta.put("requestedCapabilities", it)
        }
        state.quickActionsJson?.let { raw ->
            try {
                meta.put("quickActions", JSONArray(raw))
            } catch (_: Exception) {
                /* keep prior */
            }
        }
        state.packageKey?.let { meta.put("packageKey", it) }
        state.packageVersion?.let { meta.put("packageVersion", it) }
        state.bindingEnvId?.let { envId ->
            meta.put("binding", JSONObject().put("envId", envId))
        }
        state.portsJson?.let { raw ->
            try {
                meta.put("ports", JSONArray(raw))
            } catch (_: Exception) {
                /* keep prior */
            }
        }
        state.appSpecJson?.let { raw ->
            try {
                meta.put("appSpec", JSONObject(raw))
            } catch (_: Exception) {
                /* keep prior */
            }
        }
        val extraKeys = extra.keys()
        while (extraKeys.hasNext()) {
            val key = extraKeys.next()
            meta.put(key, extra.get(key))
        }
        return meta
    }

    fun persist(state: RunState, files: Map<String, String>, extra: JSONObject) {
        core.store.writeSnapshot(state.runId, files, persistMeta(state, extra))
    }

    fun persistDirty(
        state: RunState,
        files: Map<String, String>?,
        deleted: List<String>?,
        extra: JSONObject,
    ) {
        core.store.writeDirty(
            state.runId,
            files ?: emptyMap(),
            deleted ?: emptyList(),
            persistMeta(state, extra),
        )
    }

    fun captureAppVersionOnce(
        state: RunState,
        patch: Map<String, String>,
        deleted: List<String>,
    ) {
        if (state.capturedAppVersion) return
        if (patch.isEmpty() && deleted.isEmpty()) return
        state.capturedAppVersion = true
        try {
            StudioAppVersions.captureOnPersist(
                core.context.applicationContext.filesDir,
                state.appId,
                patch,
                deleted,
            )
        } catch (_: Exception) {
            /* sidecar optional */
        }
    }

    fun provideFile(body: JSONObject): JSONObject {
        val runId = body.optString("runId").trim()
        val path = body.optString("path").trim()
        val state = core.runs[runId] ?: throw StudioRpcException(404, "未知 runId")
        val fileBody = if (body.isNull("body")) null else body.optString("body")
        state.fileGate.complete(path, fileBody)
        return JSONObject().put("runId", runId).put("path", path)
    }

    fun fillMissingFromJs(state: RunState) {
        val pending = ArrayList(state.missingPaths)
        state.missingPaths.clear()
        val backend = state.input.fileBackend
        for (path in pending) {
            if (state.aborted.get()) return
            if (state.input.files.containsKey(path)) continue
            if (backend?.exists(path) == true) continue
            state.fileGate.request(path)
            emit(state, core.eventJson("need_file").put("path", path))
            val body = state.fileGate.await(8)
            if (body == null) continue
            if (backend != null) backend.write(path, body)
            else StudioAppDisk.writeFile(core.context, state.appId, path, body)
        }
    }

    fun onTrimMemory(level: Int) {
        if (level < ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) return
        for (state in core.runs.values) {
            if (state.phase != "running") continue
            compactNow(state, "trim", level)
        }
    }

    fun hotCopyStats(): JSONObject {
        val out = JSONObject().put("studioHotFileCount", 0).put("studioHotFileChars", 0)
        var count = 0
        var chars = 0
        for (state in core.runs.values) {
            if (state.phase != "running") continue
            val row = state.hotCopyStats()
            count += row.optInt("studioHotFileCount")
            chars += row.optInt("studioHotFileChars")
        }
        return out.put("studioHotFileCount", count).put("studioHotFileChars", chars)
    }

    fun compactNow(state: RunState, reason: String, trimLevel: Int) {
        val now = System.currentTimeMillis()
        if (now - state.lastCompactAt < 2_000L) return
        state.lastCompactAt = now
        val heap = StudioHeapPressure.runtimeUsedAndMax()
        try {
            val toDisk =
                state.files.filterValues { !StudioWorkspaceCrossing.isExternalBinStub(it) }
            persistDirty(state, toDisk, emptyList(), askMeta(state))
            StudioAppDisk.persistDirty(core.context, state.appId, toDisk, emptyList())
            core.toolHost.destroyIdlePreview()
            state.files.clear()
            val released = listOf("preview_webview", "js_files")
            val gate = if (reason == "trim") "trim" else "compact"
            val sample =
                buildHeapSample(
                    state,
                    gate,
                    state.lastSampleMessages,
                    null,
                    state.lastEncodeUtf8Bytes,
                    released,
                    reason,
                    trimLevel,
                )
            NativeCrashLog.write(
                core.context,
                kind = "studio_heap_compact",
                message = reason,
                extra = JSONObject(sample.toString()),
            )
            val event =
                core.eventJson("studio_heap_compact")
                    .put("reason", reason)
                    .put("used", heap.first)
                    .put("max", heap.second)
                    .put("avail", heap.second - heap.first)
                    .put("trimLevel", trimLevel)
                    .put("runId", state.runId)
                    .put("appId", state.appId)
                    .put("released", JSONArray(released))
                    .put("hotCopies", 1)
            copySampleCounts(event, sample)
            emit(state, event)
        } catch (e: Throwable) {
            Log.w(StudioAgentCore.TAG, "studio heap compact failed; continuing", e)
        }
    }

    fun recordHeapSample(
        state: RunState,
        gate: String,
        messages: List<StudioLlmMessage>?,
        rawFileCalls: List<StudioToolCallJson>?,
        encodeUtf8Bytes: Int?,
    ) {
        if (messages != null) state.lastSampleMessages = messages
        if (encodeUtf8Bytes != null) state.lastEncodeUtf8Bytes = encodeUtf8Bytes
        if (!StudioHeapSample.shouldWriteJsonl(gate)) return
        try {
            val sample =
                buildHeapSample(
                    state,
                    gate,
                    messages,
                    rawFileCalls,
                    encodeUtf8Bytes ?: state.lastEncodeUtf8Bytes,
                    null,
                    null,
                    null,
                )
            StudioHeapSample.appendJsonl(
                StudioHeapSample.sampleFile(core.context.filesDir),
                sample.toString(),
            )
        } catch (e: Throwable) {
            Log.w(StudioAgentCore.TAG, "studio heap sample failed", e)
        }
    }

    fun buildHeapSample(
        state: RunState,
        gate: String,
        messages: List<StudioLlmMessage>?,
        rawFileCalls: List<StudioToolCallJson>?,
        encodeUtf8Bytes: Int?,
        released: List<String>?,
        reason: String?,
        trimLevel: Int?,
    ): JSONObject {
        val heap = StudioHeapPressure.runtimeUsedAndMax()
        val hot = state.hotCopyStats()
        val mem = processMemoryMb()
        val histFile =
            if (rawFileCalls != null) {
                StudioHeapSample.fileArgChars(rawFileCalls)
            } else {
                messages?.let { StudioHeapSample.histFileArgChars(it) }
            }
        val histSlim =
            if (rawFileCalls != null) {
                StudioHeapSample.slimArgChars(rawFileCalls)
            } else {
                messages?.let { StudioHeapSample.histSlimArgChars(it) }
            }
        return StudioHeapSample.toJson(
            StudioHeapSample.Fields(
                gate = gate,
                javaUsedMB = StudioHeapSample.bytesToMb(heap.first),
                javaMaxMB = StudioHeapSample.bytesToMb(heap.second),
                pssMB = mem.first,
                availMB = mem.second,
                hotFileCount = hot.optInt("studioHotFileCount"),
                hotFileChars = hot.optInt("studioHotFileChars"),
                histChars = messages?.let { StudioHeapSample.histChars(it) },
                histFileArgChars = histFile,
                histSlimArgChars = histSlim,
                encodeUtf8Bytes = encodeUtf8Bytes,
                previewLive = if (core.toolHost.previewLive()) 1 else 0,
                released = released,
                runId = state.runId,
                appId = state.appId,
                reason = reason,
                trimLevel = trimLevel,
            ),
        )
    }

    fun copySampleCounts(target: JSONObject, sample: JSONObject) {
        for (key in StudioAgentCore.SAMPLE_EVENT_KEYS) {
            if (sample.has(key)) target.put(key, sample.opt(key))
        }
    }

    fun processMemoryMb(): Pair<Int?, Int?> {
        return try {
            val am = core.context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val sys = ActivityManager.MemoryInfo()
            am.getMemoryInfo(sys)
            val proc = am.getProcessMemoryInfo(intArrayOf(Process.myPid()))
            val pss = if (proc.isNotEmpty()) proc[0].totalPss / 1024 else null
            val avail = (sys.availMem / StudioHeapSample.MB).toInt()
            pss to avail
        } catch (_: Throwable) {
            null to null
        }
    }

    fun startKeepAlive(state: RunState) {
        if (state.keepAliveToken != null) return
        val raw =
            core.keepAlive.rpc(
                "start",
                JSONObject()
                    .put("kind", TaskKeepAliveCore.KIND_STUDIO)
                    .put("title", core.context.getString(app.sepzok.runtime.R.string.task_keepalive_title_studio))
                    .toString(),
            )
        val env = JSONObject(raw)
        if (env.optBoolean("ok")) {
            state.keepAliveToken = env.optJSONObject("body")?.optString("token")
        }
    }

    fun stopKeepAlive(state: RunState) {
        val token = state.keepAliveToken ?: return
        state.keepAliveToken = null
        core.keepAlive.rpc("stop", JSONObject().put("token", token).toString())
    }

    fun updateKeepAliveText(state: RunState, text: String) {
        val token = state.keepAliveToken ?: return
        core.keepAlive.rpc(
            "update",
            JSONObject().put("token", token).put("text", text.take(80)).toString(),
        )
    }

}
