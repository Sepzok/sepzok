package app.sepzok.runtime.studio

/**
 * Twin of src/lib/agent/syntaxGate.ts classic-runtime + host-capture checks.
 * srcdoc cannot run ESM / import maps / CDN Three.js.
 * Light-app iframe must not call getUserMedia / new MediaRecorder.
 */
object StudioClassicScriptGate {
    private val IMPORTMAP =
        Regex(
            """<script\b[^>]*\btype\s*=\s*(?:["']importmap["']|importmap)(?=[\s>])""",
            RegexOption.IGNORE_CASE,
        )
    private val MODULE_SCRIPT =
        Regex(
            """<script\b[^>]*\btype\s*=\s*(?:["']module["']|module)(?=[\s>])""",
            RegexOption.IGNORE_CASE,
        )
    private val ESM_IMPORT =
        Regex("""(?:^|[;\n])\s*import\s+(?:type\s+)?(?:[\w*{][\s\S]*?\sfrom\s+)?['"`][^'"`]+['"`]""")
    private val ESM_EXPORT =
        Regex("""(?:^|[;\n])\s*export\s+(?:default\s+|async\s+function\s+|function\s+|const\s+|let\s+|var\s+|\{)""")
    private val THREE_CDN =
        Regex(
            """https?://(?:unpkg\.com\/three(?:[@/]|)|cdn\.jsdelivr\.net/(?:npm/)?three(?:[@/]|)|cdnjs\.cloudflare\.com/ajax/libs/three/|threejs\.org/build/)""",
            RegexOption.IGNORE_CASE,
        )
    /** Call form only — comments saying「勿 getUserMedia」must still pass. */
    private val GET_USER_MEDIA_CALL = Regex("""\bgetUserMedia\s*\(""")
    private val MEDIA_RECORDER_NEW = Regex("""\bnew\s+MediaRecorder\b""")

    fun message(locale: String, voxel: Boolean = false): String =
        if (voxel) {
            if (locale == "en") {
                "The preview is about:srcdoc. Voxel worlds must not use Three.js / ESM / import maps. " +
                    "read_platform_example voxel-runtime and build with sepzok.voxel.current() placeStamp then lookAt; overlay is HUD only."
            } else {
                "预览是 about:srcdoc，方块世界不要用 Three.js / ESM / importmap。" +
                    "请 read_platform_example voxel-runtime，用 sepzok.voxel.current() 的 placeStamp 改地形再 lookAt；overlay 只写 HUD。"
            }
        } else if (locale == "en") {
            "The preview is about:srcdoc and cannot run ESM / import maps / CDN Three.js. " +
                "Use a classic script: <script src=\"./lib/three.min.js\"></script> then main.js; " +
                "do not import … from 'three'."
        } else {
            "预览是 about:srcdoc，不能跑 ESM / importmap / CDN Three.js。" +
                "请用经典脚本：<script src=\"./lib/three.min.js\"></script> 再引入 main.js；" +
                "不要 import … from 'three'。"
        }

    fun hostCaptureMessage(locale: String): String =
        if (locale == "en") {
            "Light apps must not call getUserMedia / MediaRecorder inside the iframe. " +
                "Use sepzok.speech.record / listen for mic; sepzok.camera for live view; sepzok.media for pick/scan. " +
                "read_platform_example speech-asr, speech-mic-level, or camera-preview."
        } else {
            "轻应用不能在 iframe 里 getUserMedia / MediaRecorder。" +
                "录音与电平用 sepzok.speech.record / listen；开镜用 sepzok.camera；选图/扫码用 sepzok.media。" +
                "请 read_platform_example speech-asr、speech-mic-level 或 camera-preview。"
        }

    fun violation(path: String, content: String): String? {
        val lower = path.lowercase().removePrefix("./")
        if (lower == "lib/three.min.js" || lower == "lib/three.js") return null
        if (!lower.endsWith(".js") && !lower.endsWith(".html") && !lower.endsWith(".htm")) {
            return null
        }
        val text = content
        if (IMPORTMAP.containsMatchIn(text) || MODULE_SCRIPT.containsMatchIn(text)) return "classic"
        if (THREE_CDN.containsMatchIn(text)) return "classic"
        if (ESM_IMPORT.containsMatchIn(text) || ESM_EXPORT.containsMatchIn(text)) return "classic"
        if (GET_USER_MEDIA_CALL.containsMatchIn(text) || MEDIA_RECORDER_NEW.containsMatchIn(text)) {
            return "host_capture"
        }
        return null
    }

    fun assertFile(path: String, content: String, workspace: StudioWorkspace) {
        when (violation(path, content)) {
            "classic" ->
                throw IllegalStateException(
                    message(workspace.locale, StudioVoxelIdentity.isVoxelWorkspace(workspace)),
                )
            "host_capture" ->
                throw IllegalStateException(hostCaptureMessage(workspace.locale))
            else -> Unit
        }
    }

    fun firstWorkspaceError(workspace: StudioWorkspace): String? {
        for ((path, body) in workspace.allFiles()) {
            when (val kind = violation(path, body)) {
                "classic" ->
                    return "$path：${message(workspace.locale, StudioVoxelIdentity.isVoxelWorkspace(workspace))}"
                "host_capture" ->
                    return "$path：${hostCaptureMessage(workspace.locale)}"
                else -> Unit
            }
        }
        return null
    }
}
