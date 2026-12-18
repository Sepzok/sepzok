package app.sepzok.runtime.lan

import app.sepzok.runtime.lan.generated.CapabilityRegistry
import java.io.File
import java.util.Base64
import java.util.UUID
import org.json.JSONObject

/**
 * Caller-side file handles for oversized blob fields.
 * The peer still returns base64. This cache is the only copy that crosses into the page.
 */
object DeliveryCache {
    const val INLINE_MAX = 48 * 1024
    const val MAX_FILES = 32
    const val MAX_BYTES = 64L * 1024L * 1024L
    const val HANDLE_PREFIX = "https://appassets.androidplatform.net/delivery/"

    fun clear(filesDir: File) {
        root(filesDir).deleteRecursively()
    }

    fun root(filesDir: File): File = File(filesDir, "delivery")

    fun write(filesDir: File, base64: String, contentType: String): String {
        // java.util.Base64 so JVM unit tests do not need Android Base64 stubs.
        val bytes = Base64.getDecoder().decode(base64)
        val id = UUID.randomUUID().toString().replace("-", "")
        val dir = root(filesDir)
        dir.mkdirs()
        File(dir, id).writeBytes(bytes)
        File(dir, "$id.type").writeText(contentType)
        evict(dir)
        return id
    }

    fun resolve(filesDir: File, id: String): File? {
        if (!id.matches(Regex("^[A-Za-z0-9]+$"))) return null
        val dir = root(filesDir).canonicalFile
        val target = File(dir, id).canonicalFile
        val prefix = dir.path + File.separator
        if (!target.path.startsWith(prefix)) return null
        if (!target.isFile) return null
        return target
    }

    fun contentType(filesDir: File, id: String): String {
        val meta = File(root(filesDir), "$id.type")
        return if (meta.isFile) meta.readText().trim().ifEmpty { "application/octet-stream" }
        else "application/octet-stream"
    }

    /** Strip oversized blob fields from the host-rpc JSON that returns to the page. */
    fun spill(filesDir: File, slot: String, res: JSONObject): JSONObject {
        val row = CapabilityRegistry.rows.find { it.id == slot } ?: return res
        val body = res.optJSONObject("body") ?: return res
        for (field in row.blobFields) {
            if (!body.has(field.field)) continue
            val raw = body.optString(field.field, "")
            if (raw.length <= INLINE_MAX) continue
            val id = write(filesDir, raw, field.contentType)
            body.remove(field.field)
            body.put("deliveryHandle", HANDLE_PREFIX + id)
            body.put("deliveryContentType", field.contentType)
        }
        return res
    }

    private fun evict(dir: File) {
        val files = dir.listFiles { f -> f.isFile && !f.name.endsWith(".type") }?.toMutableList()
            ?: return
        files.sortBy { it.lastModified() }
        var total = files.sumOf { it.length() }
        while (files.size > MAX_FILES || total > MAX_BYTES) {
            if (files.isEmpty()) break
            val oldest = files.removeAt(0)
            total -= oldest.length()
            oldest.delete()
            File(dir, oldest.name + ".type").delete()
        }
    }
}
