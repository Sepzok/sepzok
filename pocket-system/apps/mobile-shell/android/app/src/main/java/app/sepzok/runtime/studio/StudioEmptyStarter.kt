package app.sepzok.runtime.studio

/** Twin of src/lib/studio/emptyStarter.ts. */
object StudioEmptyStarter {
    const val ATTR = "data-pocket-empty-starter"
    private const val CURRENT_JS = "console.log('Sepzok app ready'"
    private const val LEGACY_JS = "console.log('Sepzok app ready'"
    const val STARTER_CSS =
        ":root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}"
    private val STUB_MAIN =
        Regex(
            """<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*</h1>\s*<p>[^<]*</p>\s*</main>""",
            RegexOption.IGNORE_CASE,
        )
    private val LOCAL_STYLES = Regex("""href\s*=\s*["']?(?:\.\./|\./)?styles\.css\b""", RegexOption.IGNORE_CASE)
    private val LOCAL_MAIN_JS = Regex("""src\s*=\s*["']?(?:\.\./|\./)?main\.js\b""", RegexOption.IGNORE_CASE)

    fun isEmpty(workspace: StudioWorkspace): Boolean {
        val paths = workspace.workingSet.allPaths()
        if (paths.isEmpty()) return false
        val html = workspace.file("index.html")
        if (html == null) {
            return paths.all { path ->
                val clean = StudioPlanFiles.clean(path)
                StudioPlanFiles.isPlanDoc(clean) || clean.startsWith("shared/")
            }
        }
        if (!STUB_MAIN.containsMatchIn(html)) return false
        if (html.contains(ATTR)) return true
        val js = workspace.file("main.js") ?: return false
        return js.contains(CURRENT_JS) || js.contains(LEGACY_JS)
    }

    fun previewGate(workspace: StudioWorkspace): String? {
        StudioVoxelIdentity.finishGate(workspace)?.let {
            return it
        }
        if (StudioVoxelIdentity.isVoxelWorkspace(workspace)) return null
        if (isEmpty(workspace)) {
            return if (workspace.locale == "en") {
                "This is still the blank starter page. write_file index.html / styles.css / main.js with a usable page first, then check_preview."
            } else {
                "还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js，做成能用的页面后再 check_preview。"
            }
        }
        return siblingIncomplete(workspace, finish = false)
    }

    fun unconfirmedPlanFinishGate(workspace: StudioWorkspace): String? {
        if (workspace.hasFile(StudioVoxelIdentity.PVOX)) return null
        if (StudioVoxelIdentity.hasRealOverlay(workspace)) return null
        if (StudioIdeaDiscuss.phase(workspace) != StudioIdeaDiscuss.CreateMakePhase.ready) {
            return null
        }
        return if (workspace.locale == "en") {
            "The plan is on the card. The user has not sent a making request yet. Do not finish by describing the plan in chat."
        } else {
            "计划在卡片上。用户尚未发出要做的需求。不要把计划写在对话里当作完成。"
        }
    }

    fun finishGate(workspace: StudioWorkspace): String? {
        unconfirmedPlanFinishGate(workspace)?.let {
            return it
        }
        val empty = isEmpty(workspace)
        val minicpm = StudioLoopDecide.isMinicpmFamily(workspace.packId)
        val making = isMaking(workspace)
        if (empty && (minicpm || making)) {
            if (StudioLoopDecide.isSuite(workspace.packId)) {
                return if (workspace.locale == "en") {
                    "This is still the blank starter page. Write a usable page first (write_file or paste complete fenced index.html / styles.css / main.js), then check_preview → finish."
                } else {
                    "还是空白起始页。请先写出能用的页面（write_file 或围栏贴齐 index.html / styles.css / main.js）再 check_preview → finish。"
                }
            }
            return if (workspace.locale == "en") {
                "This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish."
            } else {
                "还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。"
            }
        }
        if (!minicpm) return null
        return siblingIncomplete(workspace, finish = true)
    }

    private fun isMaking(workspace: StudioWorkspace): Boolean {
        val plan = StudioCreatePlan.parse(workspace.createPlanJson) ?: return false
        return plan.optLong("confirmedAt", 0L) > 0L ||
            plan.optLong("executeRequestedAt", 0L) > 0L
    }

    fun isPrefabFile(path: String, body: String): Boolean {
        val text = body
        return when (path) {
            "index.html" -> text.isBlank() || text.contains(ATTR) || STUB_MAIN.containsMatchIn(text)
            "main.js" -> text.isBlank() || text.contains(LEGACY_JS)
            "styles.css" -> text.isBlank() || text.trim() == STARTER_CSS
            else -> false
        }
    }

    /** Twin of emptyStarterEditRejectMessage — edit_file on prefab → write_file. */
    fun editRejectMessage(path: String, locale: String): String {
        return if (locale == "en") {
            "$path is still the blank starter. Use write_file to write the full file (unread overwrite is allowed on starter). Do not edit_file the stub."
        } else {
            "$path 仍是空白起始文件。请用 write_file 写出完整内容（起始文件可不经 read 覆盖）。不要用 edit_file 改桩代码。"
        }
    }

    fun dropPrefabOverlay(workspace: StudioWorkspace): List<String> {
        val dropped = mutableListOf<String>()
        for (path in listOf("index.html", "styles.css", "main.js")) {
            val body = workspace.file(path) ?: continue
            if (!isPrefabFile(path, body)) continue
            workspace.removeFile(path)
            dropped.add(path)
        }
        return dropped
    }

    @Suppress("UNUSED_PARAMETER")
    fun allowsUnreadOverwrite(packId: String, path: String, currentBody: String): Boolean {
        return isPrefabFile(path, currentBody)
    }

    private fun siblingIncomplete(workspace: StudioWorkspace, finish: Boolean): String? {
        val html = workspace.file("index.html") ?: return null
        val css = workspace.file("styles.css") ?: ""
        val js = workspace.file("main.js") ?: ""
        val needCss = LOCAL_STYLES.containsMatchIn(html) && isPrefabFile("styles.css", css)
        val needJs = LOCAL_MAIN_JS.containsMatchIn(html) && isPrefabFile("main.js", js)
        if (!needCss && !needJs) return null
        return if (workspace.locale == "en") {
            if (finish) {
                "The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview → finish."
            } else {
                "The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview."
            }
        } else {
            if (finish) {
                "页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview → finish。"
            } else {
                "页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview。"
            }
        }
    }
}
