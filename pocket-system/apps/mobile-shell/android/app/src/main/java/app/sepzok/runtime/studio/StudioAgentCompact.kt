package app.sepzok.runtime.studio

object StudioAgentCompact {
    const val SUMMARY_HEAD = "【对话摘要】"
    const val LEGACY_CHECKPOINT_HEAD = "【压缩检查点】"
    const val CHECKPOINT_HEAD = SUMMARY_HEAD
    const val SUMMARY_NOT_NEW_TASK =
        "以下是更早对话的摘要，不是新的用户要求。不要从零重做。不要从零重读下列已列文件，除非要改那一处。"
    const val MAX_CHECKPOINT_REBUILDS = 2
    const val USEFUL_REDUCTION_RATIO = 0.1
    const val GROWTH_RESUME_RATIO = 0.2
    const val CONTEXT_FOLD_RATIO = 0.9
    const val HEADROOM_RATIO = 0.45
    const val KEEP_RECENT_CHAR_RATIO = 0.22
    const val MIN_KEEP_TOOL_TURNS = 2
    const val SUMMARY_CHAR_CAP = 4_000
    const val KEEP_RECENT_READS = 3
    const val KEEP_RECENT_TOOL_RESULTS = 8
    const val AGED_TOOL_RESULT_MAX_CHARS = 1_200

    data class CompactState(
        var rebuilds: Int = 0,
        var blocked: Boolean = false,
        var softSuppressed: Boolean = false,
        var blockedConversationChars: Int = 0,
    )

    data class ContextLayers(
        val prefix: Int,
        val summary: Int,
        val conversation: Int,
    )

    enum class CompactOutcome {
        Ok,
        EffortCap,
    }

    fun messageChars(message: StudioLlmMessage): Int = StudioAgentLoop.messageChars(message)

    fun estimateChars(messages: List<StudioLlmMessage>): Int = messages.sumOf { messageChars(it) }

    fun keepRecentCharsFor(hardBudget: Int): Int = maxOf(64, (hardBudget * KEEP_RECENT_CHAR_RATIO).toInt())

    fun isCheckpoint(content: String?): Boolean {
        val text = content?.trim().orEmpty()
        return text.startsWith(SUMMARY_HEAD) || text.startsWith(LEGACY_CHECKPOINT_HEAD)
    }

    fun measureContextLayers(messages: List<StudioLlmMessage>): ContextLayers {
        if (messages.isEmpty()) return ContextLayers(0, 0, 0)
        var i = 0
        var prefix = 0
        if (messages[0].role == "system") {
            prefix = messageChars(messages[0])
            i = 1
        }
        var summary = 0
        if (i < messages.size && isCheckpoint(messages[i].content)) {
            summary = messageChars(messages[i])
            i += 1
        }
        val conversation =
            if (i < messages.size) estimateChars(messages.subList(i, messages.size)) else 0
        return ContextLayers(prefix, summary, conversation)
    }

    fun shouldFoldConversation(
        layers: ContextLayers,
        hard: Int,
        foldRatio: Double = CONTEXT_FOLD_RATIO,
    ): Boolean {
        val budget = maxOf(1, hard - layers.prefix)
        val ratio = if (foldRatio > 0) foldRatio else CONTEXT_FOLD_RATIO
        return (layers.summary + layers.conversation).toDouble() / budget >= ratio
    }

    fun foldHeadroomCap(hard: Int, prefix: Int): Int {
        val keep = keepRecentCharsFor(hard)
        if (prefix > hard * HEADROOM_RATIO) return prefix + SUMMARY_CHAR_CAP + keep
        return (hard * HEADROOM_RATIO).toInt()
    }

    fun summaryCharCapFor(hard: Int, prefix: Int): Int {
        val keep = keepRecentCharsFor(hard)
        val cap = foldHeadroomCap(hard, prefix)
        return maxOf(16, minOf(SUMMARY_CHAR_CAP, cap - prefix - keep))
    }

    fun keepRecentCharsForHeadroom(hard: Int, prefix: Int): Int {
        val keep = keepRecentCharsFor(hard)
        val cap = foldHeadroomCap(hard, prefix)
        val summaryCap = summaryCharCapFor(hard, prefix)
        return maxOf(64, minOf(keep, maxOf(64, cap - prefix - summaryCap)))
    }

    fun countSummaries(messages: List<StudioLlmMessage>): Int =
        messages.count { isCheckpoint(it.content) }

    fun toolNameMap(messages: List<StudioLlmMessage>): Map<String, String> {
        val map = LinkedHashMap<String, String>()
        for (m in messages) {
            val calls = m.toolCalls ?: continue
            for (tc in calls) {
                if (tc.id.isNotEmpty()) map[tc.id] = tc.name
            }
        }
        return map
    }

    fun findToolTurnStarts(messages: List<StudioLlmMessage>): List<Int> {
        val starts = ArrayList<Int>()
        for (i in messages.indices) {
            if (messages[i].role == "assistant" && !messages[i].toolCalls.isNullOrEmpty()) {
                starts.add(i)
            }
        }
        return starts
    }

    fun ageReadResults(
        messages: MutableList<StudioLlmMessage>,
        keepRecentReads: Int,
    ): Boolean {
        val names = toolNameMap(messages)
        val reads = ArrayList<Int>()
        for (i in messages.indices) {
            val m = messages[i]
            if (m.role != "tool") continue
            if (names[m.toolCallId] == "read_file") reads.add(i)
        }
        if (reads.size <= keepRecentReads) return false
        val keep = reads.takeLast(keepRecentReads).toSet()
        var changed = false
        for (i in reads) {
            if (i in keep) continue
            val text = messages[i].content ?: continue
            if (text.startsWith("[已读 ")) continue
            val path =
                Regex("""// 文件\s+(\S+)""").find(text)?.groupValues?.getOrNull(1) ?: "未知文件"
            messages[i].content = "[已读 $path · 全文已压缩 · 需要时用 read_file offset 重读]"
            changed = true
        }
        return changed
    }

    fun truncateAgedTools(
        messages: MutableList<StudioLlmMessage>,
        keepRecent: Int,
        maxChars: Int,
    ): Boolean {
        val names = toolNameMap(messages)
        val tools = messages.indices.filter { messages[it].role == "tool" }
        if (tools.size <= keepRecent) return false
        val keep = tools.takeLast(keepRecent).toSet()
        var changed = false
        for (i in tools) {
            if (i in keep) continue
            val text = messages[i].content ?: continue
            if (text.startsWith("[已读 ") || text.startsWith("[已压缩 ")) continue
            if (text.length <= maxChars) continue
            val name = names[messages[i].toolCallId] ?: "tool"
            val head = text.take(160).replace(Regex("\\s+"), " ").trim()
            messages[i].content =
                "[已压缩 $name 结果 · 原 ${text.length} 字符 · 需要时重新调用该工具] $head…"
            changed = true
        }
        return changed
    }

    fun dropOldestToolTurns(
        messages: MutableList<StudioLlmMessage>,
        keepRecentTurns: Int,
        budget: Int,
    ): Boolean {
        var changed = false
        while (estimateChars(messages) > budget) {
            val starts = findToolTurnStarts(messages)
            if (starts.size <= keepRecentTurns) break
            val dropAt = starts[0]
            var end = dropAt + 1
            while (end < messages.size && messages[end].role == "tool") end += 1
            repeat(end - dropAt) { messages.removeAt(dropAt) }
            changed = true
        }
        return changed
    }

    fun findCutIndex(
        messages: List<StudioLlmMessage>,
        keepRecentChars: Int,
        minToolTurns: Int = MIN_KEEP_TOOL_TURNS,
    ): Int {
        val start = if (messages.firstOrNull()?.role == "system") 1 else 0
        if (messages.size <= start + 1) return -1
        val toolStarts = findToolTurnStarts(messages)
        val minIndexByTurns =
            if (minToolTurns > 0 && toolStarts.size >= minToolTurns) {
                toolStarts[toolStarts.size - minToolTurns]
            } else {
                start
            }
        fun snap(index: Int): Int {
            var cut = index
            while (cut > start && messages[cut].role == "tool") cut -= 1
            if (messages[cut].role == "tool") return -1
            return cut
        }
        var acc = 0
        for (i in messages.lastIndex downTo start) {
            acc += messageChars(messages[i])
            val cut = snap(i)
            if (cut < 0 || cut <= start) continue
            val enoughTurns = toolStarts.size < minToolTurns || cut <= minIndexByTurns
            if (acc >= keepRecentChars && enoughTurns) return cut
        }
        return -1
    }

    fun collectUserTexts(messages: List<StudioLlmMessage>): List<String> {
        val out = ArrayList<String>()
        for (m in messages) {
            if (m.role != "user") continue
            val text = m.content?.trim().orEmpty()
            if (text.isEmpty() || isCheckpoint(text)) continue
            if (text.startsWith("【更早的用户要求")) continue
            out.add(text)
        }
        return out
    }

    fun collectPaths(messages: List<StudioLlmMessage>): Pair<List<String>, List<String>> {
        val read = LinkedHashSet<String>()
        val modified = LinkedHashSet<String>()
        for (m in messages) {
            for (tc in m.toolCalls.orEmpty()) {
                val path = StudioAgentTools.workspacePathFromArgs(tc.arguments)
                if (path.isEmpty()) continue
                when (tc.name) {
                    "read_file", "grep_file" -> read.add(path)
                    "write_file", "edit_file", "delete_file" -> modified.add(path)
                }
            }
            val aged = Regex("^\\[已读\\s+(\\S+)").find(m.content ?: "")
            if (aged != null) read.add(aged.groupValues[1])
        }
        return read.toList() to modified.toList()
    }

    private fun clip(raw: String, max: Int): String {
        val text = raw.trim()
        if (text.isEmpty() || max <= 0) return ""
        return if (text.length > max) text.take(max) + "…" else text
    }

    private fun stripHeading(text: String): String =
        text.replace(Regex("^(【对话摘要】|【压缩检查点】)\\s*"), "").trim()

    fun buildCheckpoint(
        currentPrompt: String,
        earlierUsers: List<String>,
        taskBrief: String?,
        files: Map<String, String>,
        entry: String,
        lastAssistant: String,
        filesRead: List<String>,
        filesModified: List<String>,
        priorSummary: String = "",
        cap: Int = SUMMARY_CHAR_CAP,
    ): String {
        data class Step(
            val prompt: Int,
            val earlier: Int,
            val brief: Int,
            val last: Int,
            val files: Boolean,
            val prior: Int,
        )
        val steps =
            listOf(
                Step(800, 80, 800, 400, true, 800),
                Step(800, 80, 400, 200, false, 0),
                Step(800, 0, 200, 120, false, 0),
                Step(400, 0, 0, 0, false, 0),
                Step(160, 0, 0, 0, false, 0),
            )
        fun render(step: Step): String {
            val current = clip(currentPrompt, step.prompt).ifEmpty { "请继续当前工作。" }
            val earlier =
                earlierUsers
                    .map { it.replace(Regex("\\s+"), " ").take(step.earlier) }
                    .filter { it.isNotEmpty() && step.earlier > 0 && !current.startsWith(it.take(20)) }
                    .distinct()
                    .take(8)
            val fileSummary =
                if (step.files) {
                    files.keys.sorted().joinToString(", ") { path ->
                        "$path(${files[path]?.length ?: 0}B)"
                    }
                } else {
                    ""
                }
            val prior = clip(stripHeading(priorSummary), step.prior)
            val parts =
                mutableListOf(
                    "$SUMMARY_HEAD$SUMMARY_NOT_NEW_TASK",
                    "当前需求：\n$current",
                )
            if (earlier.isNotEmpty()) {
                parts.add("更早要求（若与后面冲突，以当前需求为准）：\n${earlier.joinToString("\n") { "- $it" }}")
            }
            if (!taskBrief.isNullOrBlank() && step.brief > 0) {
                parts.add("任务计划：\n${taskBrief.trim().take(step.brief)}")
            }
            if (prior.isNotEmpty()) parts.add("先前摘要：\n$prior")
            if (filesRead.isNotEmpty()) parts.add("已读文件：${filesRead.joinToString(", ")}")
            if (filesModified.isNotEmpty()) parts.add("已改文件：${filesModified.joinToString(", ")}")
            if (fileSummary.isNotEmpty()) {
                parts.add("工作区：入口 ${entry.ifEmpty { "index.html" }}；文件 $fileSummary")
            }
            if (lastAssistant.isNotBlank() && step.last > 0) {
                parts.add("最近进展：\n${lastAssistant.trim().take(step.last)}")
            }
            parts.add("写过文件后请 check_preview；做成一条就勾完成，做不到勾跳过并写 skipReason。todo/doing 未关不能 finish。用户点「就这样」由宿主结束本轮。")
            return parts.joinToString("\n\n")
        }
        var text = render(steps[0])
        for (step in steps) {
            text = render(step)
            if (text.length <= cap) return text
        }
        return if (text.length > cap) text.take(maxOf(0, cap - 1)) + "…" else text
    }

    fun rebuildWithCheckpoint(
        messages: MutableList<StudioLlmMessage>,
        currentPrompt: String,
        workspace: StudioWorkspace?,
        keepRecentChars: Int,
        lastAssistant: String = "",
        summaryCap: Int = SUMMARY_CHAR_CAP,
        minToolTurns: Int = MIN_KEEP_TOOL_TURNS,
    ): Boolean {
        val cut = findCutIndex(messages, keepRecentChars, minToolTurns)
        if (cut < 0) return false
        val system = messages.firstOrNull { it.role == "system" } ?: return false
        val bodyStart = if (messages.firstOrNull()?.role == "system") 1 else 0
        val span = messages.subList(bodyStart, cut).toList()
        val tail =
            messages.subList(cut, messages.size).filter { !isCheckpoint(it.content) }
        val (read, modified) = collectPaths(span)
        val earlier =
            collectUserTexts(span).filter { it.trim() != currentPrompt.trim() }
        val prior = span.firstOrNull { isCheckpoint(it.content) }?.content.orEmpty()
        val checkpoint =
            StudioLlmMessage(
                "user",
                buildCheckpoint(
                    currentPrompt = currentPrompt,
                    earlierUsers = earlier,
                    taskBrief = workspace?.taskBrief,
                    files = workspace?.allFiles() ?: emptyMap(),
                    entry = workspace?.entry ?: "index.html",
                    lastAssistant = lastAssistant,
                    filesRead = read,
                    filesModified = modified,
                    priorSummary = prior,
                    cap = summaryCap,
                ),
            )
        messages.clear()
        messages.add(system)
        messages.add(checkpoint)
        messages.addAll(tail)
        return true
    }

    fun applyBudget(
        messages: MutableList<StudioLlmMessage>,
        budget: Int,
        currentPrompt: String,
        workspace: StudioWorkspace?,
        state: CompactState,
        lastAssistant: String = "",
        shortCtx: StudioMinicpmShortCtx.Flags? = null,
    ): CompactOutcome {
        if (budget <= 0) return CompactOutcome.Ok
        if (shortCtx?.pairTrimHistory == true) {
            val trimAt =
                if (shortCtx.compactOnPressure) {
                    StudioMinicpmShortCtx.pressureBudget(budget)
                } else {
                    budget
                }
            dropOldestToolTurns(messages, 2, trimAt)
        }
        val soft = (budget * 0.85).toInt()
        val softFloor = (soft * 0.75).toInt()
        if (estimateChars(messages) > soft && !state.softSuppressed) {
            if (ageReadResults(messages, KEEP_RECENT_READS)) {
                state.softSuppressed = true
            }
        }
        if (estimateChars(messages) <= softFloor) state.softSuppressed = false

        var layers = measureContextLayers(messages)
        val foldRatio =
            if (shortCtx?.compactOnPressure == true) {
                StudioMinicpmShortCtx.PRESSURE_RATIO
            } else {
                CONTEXT_FOLD_RATIO
            }
        val skipPressure =
            shortCtx?.compactOnPressure == true &&
                StudioMinicpmShortCtx.hasOpenWriteFile(messages)
        var shouldFold =
            (!skipPressure && shouldFoldConversation(layers, budget, foldRatio)) ||
                estimateChars(messages) > budget
        if (!shouldFold) return CompactOutcome.Ok

        if (estimateChars(messages) > budget) {
            ageReadResults(messages, 0)
            truncateAgedTools(messages, KEEP_RECENT_TOOL_RESULTS, AGED_TOOL_RESULT_MAX_CHARS)
            dropOldestToolTurns(messages, 3, budget)
            truncateAgedTools(messages, 2, 400)
            dropOldestToolTurns(messages, 2, budget)
            layers = measureContextLayers(messages)
            shouldFold =
                (!skipPressure && shouldFoldConversation(layers, budget, foldRatio)) ||
                    estimateChars(messages) > budget
            if (!shouldFold) return CompactOutcome.Ok
        }

        val conv = layers.conversation
        if (state.blocked) {
            if (conv < Math.ceil(state.blockedConversationChars * (1 + GROWTH_RESUME_RATIO)).toInt()) {
                return if (state.rebuilds > 0 && estimateChars(messages) > budget) {
                    CompactOutcome.EffortCap
                } else {
                    CompactOutcome.Ok
                }
            }
            state.blocked = false
        }

        val preRebuild = estimateChars(messages)
        val snapshot = messages.toList()
        var keep = keepRecentCharsForHeadroom(budget, layers.prefix)
        var minTurns = MIN_KEEP_TOOL_TURNS
        val summaryCap = summaryCharCapFor(budget, layers.prefix)
        var rebuilt =
            rebuildWithCheckpoint(
                messages,
                currentPrompt,
                workspace,
                keep,
                lastAssistant,
                summaryCap,
                minTurns,
            )
        val headroom = foldHeadroomCap(budget, layers.prefix)
        while (rebuilt && estimateChars(messages) > headroom && (keep > 64 || minTurns > 0)) {
            keep = maxOf(64, keep / 2)
            minTurns = maxOf(0, minTurns - 1)
            messages.clear()
            messages.addAll(snapshot)
            val tighter =
                rebuildWithCheckpoint(
                    messages,
                    currentPrompt,
                    workspace,
                    keep,
                    lastAssistant,
                    summaryCap,
                    minTurns,
                )
            if (!tighter) {
                messages.clear()
                messages.addAll(snapshot)
                rebuilt =
                    rebuildWithCheckpoint(
                        messages,
                        currentPrompt,
                        workspace,
                        keepRecentCharsForHeadroom(budget, layers.prefix),
                        lastAssistant,
                        summaryCap,
                    )
                break
            }
            rebuilt = true
        }
        if (!rebuilt) {
            state.blocked = true
            state.blockedConversationChars = conv
            return if (state.rebuilds > 0 && estimateChars(messages) > budget) {
                CompactOutcome.EffortCap
            } else {
                CompactOutcome.Ok
            }
        }
        val after = estimateChars(messages)
        if (after > preRebuild * (1 - USEFUL_REDUCTION_RATIO)) {
            messages.clear()
            messages.addAll(snapshot)
            state.blocked = true
            state.blockedConversationChars = conv
            return if (state.rebuilds > 0 && estimateChars(messages) > budget) {
                CompactOutcome.EffortCap
            } else {
                CompactOutcome.Ok
            }
        }
        state.rebuilds += 1
        state.blocked = false
        state.blockedConversationChars = 0
        return CompactOutcome.Ok
    }
}
