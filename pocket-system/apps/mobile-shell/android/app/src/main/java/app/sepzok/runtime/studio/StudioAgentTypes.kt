package app.sepzok.runtime.studio

import java.io.File
import org.json.JSONArray
import org.json.JSONObject

data class StudioHistoryLookup(
    val filesDir: File,
    val appId: String,
    val context: android.content.Context? = null,
)

data class StudioLlmMessage(
    val role: String,
    var content: String?,
    val toolCallId: String? = null,
    val toolCalls: List<StudioToolCallJson>? = null,
    val images: List<String> = emptyList(),
    val reasoningContent: String? = null,
)

data class StudioHttpArgPiece(
    val kind: String,
    val text: String,
)

data class StudioToolCallJson(
    val id: String,
    val name: String,
    val arguments: String,
    val httpArgPieces: List<StudioHttpArgPiece> = emptyList(),
)

data class StudioLlmResponse(
    val content: String,
    val toolCalls: List<StudioToolCallJson>,
    val finishReason: String,
    val thinking: String = "",
)

data class StudioToolResult(
    val content: String,
    val isError: Boolean = false,
    val images: List<String> = emptyList(),
)

data class StudioLoopLimits(
    val maxTurns: Int?,
    val contextCharBudget: Int,
    val enableThinking: Boolean,
    val maxCheckPreview: Int?,
    /** null = unlimited; default 20 matches web MAX_RUN_TESTS_PER_RUN. */
    val maxRunTests: Int? = 20,
)

data class StudioLoopInput(
    val systemPrompt: String,
    val userPrompt: String,
    val history: List<StudioLlmMessage>,
    val files: MutableMap<String, String>,
    val entry: String,
    val name: String,
    val description: String,
    val tools: Set<String>,
    val limits: StudioLoopLimits,
    val workspaceTag: String,
    val requirePreview: Boolean,
    val requireTests: String,
    val createIdeaHintJson: String? = null,
    val locale: String = "zh-CN",
    val fileBackend: StudioFileBackend? = null,
    val retryNoToolTextOnce: Boolean = false,
    val skipEndCheck: Boolean = false,
    val maxParallelToolCalls: Int = ToolSchedule.DEFAULT_MAX_PARALLEL,
    val absorbJobs: Boolean = false,
    val taskBrief: String? = null,
    val createPlanJson: String? = null,
    val iconJson: String? = null,
    val recordDeclaration: String? = null,
    val recordContractVersion: Int? = null,
    val requestedCapabilitiesJson: String? = null,
    val quickActionsJson: String? = null,
    val packageKey: String? = null,
    val packageVersion: String? = null,
    /** Writeback Environment binding envId (local | peer:… | cloud:…). */
    val bindingEnvId: String? = null,
    val portsJson: String? = null,
    val appSpecJson: String? = null,
    val packId: String = "",
    val cloudApiBase: String = "",
    val userImages: List<String> = emptyList(),
    val canReadImages: Boolean = true,
    val shortCtx: StudioMinicpmShortCtx.Flags? = null,
    val ideaDiscussActive: Boolean = false,
)

data class StudioLoopResult(
    val endReason: String,
    val turns: Int,
    val assistantSummary: String,
    val files: Map<String, String>,
    val messages: List<StudioLlmMessage>,
    val toolCallsSeen: List<StudioToolCallJson>,
    val awaitingQuestion: String? = null,
    val awaitingOptions: List<String>? = null,
    val awaitingPurpose: String? = null,
    val awaitingOptionActions: List<String>? = null,
    val finishNextSteps: List<String>? = null,
)

interface StudioLlmClient {
    fun chat(
        messages: List<StudioLlmMessage>,
        tools: Set<String>,
        enableThinking: Boolean,
        toolChoice: String = "auto",
    ): StudioLlmResponse
}

fun interface StudioToolExecutor {
    fun execute(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
    ): StudioToolResult
}

class StudioWorkspace(
    val files: MutableMap<String, String>,
    var entry: String,
    var name: String,
    var description: String,
    val tools: Set<String>,
    val maxCheckPreview: Int?,
    val requirePreview: Boolean,
    val requireTests: String,
    val workspaceTag: String,
    var createIdeaHintJson: String? = null,
    val locale: String = "zh-CN",
    val packId: String = "",
    val maxRunTests: Int? = 20,
) {
    val workingSet = StudioWorkingSet(files)
    val readPaths = HashSet<String>()
    /** Paths that landed a truncated write prefix; next write_file must append=true. */
    val needsTruncatedAppendPaths = HashSet<String>()
    var checkPreviewCount = 0
    var interactPreviewCount = 0
    var interactPreviewScreenshotCount = 0
    var lastPreviewCheckOk = false
    var lastPreviewUnsupported = false
    var lastRunTestsOk = false
    var lastRunTestsUnsupported = false
    var lastRunTestsSuite: String? = null
    var runTestsCount = 0
    var mutatedThisRun = false
    var emitCreatePlan = false
    var startedUsable = false
    var finished = false
    var finishSummary = ""
    var finishNextSteps: List<String>? = null
    var awaitingQuestion: String? = null
    var awaitingOptions: List<String>? = null
    var awaitingPurpose: String? = null
    var awaitingOptionActions: List<String>? = null
    var liveQuestion: String? = null
    var liveOptions: List<String>? = null
    var liveAssumption: String? = null
    var taskBrief: String? = null
    var iconJson: String? = null
    var createPlanJson: String? = null
    var ideaDiscussActive: Boolean = false
    /** A write was held because the usable plan still waits for start (not an error). */
    var writeHeldForPlanStart: Boolean = false
    val pendingEditionWrites = mutableSetOf<String>()
    var ideaDiscussAdopted: Boolean = false
    /** This run's user prompt is the host start-making text. */
    var hostMakeFromPrompt: Boolean = false
    /** This run's raw user prompt (icon-change unlock; not sent to the model). */
    var lastUserPrompt: String = ""
    /** Absolute project root for coding mode; null = light-app files map. */
    var projectRootPath: String? = null
    /** Paths mutated this turn (show_diff). */
    val turnDiffPaths: MutableList<String> = ArrayList()
    val turnDiffBefore: MutableMap<String, String?> = LinkedHashMap()
    val turnDiffAfter: MutableMap<String, String?> = LinkedHashMap()
    var hostTokensJson: String? = null
    var navJson: String? = null
    var recordDeclaration: String? = null
    var recordContractVersion: Int? = null
    var requestedCapabilitiesJson: String? = null
    var quickActionsJson: String? = null
    var quickActionsTouched: Boolean = false
    var packageKey: String? = null
    var packageVersion: String? = null
    /** Writeback Environment binding envId (local | peer:… | cloud:…). */
    var bindingEnvId: String? = null
    var portsJson: String? = null
    var packageMetaTouched: Boolean = false
    var appSpecJson: String? = null
    var cloudApiBase: String = ""
    val pendingPartialWritePaths = HashSet<String>()

    fun file(path: String, markHot: Boolean = false): String? = workingSet.file(path, markHot)

    fun putFile(path: String, body: String) {
        workingSet.put(path, body)
    }

    fun removeFile(path: String) {
        workingSet.remove(path)
    }

    fun hasFile(path: String): Boolean = workingSet.contains(path)

    fun hasAnyFiles(): Boolean = workingSet.hasAny()

    fun allFiles(): Map<String, String> = workingSet.allFiles()

    fun replaceAllFiles(next: Map<String, String>) {
        workingSet.replaceAll(next)
    }

    fun noteTurnDiff(path: String) {
        if (path.isNotBlank() && path !in turnDiffPaths) turnDiffPaths.add(path)
    }

    fun noteTurnDiff(path: String, before: String?, after: String?) {
        if (path.isBlank()) return
        if (path !in turnDiffBefore) turnDiffBefore[path] = before
        turnDiffAfter[path] = after
        if (path !in turnDiffPaths) turnDiffPaths.add(path)
    }

    fun evictCold() {
        workingSet.evictCold(readPaths)
    }
}

fun JSONObject.optStringOrEmpty(key: String): String = optString(key, "").trim()

fun jsonStringMap(obj: JSONObject?): MutableMap<String, String> {
    val out = LinkedHashMap<String, String>()
    if (obj == null) return out
    val keys = obj.keys()
    while (keys.hasNext()) {
        val key = keys.next()
        out[key] = obj.optString(key, "")
    }
    return out
}

fun mapToJson(map: Map<String, String>): JSONObject {
    val obj = JSONObject()
    for ((k, v) in map) obj.put(k, v)
    return obj
}

fun jsonStringList(arr: JSONArray?): List<String> {
    if (arr == null) return emptyList()
    val out = ArrayList<String>(arr.length())
    for (i in 0 until arr.length()) {
        val s = arr.optString(i, "").trim()
        if (s.isNotEmpty()) out.add(s)
    }
    return out
}
