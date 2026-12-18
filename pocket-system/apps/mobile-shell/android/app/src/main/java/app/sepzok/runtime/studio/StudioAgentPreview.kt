package app.sepzok.runtime.studio

/**
 * check_preview result assembly. Iframe/runtime errors force ok=false.
 * `unsupported=true` is never treated as a pass.
 */
object StudioAgentPreview {
    fun assemble(
        errors: List<String>,
        consoles: List<String> = emptyList(),
        srcdoc: String = "",
        unsupported: Boolean? = null,
    ): StudioPreviewResult {
        if (unsupported == true) {
            return StudioPreviewResult(
                ok = false,
                errors = errors,
                consoles = consoles,
                unsupported = true,
                srcdoc = srcdoc,
            )
        }
        return StudioPreviewResult(
            ok = errors.isEmpty(),
            errors = errors,
            consoles = consoles,
            unsupported = null,
            srcdoc = srcdoc,
        )
    }

    /** Injects the shared observe helpers (console ring + error probe). */
    fun buildSrcdoc(entryHtml: String): String {
        val html = entryHtml.ifBlank { "<!doctype html><title>empty</title>" }
        return StudioAgentHarness.inject(html, helpers = true)
    }

    fun formatCheck(
        ok: Boolean,
        waitMs: Int,
        errors: List<String>,
        consoles: List<String>,
    ): String {
        val log =
            if (consoles.isEmpty()) {
                ""
            } else {
                "运行日志（不计失败，供参考）：\n" + consoles.takeLast(30).joinToString("\n")
            }
        return if (ok) {
            listOf("预览通过（${waitMs}ms）", log).filter { it.isNotBlank() }.joinToString("\n")
        } else {
            listOf(
                "预览未通过",
                errors.joinToString("\n"),
                log,
            ).filter { it.isNotBlank() }.joinToString("\n")
        }
    }
}
