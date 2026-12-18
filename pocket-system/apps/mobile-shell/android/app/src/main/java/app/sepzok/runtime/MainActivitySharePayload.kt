package app.sepzok.runtime

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Base64
import app.sepzok.plugin.LlmRuntimeBridge
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.Locale
import org.json.JSONObject

/** 系统分享入口：把 SEND / VIEW 收到的内容收成宿主 JSON。 */
internal object MainActivitySharePayload {
    /** Text / JSON package size cap (~4MB UTF-16 code units). */
    const val MAX_SHARE_CHARS = 4 * 1024 * 1024

    /** Binary image / outbound file size cap before base64. */
    const val MAX_SHARE_BYTES = 4 * 1024 * 1024

    fun buildSendPayload(activity: MainActivity, intent: Intent): String? {
        val declaredType = intent.type?.trim()?.lowercase(Locale.US).orEmpty()
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
        val stream = streamExtra(intent)
        val isImage = declaredType.startsWith("image/")

        if (isImage && stream != null) {
            val bytes =
                when (val result = readUriBytes(activity, stream)) {
                    is ByteRead.Ok -> result.bytes
                    ByteRead.TooLarge -> return shareErrorJson("too_large")
                    ByteRead.Failed -> return shareErrorJson("read_error")
                }
            val mime = if (declaredType.startsWith("image/")) declaredType else "image/jpeg"
            val name = stream.lastPathSegment
            return buildShareJson(
                mimeType = mime,
                text = text.takeIf { it.isNotEmpty() },
                url = ShareText.httpUrl(text),
                imageMime = mime,
                imageBase64 = Base64.encodeToString(bytes, Base64.NO_WRAP),
                imageName = name,
            )
        }

        if (
            stream != null &&
            (
                declaredType.contains("json") ||
                    declaredType == "application/octet-stream" ||
                    declaredType.isEmpty()
                )
        ) {
            val fileText = readUriText(activity, stream) ?: return shareErrorJson("read_error")
            if (fileText == MainActivity.SHARE_TOO_LARGE_MARKER) {
                return shareErrorJson("too_large")
            }
            if (fileText == MainActivity.SHARE_READ_ERROR_MARKER) {
                return shareErrorJson("read_error")
            }
            val body = text.ifEmpty { fileText }
            return buildShareJson(
                mimeType = declaredType.ifEmpty { "application/json" },
                text = body,
                url = ShareText.httpUrl(body),
                imageMime = null,
                imageBase64 = null,
                imageName = null,
            )
        }

        if (text.isNotEmpty()) {
            if (text.length > MAX_SHARE_CHARS) return shareErrorJson("too_large")
            return buildShareJson(
                mimeType = declaredType.ifEmpty { "text/plain" },
                text = text,
                url = ShareText.httpUrl(text),
                imageMime = null,
                imageBase64 = null,
                imageName = null,
            )
        }

        if (stream != null) {
            val fileText = readUriText(activity, stream) ?: return shareErrorJson("read_error")
            if (fileText == MainActivity.SHARE_TOO_LARGE_MARKER) {
                return shareErrorJson("too_large")
            }
            if (fileText == MainActivity.SHARE_READ_ERROR_MARKER) {
                return shareErrorJson("read_error")
            }
            return buildShareJson(
                mimeType = declaredType.ifEmpty { "text/plain" },
                text = fileText,
                url = ShareText.httpUrl(fileText),
                imageMime = null,
                imageBase64 = null,
                imageName = null,
            )
        }

        return null
    }

    fun buildShareJson(
        mimeType: String,
        text: String?,
        url: String?,
        imageMime: String?,
        imageBase64: String?,
        imageName: String?,
    ): String {
        val obj = JSONObject().put("mimeType", mimeType)
        if (!text.isNullOrEmpty()) obj.put("text", text)
        if (!url.isNullOrEmpty()) obj.put("url", url)
        if (!imageBase64.isNullOrEmpty()) {
            val image =
                JSONObject()
                    .put("mimeType", imageMime ?: "image/jpeg")
                    .put("base64", imageBase64)
            if (!imageName.isNullOrEmpty()) image.put("name", imageName)
            obj.put("image", image)
        }
        return obj.toString()
    }

    fun shareErrorJson(code: String): String = JSONObject().put("error", code).toString()

    fun streamExtra(intent: Intent): Uri? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
        }
    }

    fun readUriText(activity: MainActivity, uri: Uri): String? {
        return try {
            activity.contentResolver.openInputStream(uri)?.use { input ->
                val reader = BufferedReader(InputStreamReader(input, StandardCharsets.UTF_8))
                val sb = StringBuilder()
                val buf = CharArray(8 * 1024)
                var total = 0
                while (true) {
                    val n = reader.read(buf)
                    if (n < 0) break
                    total += n
                    if (total > MAX_SHARE_CHARS) {
                        return MainActivity.SHARE_TOO_LARGE_MARKER
                    }
                    sb.append(buf, 0, n)
                }
                sb.toString().trim().takeIf { it.isNotEmpty() }
            }
        } catch (_: Exception) {
            MainActivity.SHARE_READ_ERROR_MARKER
        }
    }

    private sealed class ByteRead {
        class Ok(val bytes: ByteArray) : ByteRead()

        data object TooLarge : ByteRead()

        data object Failed : ByteRead()
    }

    private fun readUriBytes(activity: MainActivity, uri: Uri): ByteRead {
        return try {
            activity.contentResolver.openInputStream(uri)?.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(16 * 1024)
                var total = 0
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    total += n
                    if (total > MAX_SHARE_BYTES) {
                        return ByteRead.TooLarge
                    }
                    out.write(buf, 0, n)
                }
                val bytes = out.toByteArray()
                if (bytes.isEmpty()) ByteRead.Failed else ByteRead.Ok(bytes)
            } ?: ByteRead.Failed
        } catch (_: Exception) {
            ByteRead.Failed
        }
    }

    fun maybeCaptureLlmImport(intent: Intent) {
        val uri = if (intent.action == Intent.ACTION_SEND) streamExtra(intent) else intent.data
        val name = uri?.lastPathSegment.orEmpty()
        val runtime = LlmRuntimeBridge.runtime
        if (name.endsWith(".gguf", ignoreCase = true) && runtime != null) {
            runtime.pendingImportUri = uri
        }
    }
}