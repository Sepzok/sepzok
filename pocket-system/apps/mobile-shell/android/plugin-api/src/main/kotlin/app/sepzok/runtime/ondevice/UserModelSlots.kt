package app.sepzok.runtime.ondevice

import android.content.Context
import android.net.Uri
import app.sepzok.plugin.SpeechPackInstall
import app.sepzok.runtime.llm.LlmOnDeviceException
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipInputStream

/**
 * User weight instances. Files stay under the host files dir.
 * Light apps never receive these paths.
 */
/** The chat engine plugin says which imported weights it can load. */
object UserSlotArch {
    var text: ((String) -> Boolean)? = null
    var vision: ((String) -> Boolean)? = null
    var promptProfile: ((String) -> String)? = null
    var context: ((Long, Boolean) -> Int)? = null

    fun allowText(arch: String): Boolean = text?.invoke(arch) == true

    fun allowVision(arch: String): Boolean = vision?.invoke(arch) == true

    fun profile(arch: String): String = promptProfile?.invoke(arch) ?: "user-slot"

    fun contextWindow(totalRamMb: Long, vision: Boolean): Int {
        val fn = context ?: throw LlmOnDeviceException(501, "还没有对话引擎", "engine_not_installed")
        return fn(totalRamMb, vision)
    }

    fun resetForTests() {
        text = null
        vision = null
        promptProfile = null
        context = null
    }
}

object UserModelSlots {
    private val idOk = Regex("^user-slot-[0-9a-f]{8,32}$")
    private const val CHAT_WEIGHT = "weight.gguf"
    private const val IMAGE_WEIGHT = "weight.safetensors"
    private const val VISION_PROJECTION = "mmproj.gguf"

    fun chatWeight(dir: File): File = File(dir, CHAT_WEIGHT)

    fun imageWeight(dir: File): File = File(dir, IMAGE_WEIGHT)

    fun visionProjection(dir: File): File = File(dir, VISION_PROJECTION)

    fun slotRoot(context: Context, id: String): File {
        requireId(id)
        return File(File(context.filesDir, "model-slots"), id)
    }

    fun install(context: Context, uri: Uri, draft: JSONObject): JSONObject {
        val id = draft.optString("id", "").trim()
        val type = draft.optString("type", "").trim()
        val role = draft.optString("role", "weight").trim().ifEmpty { "weight" }
        val name = draft.optString("name", "").trim().take(40)
        val prompt = draft.optString("prompt", "").take(2000)
        requireId(id)
        if (name.isEmpty()) throw LlmOnDeviceException(400, "请填写名称", "bad_name")
        if (role == "mmproj") return attachMmproj(context, uri, id)
        if (type !in setOf("text-to-text", "image-text-to-text", "text-to-image", "audio-to-text", "text-to-audio")) {
            throw LlmOnDeviceException(400, "没有这种槽位类型", "bad_type")
        }
        val dir = slotRoot(context, id)
        dir.mkdirs()
        val staged = File(dir, "incoming.bin")
        context.contentResolver.openInputStream(uri)?.use { input ->
            staged.outputStream().use { output -> input.copyTo(output) }
        } ?: throw LlmOnDeviceException(400, "打不开这个文件", "import_open")
        try {
            return when (type) {
                "text-to-text", "image-text-to-text" -> installGguf(dir, staged, id, type, name, prompt)
                "text-to-image" -> installSafetensors(dir, staged, id, name, prompt)
                else -> installSpeechZip(context, staged, id, type, name, prompt)
            }
        } finally {
            if (staged.exists()) staged.delete()
        }
    }

    fun readMeta(context: Context, id: String): JSONObject? {
        if (!idOk.matches(id)) return null
        val file = File(slotRoot(context, id), "slot.json")
        if (!file.isFile) return null
        return JSONObject(file.readText())
    }

    private fun attachMmproj(context: Context, uri: Uri, id: String): JSONObject {
        val meta = readMeta(context, id) ?: throw LlmOnDeviceException(404, "还没有这个槽位", "missing_slot")
        if (meta.optString("type") != "image-text-to-text") {
            throw LlmOnDeviceException(400, "这个槽位不需要识图投影", "bad_type")
        }
        val dir = slotRoot(context, id)
        val dest = visionProjection(dir)
        context.contentResolver.openInputStream(uri)?.use { input ->
            dest.outputStream().use { output -> input.copyTo(output) }
        } ?: throw LlmOnDeviceException(400, "打不开这个文件", "import_open")
        if (!isGguf(dest)) {
            dest.delete()
            throw LlmOnDeviceException(400, "识图投影要是 GGUF", "bad_magic")
        }
        meta.put("mmproj", true)
        File(dir, "slot.json").writeText(meta.toString())
        return publicMeta(meta)
    }

    private fun installGguf(
        dir: File,
        staged: File,
        id: String,
        type: String,
        name: String,
        prompt: String,
    ): JSONObject {
        val header = readPrefix(staged, 2 * 1024 * 1024)
        val arch = ggufArchitecture(header)
        if (type == "text-to-text" && !UserSlotArch.allowText(arch)) {
            throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        }
        if (type == "image-text-to-text" && !UserSlotArch.allowVision(arch)) {
            throw LlmOnDeviceException(400, "这个文件不能识图", "bad_arch")
        }
        val weight = chatWeight(dir)
        staged.renameTo(weight)
        val vision = headerHasVision(header)
        val meta =
            JSONObject()
                .put("id", id)
                .put("name", name)
                .put("type", type)
                .put("prompt", prompt)
                .put("arch", arch)
                .put("bytes", weight.length())
                .put("mmproj", vision)
        File(dir, "slot.json").writeText(meta.toString())
        return publicMeta(meta)
    }

    private fun installSafetensors(
        dir: File,
        staged: File,
        id: String,
        name: String,
        prompt: String,
    ): JSONObject {
        val head = readPrefix(staged, 16)
        if (head.size < 8) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_magic")
        var len = 0L
        for (i in 0 until 8) len = len or ((head[i].toLong() and 0xff) shl (8 * i))
        if (len <= 0 || len > 8L * 1024 * 1024) {
            throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_header")
        }
        val json = ByteArray(len.toInt())
        staged.inputStream().use { input ->
            if (input.skip(8) != 8L) {
                throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_header")
            }
            var filled = 0
            while (filled < json.size) {
                val n = input.read(json, filled, json.size - filled)
                if (n < 0) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_header")
                filled += n
            }
        }
        val text = String(json, Charsets.UTF_8).trim()
        if (!text.startsWith("{") || !text.endsWith("}") || !text.contains("\"")) {
            throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_header")
        }
        val weight = imageWeight(dir)
        staged.renameTo(weight)
        val meta =
            JSONObject()
                .put("id", id)
                .put("name", name)
                .put("type", "text-to-image")
                .put("prompt", prompt)
                .put("arch", "safetensors")
                .put("bytes", weight.length())
                .put("mmproj", false)
        File(dir, "slot.json").writeText(meta.toString())
        return publicMeta(meta)
    }

    private fun installSpeechZip(
        context: Context,
        staged: File,
        id: String,
        type: String,
        name: String,
        prompt: String,
    ): JSONObject {
        val names = SpeechPackInstall.tokenFileNames?.invoke().orEmpty()
        if (names.isEmpty()) {
            throw LlmOnDeviceException(400, "还没有语音引擎", "engine_not_installed")
        }
        val probe = readPrefix(staged, 256 * 1024)
        val latin = String(probe, Charsets.ISO_8859_1)
        if (
            probe.size < 2 ||
            probe[0] != 0x50.toByte() ||
            probe[1] != 0x4b.toByte() ||
            names.none { latin.contains(it) }
        ) {
            throw LlmOnDeviceException(400, "听写和朗读要带词表的压缩包", "pack_layout")
        }
        val dest = File(File(context.filesDir, "speech-packs"), id)
        if (dest.exists()) dest.deleteRecursively()
        dest.mkdirs()
        unzipSafe(staged, dest)
        if (dest.walkTopDown().none { it.isFile && names.contains(it.name) }) {
            dest.deleteRecursively()
            throw LlmOnDeviceException(400, "听写和朗读要带词表的压缩包", "pack_layout")
        }
        val meta =
            JSONObject()
                .put("id", id)
                .put("name", name)
                .put("type", type)
                .put("prompt", prompt)
                .put("arch", "speech")
                .put("bytes", staged.length())
                .put("mmproj", false)
        slotRoot(context, id).mkdirs()
        File(slotRoot(context, id), "slot.json").writeText(meta.toString())
        return publicMeta(meta)
    }

    fun publicMeta(meta: JSONObject): JSONObject =
        JSONObject()
            .put("id", meta.optString("id"))
            .put("name", meta.optString("name"))
            .put("type", meta.optString("type"))
            .put("arch", meta.optString("arch"))
            .put("bytes", meta.optLong("bytes"))
            .put("mmproj", meta.optBoolean("mmproj"))
            .put("prompt", meta.optString("prompt"))

    private fun readPrefix(file: File, max: Int): ByteArray {
        file.inputStream().use { input ->
            val out = ByteArray(max)
            var filled = 0
            while (filled < max) {
                val n = input.read(out, filled, max - filled)
                if (n < 0) break
                filled += n
            }
            return if (filled == max) out else out.copyOf(filled)
        }
    }

    private fun requireId(id: String) {
        if (!idOk.matches(id)) throw LlmOnDeviceException(400, "槽位编号无效", "bad_id")
    }

    private fun isGguf(file: File): Boolean {
        val magic = readPrefix(file, 4)
        return magic.size == 4 && magic[0] == 0x47.toByte() && magic[1] == 0x47.toByte() &&
            magic[2] == 0x55.toByte() && magic[3] == 0x46.toByte()
    }

    private fun ggufArchitecture(header: ByteArray): String {
        if (header.size < 24) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_magic")
        if (header[0] != 0x47.toByte() || header[1] != 0x47.toByte() || header[2] != 0x55.toByte() || header[3] != 0x46.toByte()) {
            throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_magic")
        }
        val key = "general.architecture".toByteArray(Charsets.UTF_8)
        val at = indexOf(header, key)
        if (at < 0) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        var i = at + key.size
        if (i + 4 > header.size) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        val vtype = u32(header, i)
        i += 4
        if (vtype != 8) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        if (i + 8 > header.size) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        val len = u32(header, i).coerceAtMost(64)
        i += 8
        if (i + len > header.size) throw LlmOnDeviceException(400, "这份引擎还不认识这个权重", "bad_arch")
        return String(header, i, len, Charsets.UTF_8).trim()
    }

    private fun headerHasVision(header: ByteArray): Boolean {
        val text = String(header, Charsets.ISO_8859_1)
        return text.contains(".vision.") || text.contains("vision.block")
    }

    private fun indexOf(hay: ByteArray, needle: ByteArray): Int {
        if (needle.isEmpty() || hay.size < needle.size) return -1
        outer@ for (i in 0..hay.size - needle.size) {
            for (j in needle.indices) {
                if (hay[i + j] != needle[j]) continue@outer
            }
            return i
        }
        return -1
    }

    private fun u32(buf: ByteArray, at: Int): Int {
        var v = 0
        for (i in 0 until 4) v = v or ((buf[at + i].toInt() and 0xff) shl (8 * i))
        return v
    }

    private fun unzipSafe(zip: File, dest: File) {
        var entries = 0
        var total = 0L
        ZipInputStream(zip.inputStream()).use { zis ->
            while (true) {
                val entry = zis.nextEntry ?: break
                entries += 1
                if (entries > 200) throw LlmOnDeviceException(400, "压缩包太大", "pack_layout")
                val name = entry.name.replace('\\', '/')
                if (name.startsWith("/") || name.contains("..")) {
                    throw LlmOnDeviceException(400, "压缩包路径无效", "pack_layout")
                }
                val out = File(dest, name)
                val canonDest = dest.canonicalPath
                if (!out.canonicalPath.startsWith(canonDest + File.separator) && out.canonicalPath != canonDest) {
                    throw LlmOnDeviceException(400, "压缩包路径无效", "pack_layout")
                }
                if (entry.isDirectory) {
                    out.mkdirs()
                } else {
                    out.parentFile?.mkdirs()
                    FileOutputStream(out).use { output ->
                        val buf = ByteArray(8192)
                        while (true) {
                            val n = zis.read(buf)
                            if (n < 0) break
                            total += n
                            if (total > 2L * 1024 * 1024 * 1024) {
                                throw LlmOnDeviceException(400, "压缩包太大", "pack_layout")
                            }
                            output.write(buf, 0, n)
                        }
                    }
                }
                zis.closeEntry()
            }
        }
    }
}
