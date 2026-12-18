package app.sepzok.runtime

import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.json.JSONObject

private const val SHARE_CACHE_DIR = "share"

/**
 * Outbound system share. JSON:
 * `{ text?, url?, title?, file?: { name, mimeType, base64 } }`
 * Returns `{ ok: true }` or `{ ok: false, error }`.
 */
fun MainActivity.shareOutbound(json: String): String {
    return try {
        val obj = JSONObject(json.ifBlank { "{}" })
        val text = obj.optString("text", "").trim()
        val url = obj.optString("url", "").trim()
        val title = obj.optString("title", "").trim().ifEmpty { getString(R.string.app_name) }
        val fileObj = obj.optJSONObject("file")

        val textBody = listOf(text, url).filter { it.isNotEmpty() }.joinToString("\n")
        var streamUri: Uri? = null
        var mime = "text/plain"

        if (fileObj != null) {
            val name = ShareText.safeFileName(fileObj.optString("name", "share.bin"))
            val fileMime = fileObj.optString("mimeType", "application/octet-stream")
                .trim()
                .lowercase(Locale.US)
                .ifEmpty { "application/octet-stream" }
            val b64 = fileObj.optString("base64", "")
            if (b64.isEmpty()) {
                return shareOutboundError("file.base64 为空")
            }
            val bytes = try {
                Base64.decode(b64, Base64.DEFAULT)
            } catch (_: Exception) {
                return shareOutboundError("file.base64 无效")
            }
            if (bytes.isEmpty()) {
                return shareOutboundError("文件内容为空")
            }
            if (bytes.size > MainActivitySharePayload.MAX_SHARE_BYTES) {
                return shareOutboundError("分享文件过大（超过约 4MB）")
            }
            clearShareCache()
            val dir = File(cacheDir, SHARE_CACHE_DIR).apply { mkdirs() }
            val outFile = File(dir, name)
            outFile.writeBytes(bytes)
            streamUri = FileProvider.getUriForFile(
                this,
                "$packageName.fileprovider",
                outFile,
            )
            mime = fileMime
        } else if (textBody.isEmpty()) {
            return shareOutboundError("分享内容为空")
        }

        val send = Intent(Intent.ACTION_SEND).apply {
            type = mime
            if (textBody.isNotEmpty()) {
                putExtra(Intent.EXTRA_TEXT, textBody)
            }
            if (streamUri != null) {
                putExtra(Intent.EXTRA_STREAM, streamUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                clipData = android.content.ClipData.newUri(contentResolver, title, streamUri)
            }
        }
        if (send.resolveActivity(packageManager) == null) {
            return shareOutboundError("无可用分享目标")
        }
        val chooser = Intent.createChooser(send, title).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val latch = CountDownLatch(1)
        var launchError: String? = null
        runOnUiThread {
            try {
                startActivity(chooser)
            } catch (err: Exception) {
                launchError = err.message ?: "系统分享失败"
            } finally {
                latch.countDown()
            }
        }
        if (!latch.await(5, TimeUnit.SECONDS)) {
            return shareOutboundError("启动系统分享超时")
        }
        if (launchError != null) {
            return shareOutboundError(launchError!!)
        }
        JSONObject().put("ok", true).toString()
    } catch (err: Throwable) {
        shareOutboundError(err.message ?: "系统分享失败")
    }
}

private fun MainActivity.shareOutboundError(message: String): String =
    JSONObject().put("ok", false).put("error", message).toString()

private fun MainActivity.clearShareCache() {
    val dir = File(cacheDir, SHARE_CACHE_DIR)
    if (!dir.exists()) return
    dir.listFiles()?.forEach { child ->
        try {
            child.delete()
        } catch (_: Exception) {
            // ignore
        }
    }
}
