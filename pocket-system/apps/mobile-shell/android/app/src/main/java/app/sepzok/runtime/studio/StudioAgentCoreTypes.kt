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

internal data class AbsorbSnapshot(
    val parallel: Boolean,
    val jobs: Boolean,
    val explore: Boolean,
)

internal class RunState(
    val runId: String,
    var input: StudioLoopInput,
    val settings: JSONObject,
    val cloud: JSONObject,
    val packId: String,
    val appId: String,
    val toolSchemas: JSONArray,
    val harnessSessionId: String = "",
    val liveOutput: Boolean = true,
) {
    val lock = Any()
    val files = LinkedHashMap<String, String>()
    val events = ArrayList<BufferedEvent>()
    val aborted = AtomicBoolean(false)
    val liveInjects = ConcurrentLinkedQueue<String>()
    @Volatile var jobs: StudioAgentJobs? = null
    val missingPaths = ArrayList<String>()
    val fileGate = FileGate()
    var seq = 0
    @Volatile var phase = "running"
    var entry = input.entry
    var name = input.name
    var description = input.description
    var iconJson: String? = input.iconJson
    var iconTouched = false
    var recordDeclaration: String? = input.recordDeclaration
    var recordContractVersion: Int? = input.recordContractVersion
    var requestedCapabilitiesJson: String? = input.requestedCapabilitiesJson
    var createPlanJson: String? = input.createPlanJson
    var quickActionsJson: String? = input.quickActionsJson
    var packageKey: String? = input.packageKey
    var packageVersion: String? = input.packageVersion
    var bindingEnvId: String? = input.bindingEnvId
    var portsJson: String? = input.portsJson
    var appSpecJson: String? = input.appSpecJson
    var endReason = ""
    var assistantSummary = ""
    var keepAliveToken: String? = null
    var askGate: AskGate? = null
    var liveAsk: StudioAgentAskMeta.Ask? = null
    var pendingAsk: StudioAgentAskMeta.Ask? = null
    @Volatile var llm: StudioAgentLlm? = null
    var lastCompactAt = 0L
    @Volatile var lastSampleMessages: List<StudioLlmMessage>? = null
    @Volatile var lastEncodeUtf8Bytes: Int? = null
    var capturedAppVersion = false

    init {
        files.putAll(input.files)
    }

    // Publish the phase and cursor together with the event. Push runs outside this lock.
    fun enqueueEvent(json: JSONObject, terminalPhase: String? = null): Int =
        synchronized(lock) {
            seq += 1
            json.put("seq", seq)
            val ev = BufferedEvent(seq, json)
            val last = events.lastOrNull()
            if (StudioAgentEventBuffer.shouldReplaceLastLive(
                    last?.json?.optString("type"),
                    json.optString("type"),
                )
            ) {
                events[events.lastIndex] = ev
            } else {
                events.add(ev)
            }
            if (terminalPhase != null) phase = terminalPhase
            seq
        }

    fun eventSnapshot(afterSeq: Int?): JSONObject =
        synchronized(lock) {
            val pending = JSONArray()
            if (afterSeq != null) {
                for (ev in events) {
                    if (ev.seq > afterSeq) pending.put(ev.json)
                }
            }
            JSONObject()
                .put("runId", runId)
                .put("phase", phase)
                .put("seq", seq)
                .put("events", pending)
                .put("endReason", endReason)
                .put("assistantSummary", assistantSummary)
        }

    fun hotCopyStats(): JSONObject {
        var chars = 0
        for (body in files.values) chars += body.length
        return JSONObject()
            .put("studioHotFileCount", files.size)
            .put("studioHotFileChars", chars)
    }
}

internal class BufferedEvent(val seq: Int, val json: JSONObject)

internal class FileGate {
    private val lock = Any()
    @Volatile private var path: String = ""
    @Volatile private var body: String? = null
    @Volatile private var latch = java.util.concurrent.CountDownLatch(0)

    fun request(nextPath: String) {
        synchronized(lock) {
            path = nextPath
            body = null
            latch = java.util.concurrent.CountDownLatch(1)
        }
    }

    fun complete(forPath: String, value: String?) {
        synchronized(lock) {
            if (forPath != path) return
            body = value
            latch.countDown()
        }
    }

    fun await(seconds: Long): String? {
        latch.await(seconds, java.util.concurrent.TimeUnit.SECONDS)
        return body
    }
}

internal class AskGate {
    private val latch = java.util.concurrent.CountDownLatch(1)
    @Volatile private var answer: String? = null

    fun complete(value: String?) {
        answer = value
        latch.countDown()
    }

    fun await(): String? {
        latch.await()
        return answer
    }
}

internal class StudioRpcException(val status: Int, message: String) : Exception(message)

