package app.sepzok.runtime.llm

import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDevicePackFile
import app.sepzok.plugin.OnDevicePackHostGate
import app.sepzok.runtime.ondevice.OnDevicePackLayout
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import app.sepzok.runtime.ondevice.OnDeviceShareKinds

/** Load gates for the generated on-device model catalog. */
object LlmModelManifest {
    data class PackFile(
        val path: String,
        val role: String,
        val sha256: String,
        val sizeBytes: Long,
    )

    data class ContextStep(
        val minTotalRamMb: Long? = null,
        val maxTotalRamMb: Long? = null,
        val nCtx: Int,
    )

    data class Entry(
        val id: String,
        val fileName: String,
        val sizeBytes: Long,
        val sha256: String,
        val minTotalRamMb: Long,
        val minAvailMb: Long,
        val inferenceKind: String,
        val packFiles: List<PackFile>,
        val modelScopeId: String,
        val skipPocketHost: Boolean = false,
        val skipCnMirror: Boolean = false,
        val kvPerTokenKb: Long = 3,
        val context: List<ContextStep> = emptyList(),
        val capabilityTier: String = "",
        val catalogOrder: Int = 0,
        val shortContext: Boolean = false,
        val emptyThinkPrefill: Boolean = false,
        val userSlotContext: Boolean = false,
        val replyDefault: Int = 0,
        val replyCap: Int = 0,
    ) {
        fun llmFileName(): String =
            packFiles.firstOrNull { it.role == "llm" }?.path ?: fileName

        fun mmprojFileName(): String =
            packFiles.firstOrNull { it.role == "mmproj" }?.path.orEmpty()

        fun downloadUrlsFor(file: PackFile): List<String> {
            val urls = mutableListOf<String>()
            if (!skipPocketHost) urls.add(pocketUrl(id, file.path))
            if (!skipCnMirror && modelScopeId.isNotBlank()) {
                urls.add(modelScopeUrl(modelScopeId, file.path))
            }
            return urls.filter { it.isNotBlank() }
        }

        fun toSpec(): OnDevicePackSpec =
            OnDevicePackSpec(
                id = id,
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-models/$id",
                files =
                    packFiles.map { file ->
                        OnDevicePackFile(
                            path = file.path,
                            urls = downloadUrlsFor(file),
                            sha256 = file.sha256,
                            sizeBytes = file.sizeBytes,
                        )
                    },
                bytes = sizeBytes,
                minAvailMb = minAvailMb,
                shareKind = OnDeviceShareKinds.LLM,
                markerText = sha256,
            )
    }

    private const val MS_BASE = "https://www.modelscope.cn/models"

    private fun pocketUrl(id: String, file: String): String =
        ToolModelBridge.packUrl(
            "ondevice-models/${java.net.URLEncoder.encode(id, Charsets.UTF_8.name())}/" +
                java.net.URLEncoder.encode(file, Charsets.UTF_8.name()),
        )

    private fun modelScopeUrl(repo: String, file: String): String {
        val encoded = java.net.URLEncoder.encode(file, Charsets.UTF_8.name())
        return "$MS_BASE/$repo/resolve/master/$encoded"
    }

    internal fun vl(
        id: String,
        llmFile: String,
        llmSize: Long,
        llmSha: String,
        mmprojFile: String,
        mmprojSize: Long,
        mmprojSha: String,
        minRam: Long,
        minAvail: Long,
        ms: String,
        skipPocketHost: Boolean = false,
        kvPerTokenKb: Long = 3,
        context: List<ContextStep> = emptyList(),
        capabilityTier: String = "",
        catalogOrder: Int = 0,
        shortContext: Boolean = false,
        emptyThinkPrefill: Boolean = false,
        userSlotContext: Boolean = false,
        replyDefault: Int = 0,
        replyCap: Int = 0,
    ): Entry {
        val files =
            listOf(
                PackFile(path = llmFile, role = "llm", sha256 = llmSha, sizeBytes = llmSize),
                PackFile(path = mmprojFile, role = "mmproj", sha256 = mmprojSha, sizeBytes = mmprojSize),
            )
        return Entry(
            id = id,
            fileName = llmFile,
            sizeBytes = llmSize + mmprojSize,
            sha256 = llmSha,
            minTotalRamMb = minRam,
            minAvailMb = minAvail,
            inferenceKind = "vision",
            packFiles = files,
            modelScopeId = ms,
            skipPocketHost = skipPocketHost,
            kvPerTokenKb = kvPerTokenKb,
            context = context,
            capabilityTier = capabilityTier,
            catalogOrder = catalogOrder,
            shortContext = shortContext,
            emptyThinkPrefill = emptyThinkPrefill,
            userSlotContext = userSlotContext,
            replyDefault = replyDefault,
            replyCap = replyCap,
        )
    }

    internal fun text(
        id: String,
        llmFile: String,
        llmSize: Long,
        llmSha: String,
        minRam: Long,
        minAvail: Long,
        ms: String,
        skipCnMirror: Boolean = false,
        skipPocketHost: Boolean = false,
        inferenceKind: String = "text",
        kvPerTokenKb: Long = 3,
        context: List<ContextStep> = emptyList(),
        capabilityTier: String = "",
        catalogOrder: Int = 0,
        shortContext: Boolean = false,
        emptyThinkPrefill: Boolean = false,
        userSlotContext: Boolean = false,
        replyDefault: Int = 0,
        replyCap: Int = 0,
    ): Entry {
        val files = listOf(PackFile(path = llmFile, role = "llm", sha256 = llmSha, sizeBytes = llmSize))
        return Entry(
            id = id,
            fileName = llmFile,
            sizeBytes = llmSize,
            sha256 = llmSha,
            minTotalRamMb = minRam,
            minAvailMb = minAvail,
            inferenceKind = inferenceKind,
            packFiles = files,
            modelScopeId = ms,
            skipCnMirror = skipCnMirror,
            skipPocketHost = skipPocketHost,
            kvPerTokenKb = kvPerTokenKb,
            context = context,
            capabilityTier = capabilityTier,
            catalogOrder = catalogOrder,
            shortContext = shortContext,
            emptyThinkPrefill = emptyThinkPrefill,
            userSlotContext = userSlotContext,
            replyDefault = replyDefault,
            replyCap = replyCap,
        )
    }

    fun isMinicpm(modelId: String): Boolean = find(modelId)?.shortContext == true

    fun minicpmOutputCap(nCtx: Int): Int = LlmContextBudget.outputCap(nCtx)

    fun replyTokens(modelId: String, totalRamMb: Long): Pair<Int, Int> {
        val entry =
            find(modelId) ?: ENTRIES.firstOrNull { it.userSlotContext }
                ?: throw IllegalStateException("还没有对话引擎")
        if (entry.shortContext) {
            val cap = LlmContextBudget.outputCap(nCtxFor(totalRamMb, entry.id))
            return cap to cap
        }
        if (entry.replyDefault < 8 || entry.replyCap < entry.replyDefault) {
            throw IllegalStateException("还没有对话引擎")
        }
        return entry.replyDefault to entry.replyCap
    }

    fun isToolModel(modelId: String): Boolean = find(modelId)?.inferenceKind == "tool"

    /** Runtime leftover after mmap'd weights + KV. Download keeps a larger reserve. */
    const val LOAD_RUNTIME_MB = 120L
    const val DOWNLOAD_RUNTIME_MB = 400L
    const val MAX_N_BATCH = 512

    fun nBatchFor(nCtx: Int): Int = minOf(nCtx.coerceAtLeast(1), MAX_N_BATCH)

    fun loadNeedMb(nCtx: Int, modelId: String, sizeBytes: Long): Long =
        sizeBytes / (1024 * 1024) + estimateKvMb(nCtx, modelId) + LOAD_RUNTIME_MB

    fun downloadNeedMb(nCtx: Int, modelId: String, sizeBytes: Long): Long =
        sizeBytes / (1024 * 1024) + estimateKvMb(nCtx, modelId) + DOWNLOAD_RUNTIME_MB

    /** `low_ram` / `low_avail`, or null when native load may proceed. */
    fun loadGateReason(totalRamMb: Long, availRamMb: Long, modelId: String): String? {
        val entry = find(modelId) ?: return "unknown_model"
        if (totalRamMb > 0 && totalRamMb < entry.minTotalRamMb) return "low_ram"
        val nCtx = nCtxFor(totalRamMb, modelId)
        val need = loadNeedMb(nCtx, modelId, entry.sizeBytes)
        if (availRamMb > 0 && availRamMb < need) return "low_avail"
        return null
    }

    val ENTRIES: List<Entry>
        get() = LlmModelManifestGenerated.ENTRIES

    val ALLOWED_HOSTS: Set<String>
        get() = OnDevicePackHostGate.hosts()

    /** Retired catalog ids — removed by one-time migrateCatalog (Qwen 3.5 refresh). */
    val LEGACY_CATALOG_IDS: Set<String> =
        setOf(
            "qwen25-05b",
            "qwen25-15b",
            "qwen3-06b",
            "qwen3-17b",
            "qwen3-vl-2b",
            "qwen25-vl-3b",
        )

    fun find(id: String): Entry? = ENTRIES.find { it.id == id }

    fun findByFileSha256(hex: String): Pair<Entry, PackFile>? {
        val normalized = hex.trim().lowercase()
        for (entry in ENTRIES) {
            for (file in entry.packFiles) {
                if (file.sha256.equals(normalized, ignoreCase = true)) {
                    return entry to file
                }
            }
        }
        return null
    }

    fun isAllowedUrl(url: String): Boolean = OnDevicePackHostGate.isAllowed(url)

    private fun matchContext(totalRamMb: Long, steps: List<ContextStep>): Int {
        for (step in steps) {
            val minOk = step.minTotalRamMb == null || totalRamMb >= step.minTotalRamMb
            val maxOk = step.maxTotalRamMb == null || totalRamMb <= step.maxTotalRamMb
            if (minOk && maxOk) return step.nCtx
        }
        return steps.last().nCtx
    }

    fun nCtxFor(totalRamMb: Long, modelId: String): Int {
        val steps = find(modelId)?.context.orEmpty()
        if (steps.isNotEmpty()) return matchContext(totalRamMb, steps)
        val slot = ENTRIES.firstOrNull { it.userSlotContext && it.context.isNotEmpty() }
        if (slot != null) return matchContext(totalRamMb, slot.context)
        throw IllegalStateException("还没有对话引擎")
    }

    fun estimateKvMb(nCtx: Int, modelId: String): Long {
        val listed = find(modelId)?.kvPerTokenKb
        val perTokenKb = listed ?: 3L
        return maxOf(32L, (nCtx * perTokenKb + 1023) / 1024)
    }
}
