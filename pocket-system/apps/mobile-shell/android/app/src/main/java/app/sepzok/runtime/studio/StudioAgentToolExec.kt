package app.sepzok.runtime.studio

import org.json.JSONArray
import org.json.JSONObject

internal object StudioAgentToolExec {
    fun execWrite(
        arguments: String,
        workspace: StudioWorkspace,
        syntaxChecker: StudioScriptSyntaxChecker? = null,
    ): StudioToolResult {
        var raw = arguments
        var recoveredPartial = false
        val args =
            try {
                StudioAgentTools.parseFileToolArgs(raw)
            } catch (_: Exception) {
                val recovered =
                    StudioToolCallParse.recoverTruncatedWriteFile(raw)
                        ?: throw IllegalStateException(
                            StudioFileToolShape.rejectMessage(
                                StudioFileToolShape.inspectWriteFileArgs(raw),
                                workspace.locale,
                            ),
                        )
                raw =
                    JSONObject()
                        .put("path", recovered.path)
                        .put("contents", recovered.content)
                        .toString()
                recoveredPartial = true
                StudioAgentTools.parseFileToolArgs(raw)
            }
        val shape = StudioFileToolShape.inspectWriteFileArgs(raw)
        val wrongType = StudioAgentTools.fileBodyWrongTypeReason(args)
        if (wrongType != null) throw IllegalStateException(wrongType)
        val pathEarly = StudioAgentTools.cleanPath(StudioAgentTools.workspacePathFromArgs(args))
        if (shape.rejectKind != null) {
            throw IllegalStateException(StudioFileToolShape.rejectMessage(shape, workspace.locale))
        }
        val content =
            shape.bodyText
                ?: throw IllegalStateException(StudioFileToolShape.rejectMessage(shape, workspace.locale))
        if (StudioAgentTools.isOmittedStub(content)) {
            throw IllegalStateException(
                StudioFileToolShape.rejectMessage(
                    shape.copy(rejectKind = "compressed_stub"),
                    workspace.locale,
                ),
            )
        }
        val path = pathEarly
        val append = args.optBoolean("append", false)
        val disk = StudioAgentToolFs.projectDiskRoot(workspace)
        if (disk != null) {
            val current =
                try {
                    StudioAgentToolFs.readProjectDiskFile(disk, path)
                } catch (_: Throwable) {
                    null
                }
            val existed = current != null
            val isPartial = recoveredPartial || workspace.pendingPartialWritePaths.remove(path)
            if (isPartial && existed) {
                throw IllegalStateException(StudioToolCopy.truncatedOverwrite(workspace.locale, path))
            }
            if (!isPartial && !append && workspace.needsTruncatedAppendPaths.contains(path)) {
                throw IllegalStateException(StudioToolCopy.mustAppendAfterTruncate(workspace.locale, path))
            }
            if (existed && !isPartial && !workspace.readPaths.contains(path)) {
                val action = if (append) "追加" else "覆盖"
                throw IllegalStateException("修改前须先 read_file（$action $path）。请先 read_file path=\"$path\"。")
            }
            val next = if (append && existed) current + content else content
            if (!isPartial) {
                try {
                    StudioScriptSyntaxGate.assertFile(path, next, syntaxChecker)
                } catch (err: IllegalStateException) {
                    if (!append) throw err
                    StudioAgentToolFs.writeProjectDiskFile(disk, path, next)
                    workspace.readPaths.add(path)
                    workspace.needsTruncatedAppendPaths.add(path)
                    StudioCreatePlan.markMutated(workspace, path)
                    workspace.noteTurnDiff(path, before = current, after = next)
                    return StudioToolResult(
                        StudioToolCopy.appendedSyntaxFail(
                            workspace.locale,
                            path,
                            err.message ?: "",
                        ),
                    )
                }
            }
            StudioAgentToolFs.writeProjectDiskFile(disk, path, next)
            workspace.readPaths.add(path)
            if (isPartial) {
                workspace.needsTruncatedAppendPaths.add(path)
            } else if (append) {
                workspace.needsTruncatedAppendPaths.remove(path)
            }
            StudioCreatePlan.markMutated(workspace, path)
            workspace.noteTurnDiff(path, before = current, after = next)
            return if (isPartial) {
                StudioToolResult(StudioToolCopy.wrotePartial(workspace.locale, path, next.length))
            } else {
                StudioToolResult("已写入 $path（${next.length} 字符）")
            }
        }
        val current = workspace.file(path)
        val existed = current != null
        val isPartial = recoveredPartial || workspace.pendingPartialWritePaths.remove(path)
        if (isPartial && existed) {
            throw IllegalStateException(StudioToolCopy.truncatedOverwrite(workspace.locale, path))
        }
        if (!isPartial && !append && workspace.needsTruncatedAppendPaths.contains(path)) {
            throw IllegalStateException(StudioToolCopy.mustAppendAfterTruncate(workspace.locale, path))
        }
        if (existed && !isPartial && !workspace.readPaths.contains(path)) {
            if (!StudioEmptyStarter.allowsUnreadOverwrite(workspace.packId, path, current.orEmpty())) {
                val action = if (append) "追加" else "覆盖"
                throw IllegalStateException("修改前须先 read_file（$action $path）。请先 read_file path=\"$path\"。")
            }
        }
        val next = if (append && existed) (workspace.file(path) ?: "") + content else content
        StudioAgentTools.assertWorkspaceFileBudget(path, next)
        StudioClassicScriptGate.assertFile(path, next, workspace)
        if (!isPartial) {
            val dropped =
                StudioHtmlIdPreserve.idsDroppedWhileReferenced(workspace.allFiles(), path, next)
            if (dropped.isNotEmpty()) {
                throw IllegalStateException(StudioHtmlIdPreserve.message(dropped, workspace.locale))
            }
            try {
                StudioScriptSyntaxGate.assertFile(path, next, syntaxChecker)
            } catch (err: IllegalStateException) {
                if (!append) throw err
                workspace.putFile(path, next)
                workspace.readPaths.add(path)
                workspace.needsTruncatedAppendPaths.add(path)
                StudioCreatePlan.markMutated(workspace, path)
                workspace.noteTurnDiff(path, before = current, after = next)
                return StudioToolResult(
                    StudioCreatePlan.appendOpenItemsReceipt(
                        StudioToolCopy.appendedSyntaxFail(
                            workspace.locale,
                            path,
                            err.message ?: "",
                        ),
                        workspace,
                    ),
                )
            }
        }
        val hadUsable = StudioCreatePlan.hasUsable(StudioCreatePlan.parse(workspace.createPlanJson))
        workspace.putFile(path, next)
        workspace.readPaths.add(path)
        StudioPlanFiles.applyWritten(workspace, path, next)?.let {
            workspace.removeFile(path)
            throw IllegalStateException(it)
        }
        if (StudioPlanFiles.isRun(path)) {
            StudioEventReduce.emitModelPlan(hadUsable, workspace.createPlanJson)
        }
        StudioCreatePlan.markMutated(workspace, path)
        workspace.noteTurnDiff(path, before = current, after = next)
        if (isPartial) {
            workspace.needsTruncatedAppendPaths.add(path)
            return StudioToolResult(StudioToolCopy.wrotePartial(workspace.locale, path, next.length))
        }
        if (append) {
            workspace.needsTruncatedAppendPaths.remove(path)
        }
        StudioFileToolShape.applyFirstWriteReveal(workspace, path, "")
        val hint = if (path == "db-schema.json" && !workspace.startedUsable) {
            StudioHostBridgeContract.storeSchemaRepair(next, workspace.locale == "en")
        } else null
        return StudioToolResult(
            (hint?.let { "$it\n" } ?: "") + StudioCreatePlan.appendOpenItemsReceipt(
                StudioAgentToolFs.withMissingHtmlIdNote(
                    StudioFileToolShape.successReceipt(
                        workspace.locale,
                        path,
                        next,
                        append,
                        existed,
                    ),
                    workspace,
                ),
                workspace,
            ),
        )
    }


    fun execSetMeta(arguments: String, workspace: StudioWorkspace): StudioToolResult {
        val args = StudioAgentTools.parseArgs(arguments)
        if (
            (args.has("name") && !args.isNull("name")) ||
                (args.has("description") && !args.isNull("description"))
        ) {
            return StudioToolResult(
                StudioIdeaDiscuss.identityBlockMessage(workspace.locale),
                isError = true,
            )
        }
        if (args.has("entry") && !args.isNull("entry")) {
            workspace.entry = StudioAgentTools.cleanPath(args.optString("entry"))
        }
        StudioHostBridgeContract.applySetMetaRequestedCapabilities(args, workspace)
        StudioHostBridgeContract.applySetMetaQuickActions(args, workspace)
        StudioHostBridgeContract.applySetMetaPackagePorts(args, workspace)
        return StudioToolResult(StudioToolCopy.metaUpdated(workspace.locale))
    }

    fun execUpdateTaskBrief(arguments: String, workspace: StudioWorkspace): StudioToolResult {
        val brief = StudioAgentTools.parseArgs(arguments).optString("brief").trim()
        if (brief.isEmpty()) {
            workspace.taskBrief = null
            return StudioToolResult(StudioToolCopy.briefCleared(workspace.locale))
        }
        val clipped = brief.take(StudioAgentTools.TASK_BRIEF_MAX_CHARS)
        val current = StudioCreatePlan.parse(workspace.createPlanJson)
        val hadUsable = StudioCreatePlan.hasUsable(current)
        val itemLines =
            clipped
                .split(Regex("\\n+"))
                .map { it.replace(Regex("^\\s*[-•*]\\s*"), "").trim() }
                .filter { it.length >= 2 }
        val incomingItems = if (itemLines.size <= 1) itemLines.size else itemLines.size - 1
        if (hadUsable && incomingItems < 2) {
            workspace.taskBrief = null
            return StudioToolResult(StudioToolCopy.briefKept(workspace.locale))
        }
        val next = StudioCreatePlan.applyBrief(current, clipped)
        workspace.createPlanJson = next.toString()
        workspace.taskBrief = null
        StudioEventReduce.emitModelPlan(hadUsable, workspace.createPlanJson)
        return StudioToolResult(
            StudioToolCopy.briefUpdated(
                workspace.locale,
                clipped.length,
                if (brief.length > StudioAgentTools.TASK_BRIEF_MAX_CHARS) StudioAgentTools.TASK_BRIEF_MAX_CHARS else null,
            ),
        )
    }

    fun execRequestHttpGateway(
        arguments: String,
        workspace: StudioWorkspace,
    ): StudioToolResult {
        val args = StudioAgentTools.parseArgs(arguments)
        // Ignore model-supplied credentials — user fills them in the host modal.
        val hint = args.optString("hint").trim()
        val suggestedId = args.optString("suggestedId").trim()
        val suggestedLabel = args.optString("suggestedLabel").trim()
        val suggestedBaseUrl = args.optString("suggestedBaseUrl").trim()
        val draft = JSONObject()
        if (suggestedId.isNotEmpty()) draft.put("id", suggestedId)
        if (suggestedLabel.isNotEmpty()) draft.put("label", suggestedLabel)
        if (suggestedBaseUrl.isNotEmpty()) draft.put("baseUrl", suggestedBaseUrl)
        if (hint.isNotEmpty()) draft.put("hint", hint)
        val question =
            if (hint.isNotEmpty()) {
                hint
            } else if (workspace.locale == "en") {
                "Add an HTTP connection to continue."
            } else {
                "请添加 HTTP 连接以继续。"
            }
        workspace.liveQuestion = null
        workspace.liveOptions = null
        workspace.liveAssumption = null
        workspace.awaitingQuestion = question
        workspace.awaitingOptions = null
        workspace.awaitingPurpose = "choice"
        // [0] host action id; [1] prefill JSON for Studio modal (not shown as a chip).
        workspace.awaitingOptionActions =
            listOf("studio.http_gateway.setup", draft.toString())
        workspace.finished = false
        workspace.finishSummary = ""
        StudioEventReduce.emitModelAsk()
        return StudioToolResult(StudioToolCopy.askPaused(workspace.locale, question))
    }


    internal fun askUserCopyNeedsRewrite(question: String, options: List<String> = emptyList()): String? =
        StudioAskUserCopy.needsRewrite(question, options)

    fun execAskUser(arguments: String, workspace: StudioWorkspace): StudioToolResult {
        val args = StudioAgentTools.parseArgs(arguments)
        val question = args.optString("question").trim()
        if (question.isEmpty()) throw IllegalStateException("question 不能为空")
        val thenIds = parseAskUserThen(args)
        val purposeRaw = args.optString("purpose")
        val purpose =
            when (purposeRaw) {
                "feedback" -> "feedback"
                "plan" -> "plan"
                "choice" -> "choice"
                else -> "choice"
            }
        val waitingUnconfirmed = StudioIdeaDiscuss.shouldBlockAskWhileWaiting(workspace)
        val confirmedEmpty = StudioIdeaDiscuss.shouldBlockAskAfterConfirm(workspace)
        if (
            StudioIdeaDiscuss.hostAskBlocked(
                purpose,
                thenIds,
                waitingUnconfirmed,
                confirmedEmpty,
            )
        ) {
            val message =
                if (waitingUnconfirmed) {
                    StudioIdeaDiscuss.unconfirmedAskBlockMessage(workspace.locale)
                } else {
                    StudioIdeaDiscuss.confirmedAskBlockMessage(workspace.locale)
                }
            return StudioToolResult(message, isError = true)
        }
        val options = parseAskUserOptions(args)
        askUserCopyNeedsRewrite(question, options)?.let { reason ->
            return StudioToolResult(reason, isError = true)
        }
        if (thenIds.isNotEmpty()) {
            if (options.isEmpty() || thenIds.size != options.size) {
                return StudioToolResult(StudioToolCopy.thenLengthMismatch(workspace.locale), isError = true)
            }
            if (thenIds.any { !StudioEventCatalog.isHostEmittable(it) }) {
                return StudioToolResult(StudioToolCopy.thenUnknownAction(workspace.locale), isError = true)
            }
        }
        if (purpose == "plan") {
            val assumption = args.optString("assumption").trim().ifEmpty { question }
            if (workspace.awaitingQuestion != null) {
                return StudioToolResult(StudioToolCopy.planAskIgnored(workspace.locale))
            }
            workspace.liveQuestion = question
            workspace.liveOptions = options.ifEmpty { null }
            workspace.liveAssumption = assumption
            return StudioToolResult(StudioToolCopy.planAskContinue(workspace.locale, assumption))
        }
        workspace.liveQuestion = null
        workspace.liveOptions = null
        workspace.liveAssumption = null
        workspace.awaitingQuestion = question
        workspace.awaitingOptions = if (purpose == "feedback") null else options.ifEmpty { null }
        workspace.awaitingPurpose = purpose
        workspace.awaitingOptionActions =
            if (purpose == "feedback" || thenIds.isEmpty()) null else thenIds
        workspace.finished = false
        workspace.finishSummary = ""
        StudioEventReduce.emitModelAsk()
        return StudioToolResult(StudioToolCopy.askPaused(workspace.locale, question))
    }

    internal fun parseAskUserThen(args: JSONObject): List<String> {
        if (!args.has("then") || args.isNull("then")) return emptyList()
        return when (val value = args.opt("then")) {
            is JSONArray -> jsonStringList(value)
            is String -> {
                val text = value.trim()
                if (text.startsWith("[")) {
                    try {
                        jsonStringList(JSONArray(text))
                    } catch (_: Exception) {
                        emptyList()
                    }
                } else {
                    emptyList()
                }
            }
            else -> emptyList()
        }
    }

    internal fun parseAskUserOptions(args: JSONObject): List<String> {
        if (!args.has("options") || args.isNull("options")) return emptyList()
        return when (val value = args.opt("options")) {
            is JSONArray -> jsonStringList(value).take(6)
            is String -> {
                val text = value.trim()
                if (text.isEmpty()) {
                    emptyList()
                } else if (text.startsWith("[")) {
                    try {
                        jsonStringList(JSONArray(text)).take(6)
                    } catch (_: Exception) {
                        splitAskOptionString(text)
                    }
                } else {
                    splitAskOptionString(text)
                }
            }
            else -> emptyList()
        }
    }

    internal fun splitAskOptionString(text: String): List<String> {
        val parts =
            text
                .split(Regex("""\s*(?:/|、|，|,|;|；|\|)\s*|\n+"""))
                .map { it.trim() }
                .filter { it.isNotEmpty() }
        return if (parts.size >= 2) parts.take(6) else emptyList()
    }

    fun execFinish(arguments: String, workspace: StudioWorkspace): StudioToolResult {
        if (workspace.awaitingQuestion != null) {
            return StudioToolResult(
                StudioToolCopy.finishIgnoredForAsk(workspace.locale),
                isError = true,
            )
        }
        val summary = StudioAgentTools.parseArgs(arguments).optString("summary").trim()
        StudioEmptyStarter.finishGate(workspace)?.let {
            return StudioToolResult(it, isError = true)
        }
        StudioVoxelIdentity.finishGate(workspace)?.let {
            return StudioToolResult(it, isError = true)
        }
        StudioHostBridgeContract.finishGate(workspace)?.let {
            return StudioToolResult(it, isError = true)
        }
        StudioCreatePlan.finishBlockReason(workspace)?.let {
            return StudioToolResult(it, isError = true)
        }
        StudioCreatePlan.finishItemsReason(workspace)?.let {
            return StudioToolResult(it, isError = true)
        }
        if (workspace.mutatedThisRun) {
            val plan = StudioCreatePlan.parse(workspace.createPlanJson)
            if (plan != null) {
                val sealed = StudioCreatePlan.seal(plan)
                workspace.createPlanJson = sealed.toString()
                StudioPlanFiles.persistTaskPlan(workspace, sealed)
            }
        }
        workspace.finished = true
        workspace.finishSummary = summary.ifEmpty { StudioToolCopy.defaultFinished(workspace.locale) }
        workspace.finishNextSteps =
            StudioFinishNextSteps.normalize(
                StudioAgentTools.parseArgs(arguments).optJSONArray("next_steps"),
                workspace.finishSummary,
                workspace.locale,
            )
        return StudioToolResult(
            StudioCreatePlan.appendOpenItemsReceipt(workspace.finishSummary, workspace),
        )
    }

    fun execCheckPreview(
        arguments: String,
        workspace: StudioWorkspace,
        preview: StudioPreviewRunner?,
    ): StudioToolResult {
        val max = workspace.maxCheckPreview
        if (max != null && workspace.checkPreviewCount >= max) {
            workspace.lastPreviewCheckOk = false
            return StudioToolResult("本轮 check_preview 已达上限（$max）。", isError = true)
        }
        StudioHostBridgeContract.prepareStarterRecords(workspace)
        workspace.checkPreviewCount += 1
        StudioEmptyStarter.previewGate(workspace)?.let {
            workspace.lastPreviewUnsupported = false
            workspace.lastPreviewCheckOk = false
            return StudioToolResult(it, isError = true)
        }
        if (StudioVoxelIdentity.allowsWorldOnlyPreview(workspace)) {
            workspace.lastPreviewUnsupported = false
            workspace.lastPreviewCheckOk = true
            StudioCreatePlan.tickPreviewIfReady(workspace)
            return StudioToolResult("预览通过")
        }
        StudioClassicScriptGate.firstWorkspaceError(workspace)?.let {
            workspace.lastPreviewUnsupported = false
            workspace.lastPreviewCheckOk = false
            return StudioToolResult(it, isError = true)
        }
        StudioHtmlIdPreserve.error(workspace.allFiles(), workspace.locale)?.let {
            workspace.lastPreviewUnsupported = false
            workspace.lastPreviewCheckOk = false
            return StudioToolResult(it, isError = true)
        }
        val runner = preview ?: throw IllegalStateException("check_preview 需要预览页")
        val waitMs = StudioAgentTools.parseArgs(arguments).optInt("waitMs", 500)
        val result = runner.run(workspace, workspace.entry, waitMs)
        if (result.unsupported == true) {
            workspace.lastPreviewUnsupported = true
            workspace.lastPreviewCheckOk = false
            return StudioToolResult(
                "预览未在 Chromium 中执行，不能当作通过。",
                isError = true,
            )
        }
        workspace.lastPreviewUnsupported = false
        workspace.lastPreviewCheckOk = result.ok
        if (result.ok) {
            StudioHostBridgeContract.finishGate(workspace)?.let {
                workspace.lastPreviewCheckOk = false
                return StudioToolResult(it, isError = true)
            }
            StudioCreatePlan.tickPreviewIfReady(workspace)
        }
        val body =
            StudioAgentPreview.formatCheck(
                result.ok,
                waitMs,
                result.errors,
                result.consoles,
            )
        return StudioToolResult(body, isError = !result.ok)
    }



    fun executeDataTool(
        name: String,
        arguments: String,
        workspace: StudioWorkspace,
        preview: StudioPreviewRunner? = null,
        http: StudioHttpRunner? = null,
        historyLookup: StudioHistoryLookup? = null,
        ideaComplete: StudioIdeaComplete? = null,
        syntaxChecker: StudioScriptSyntaxChecker? = null,
    ): StudioToolResult {
        return try {
            when (name) {
                "list_files" -> {
                    val disk = StudioAgentToolFs.projectDiskRoot(workspace)
                    if (disk != null) {
                        val names =
                            disk.listFiles()
                                ?.map { if (it.isDirectory) "${it.name}/" else it.name }
                                ?.sorted()
                                .orEmpty()
                        StudioToolResult(
                            if (names.isEmpty()) {
                                "项目根 ${disk.name}\n（空目录）"
                            } else {
                                "项目根 ${disk.name}\n" + names.joinToString("\n")
                            },
                        )
                    } else {
                        val lines =
                            workspace.workingSet.index()
                                .joinToString("\n") { "${it.path} (${it.chars})" }
                        StudioToolResult(lines.ifEmpty { "(empty)" })
                    }
                }
                "read_file" -> {
                    val args = StudioAgentTools.parseFileToolArgs(arguments)
                    val path = StudioAgentTools.workspacePathFromArgs(args)
                    val emptyPath = StudioAgentTools.invalidWorkspacePathReason(path)
                    if (emptyPath != null) {
                        return StudioToolResult(emptyPath, isError = true)
                    }
                    val resolved = StudioAgentTools.cleanPath(path)
                    val disk = StudioAgentToolFs.projectDiskRoot(workspace)
                    val text =
                        if (disk != null) {
                            StudioAgentToolFs.readProjectDiskFile(disk, resolved)
                        } else {
                            workspace.file(resolved, markHot = true)
                                ?: throw IllegalStateException(
                                    StudioToolCopy.fileMissing(workspace.locale, resolved),
                                )
                        }
                    workspace.readPaths.add(resolved)
                    val offset = if (args.has("offset")) args.optInt("offset") else null
                    val limit = if (args.has("limit")) args.optInt("limit") else null
                    StudioToolResult(StudioAgentTools.formatRead(resolved, text, offset, limit))
                }
                "grep_file" -> {
                    val args = StudioAgentTools.parseArgs(arguments)
                    val pattern = StudioAgentTools.workspaceQueryFromArgs(args)
                    if (pattern.isBlank()) throw IllegalStateException("pattern 不能为空")
                    val re = Regex(pattern)
                    val hits = ArrayList<String>()
                    for (path in workspace.workingSet.allPaths().sorted()) {
                        val text = workspace.file(path) ?: continue
                        text.lineSequence().forEachIndexed { i, line ->
                            if (re.containsMatchIn(line)) hits.add("$path:${i + 1}:$line")
                        }
                    }
                    StudioToolResult(
                        if (hits.isEmpty()) {
                            StudioToolCopy.noGrepMatch(workspace.locale)
                        } else {
                            hits.take(80).joinToString("\n")
                        },
                    )
                }
                "explore_readonly" -> {
                    val query = StudioAgentTools.parseArgs(arguments).optString("query").trim()
                    val index =
                        workspace.workingSet.index().joinToString("\n") { "${it.path} (${it.chars})" }
                    val grep =
                        if (query.isEmpty()) {
                            ""
                        } else {
                            val re = Regex(query)
                            val hits = ArrayList<String>()
                            for (path in workspace.workingSet.allPaths().sorted()) {
                                val text = workspace.file(path) ?: continue
                                text.lineSequence().forEachIndexed { i, line ->
                                    if (re.containsMatchIn(line)) hits.add("$path:${i + 1}:$line")
                                }
                            }
                            hits.take(8).joinToString("\n")
                        }
                    StudioToolResult(
                        listOf(
                            "只读摘要${if (query.isEmpty()) "" else "（$query）"}：${workspace.workingSet.index().size} 个文件。",
                            index.ifEmpty { "（空）" },
                            grep,
                        ).filter { it.isNotBlank() }.joinToString("\n"),
                    )
                }
                "write_file" -> execWrite(arguments, workspace, syntaxChecker)
                "edit_file" -> StudioAgentToolFs.execEdit(arguments, workspace, syntaxChecker)
                "delete_file" -> {
                    val path = StudioAgentTools.cleanPath(StudioAgentTools.workspacePathFromArgs(StudioAgentTools.parseFileToolArgs(arguments)))
                    val disk = StudioAgentToolFs.projectDiskRoot(workspace)
                    val before =
                        if (disk != null) {
                            try {
                                StudioAgentToolFs.readProjectDiskFile(disk, path)
                            } catch (_: Throwable) {
                                null
                            }
                        } else {
                            workspace.file(path)
                        }
                    if (disk != null) {
                        StudioAgentToolFs.deleteProjectDiskFile(disk, path)
                    } else {
                        if (!workspace.hasFile(path)) {
                            throw IllegalStateException(StudioToolCopy.fileMissing(workspace.locale, path))
                        }
                        workspace.removeFile(path)
                    }
                    workspace.needsTruncatedAppendPaths.remove(path)
                    StudioCreatePlan.markMutated(workspace, path)
                    workspace.noteTurnDiff(path, before = before, after = null)
                    StudioToolResult(StudioToolCopy.deleted(workspace.locale, path))
                }
                "rename_file" -> {
                    val args = StudioAgentTools.parseArgs(arguments)
                    val from = StudioAgentTools.cleanPath(args.optString("path"))
                    val to = StudioAgentTools.cleanPath(args.optString("to"))
                    if (from.isEmpty() || to.isEmpty()) {
                        throw IllegalStateException("需要 path 与 to")
                    }
                    if (from.contains("..") || to.contains("..")) {
                        throw IllegalStateException("路径越出项目根")
                    }
                    val root = workspace.projectRootPath
                    if (!root.isNullOrBlank()) {
                        val fromFile = java.io.File(root, from)
                        val toFile = java.io.File(root, to)
                        if (!fromFile.canonicalPath.startsWith(java.io.File(root).canonicalPath)) {
                            throw IllegalStateException("路径越出项目根")
                        }
                        if (!toFile.canonicalPath.startsWith(java.io.File(root).canonicalPath)) {
                            throw IllegalStateException("路径越出项目根")
                        }
                        if (!fromFile.exists()) throw IllegalStateException("文件不存在：$from")
                        toFile.parentFile?.mkdirs()
                        if (!fromFile.renameTo(toFile)) {
                            throw IllegalStateException("重命名失败")
                        }
                    } else {
                        if (!workspace.hasFile(from)) {
                            throw IllegalStateException(StudioToolCopy.fileMissing(workspace.locale, from))
                        }
                        val body = workspace.file(from) ?: ""
                        workspace.removeFile(from)
                        workspace.putFile(to, body)
                    }
                    val moved =
                        if (!root.isNullOrBlank()) {
                            java.io.File(root, to).readText()
                        } else {
                            workspace.file(to)
                        }
                    StudioCreatePlan.markMutated(workspace, to)
                    workspace.noteTurnDiff(from, before = moved, after = null)
                    workspace.noteTurnDiff(to, before = null, after = moved)
                    StudioToolResult("已重命名 $from → $to")
                }
                "run_command" -> {
                    val command = StudioAgentTools.parseArgs(arguments).optString("command").trim()
                    if (command.isEmpty()) throw IllegalStateException("命令不能为空")
                    val root = workspace.projectRootPath
                    if (root.isNullOrBlank()) {
                        throw IllegalStateException("run_command 仅用于项目工作区；还没有选择项目文件夹")
                    }
                    StudioProjectCommand.run(root, command)
                }
                "show_diff" -> StudioToolResult(StudioAgentToolFs.formatTurnDiff(workspace))
                "set_meta" -> execSetMeta(arguments, workspace)
                "update_task_brief" -> execUpdateTaskBrief(arguments, workspace)
                "ask_user" -> execAskUser(arguments, workspace)
                "request_http_gateway" -> execRequestHttpGateway(arguments, workspace)
                "finish" -> execFinish(arguments, workspace)
                "check_preview" -> execCheckPreview(arguments, workspace, preview)
                "fetch_web_page" -> {
                    val url = StudioAgentTools.parseArgs(arguments).optString("url").trim()
                    if (url.isEmpty() ||
                        !(url.startsWith("http://") || url.startsWith("https://"))
                    ) {
                        throw IllegalStateException("需要 url（http 或 https 链接）")
                    }
                    val body = http?.getText(url) ?: throw IllegalStateException("HTTP 不可用")
                    StudioToolResult(body.take(8_000))
                }
                else -> {
                    if (name in StudioAgentTools.KOTLIN_META_TOOLS) {
                        return StudioExtraTools.execute(
                            name,
                            arguments,
                            workspace,
                            historyLookup,
                            ideaComplete,
                        )
                    }
                    throw IllegalStateException("未知工具：$name")
                }
            }
        } catch (e: Exception) {
            StudioToolResult(e.message ?: e.javaClass.simpleName, isError = true)
        }
    }

}
