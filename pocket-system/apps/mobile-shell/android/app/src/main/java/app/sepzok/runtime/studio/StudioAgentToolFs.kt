package app.sepzok.runtime.studio

internal object StudioAgentToolFs {
    fun nearbySnippet(src: String, needle: String, radius: Int = 2): String {
        val idx = src.indexOf(needle)
        val lines = src.split("\n")
        if (idx < 0) {
            return lines.take(8).mapIndexed { i, l -> "${i + 1}|$l" }.joinToString("\n")
        }
        val before = src.substring(0, idx)
        val startLine = before.split("\n").size
        val from = maxOf(0, startLine - 1 - radius)
        val needleLines = needle.split("\n").size
        val to = minOf(lines.lastIndex, startLine - 1 + radius + needleLines)
        return lines.subList(from, to + 1).mapIndexed { i, l -> "${from + i + 1}|$l" }.joinToString("\n")
    }

    fun execEdit(
        arguments: String,
        workspace: StudioWorkspace,
        syntaxChecker: StudioScriptSyntaxChecker? = null,
    ): StudioToolResult {
        val args = StudioAgentTools.parseFileToolArgs(arguments)
        val path = StudioAgentTools.cleanPath(StudioAgentTools.workspacePathFromArgs(args))
        val pair =
            StudioAgentTools.workspaceEditPairFromArgs(args)
                ?: throw IllegalStateException(
                    StudioFileToolShape.editRejectMessage(
                        StudioFileToolShape.inspectEditFileArgs(arguments),
                        workspace.locale,
                    ),
                )
        if (StudioAgentTools.isOmittedStub(pair.oldText) || StudioAgentTools.isOmittedStub(pair.newText)) {
            throw IllegalStateException(StudioAgentTools.FILE_TOOL_OMITTED_STUB)
        }
        val oldText = pair.oldText
        val newText = pair.newText
        val replaceAll = args.optBoolean("replace_all", false)
        val disk = projectDiskRoot(workspace)
        if (disk != null) {
            val src = readProjectDiskFile(disk, path)
            if (StudioEmptyStarter.isPrefabFile(path, src)) {
                throw IllegalStateException(StudioEmptyStarter.editRejectMessage(path, workspace.locale))
            }
            if (!workspace.readPaths.contains(path)) {
                throw IllegalStateException("修改前须先 read_file（edit $path）。请先 read_file path=\"$path\"。")
            }
            val count = src.split(oldText).size - 1
            if (count == 0) {
                throw IllegalStateException(
                    "old_string 在 $path 中未找到。请先 read_file 确认内容后再 edit。\n附近内容：\n${nearbySnippet(src, oldText.take(40))}",
                )
            }
            if (!replaceAll && count > 1) {
                throw IllegalStateException(
                    "old_string 在 $path 中出现 $count 次，必须唯一。请扩大上下文，或设 replace_all=true。\n附近：\n${nearbySnippet(src, oldText)}",
                )
            }
            val next =
                if (replaceAll) src.replace(oldText, newText) else src.replaceFirst(oldText, newText)
            StudioScriptSyntaxGate.assertFile(path, next, syntaxChecker)
            writeProjectDiskFile(disk, path, next)
            workspace.needsTruncatedAppendPaths.remove(path)
            StudioCreatePlan.markMutated(workspace, path)
            workspace.noteTurnDiff(path, before = src, after = next)
            return StudioToolResult(StudioToolCopy.edited(workspace.locale, path, if (replaceAll) count else 1))
        }
        val src =
            workspace.file(path, markHot = true)
                ?: throw IllegalStateException(
                    StudioToolCopy.fileMissing(workspace.locale, path),
                )
        if (StudioEmptyStarter.isPrefabFile(path, src)) {
            throw IllegalStateException(StudioEmptyStarter.editRejectMessage(path, workspace.locale))
        }
        if (!workspace.readPaths.contains(path)) {
            throw IllegalStateException("修改前须先 read_file（edit $path）。请先 read_file path=\"$path\"。")
        }
        val count = src.split(oldText).size - 1
        if (count == 0) {
            throw IllegalStateException(
                "old_string 在 $path 中未找到。请先 read_file 确认内容后再 edit。\n附近内容：\n${nearbySnippet(src, oldText.take(40))}",
            )
        }
        if (!replaceAll && count > 1) {
            throw IllegalStateException(
                "old_string 在 $path 中出现 $count 次，必须唯一。请扩大上下文，或设 replace_all=true。\n附近：\n${nearbySnippet(src, oldText)}",
            )
        }
        val next = if (replaceAll) src.replace(oldText, newText) else src.replaceFirst(oldText, newText)
        StudioAgentTools.assertWorkspaceFileBudget(path, next)
        StudioClassicScriptGate.assertFile(path, next, workspace)
        val dropped = StudioHtmlIdPreserve.idsDroppedWhileReferenced(workspace.allFiles(), path, next)
        if (dropped.isNotEmpty()) {
            throw IllegalStateException(StudioHtmlIdPreserve.message(dropped, workspace.locale))
        }
        StudioScriptSyntaxGate.assertFile(path, next, syntaxChecker)
        val hadUsable = StudioCreatePlan.hasUsable(StudioCreatePlan.parse(workspace.createPlanJson))
        workspace.putFile(path, next)
        StudioPlanFiles.applyWritten(workspace, path, next)?.let {
            workspace.putFile(path, src)
            throw IllegalStateException(it)
        }
        if (StudioPlanFiles.isRun(path)) {
            StudioEventReduce.emitModelPlan(hadUsable, workspace.createPlanJson)
        }
        workspace.needsTruncatedAppendPaths.remove(path)
        StudioCreatePlan.markMutated(workspace, path)
        workspace.noteTurnDiff(path, before = src, after = next)
        return StudioToolResult(
            StudioCreatePlan.appendOpenItemsReceipt(
                withMissingHtmlIdNote(
                    StudioToolCopy.edited(workspace.locale, path, if (replaceAll) count else 1),
                    workspace,
                ),
                workspace,
            ),
        )
    }

    internal fun formatTurnDiff(workspace: StudioWorkspace): String {
        val paths = workspace.turnDiffPaths
        if (paths.isEmpty()) return "本轮尚无文件改动"
        return buildString {
            append("本轮改动（${paths.size}）")
            for (path in paths) {
                append("\n--- ")
                append(path)
                append('\n')
                append(lineDiff(workspace.turnDiffBefore[path], workspace.turnDiffAfter[path]))
            }
        }
    }

    fun clipDiffLine(line: String): String {
        if (line.length <= 200) return line
        return line.substring(0, 200) + "…（${line.length} 字符）"
    }

    fun lineDiff(before: String?, after: String?): String {
        if (before == null && after == null) return "（未记下正文）"
        val left = before?.split('\n') ?: emptyList()
        val right = after?.split('\n') ?: emptyList()
        val out = ArrayList<String>()
        val count = maxOf(left.size, right.size)
        var index = 0
        while (index < count && out.size < 80) {
            val removed = if (index < left.size) left[index] else null
            val added = if (index < right.size) right[index] else null
            if (removed != added) {
                if (removed != null) out.add("- ${clipDiffLine(removed)}")
                if (added != null) out.add("+ ${clipDiffLine(added)}")
            }
            index += 1
        }
        if (out.isEmpty()) return "（正文未变）"
        return out.joinToString("\n")
    }

    fun projectDiskRoot(workspace: StudioWorkspace): java.io.File? {
        val root = workspace.projectRootPath?.trim().orEmpty()
        if (root.isEmpty()) return null
        return java.io.File(root)
    }

    fun assertUnderProjectRoot(root: java.io.File, target: java.io.File) {
        val rootCanon = root.canonicalPath
        val targetCanon = target.canonicalPath
        if (!targetCanon.startsWith(rootCanon)) {
            throw IllegalStateException("路径越出项目根")
        }
    }

    fun readProjectDiskFile(root: java.io.File, rel: String): String {
        if (rel.contains("..")) throw IllegalStateException("路径越出项目根")
        val file = java.io.File(root, rel)
        assertUnderProjectRoot(root, file)
        if (!file.isFile) throw IllegalStateException(StudioToolCopy.fileMissing("zh", rel))
        return file.readText()
    }

    fun writeProjectDiskFile(root: java.io.File, rel: String, contents: String) {
        if (rel.contains("..")) throw IllegalStateException("路径越出项目根")
        val file = java.io.File(root, rel)
        assertUnderProjectRoot(root, file.parentFile ?: file)
        file.parentFile?.mkdirs()
        file.writeText(contents)
    }

    fun deleteProjectDiskFile(root: java.io.File, rel: String) {
        if (rel.contains("..")) throw IllegalStateException("路径越出项目根")
        val file = java.io.File(root, rel)
        assertUnderProjectRoot(root, file)
        if (!file.exists()) throw IllegalStateException(StudioToolCopy.fileMissing("zh", rel))
        if (!file.deleteRecursively()) throw IllegalStateException("删除失败：$rel")
    }

    fun withMissingHtmlIdNote(receipt: String, workspace: StudioWorkspace): String {
        val note =
            StudioHtmlIdPreserve.missingNote(
                StudioHtmlIdPreserve.missingIds(workspace.allFiles()),
                workspace.locale,
            ) ?: return receipt
        val nl = receipt.indexOf('\n')
        if (nl < 0) return "$receipt\n$note"
        return receipt.substring(0, nl) + "\n" + note + receipt.substring(nl)
    }

}
