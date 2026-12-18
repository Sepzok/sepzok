package app.sepzok.runtime.ondevice

import org.json.JSONObject

/** Structured load-fail detail for settings test pages. Short headline stays on [error]. */
object OnDeviceLoadFail {
    const val HEADLINE_LLM = "模型没加载成功，请再试。"
    const val HEADLINE_IMAGE = "出图模型没加载成功，请再试。"

    fun fileSizeStage(actualBytes: Long, expectedBytes: Long): String? {
        if (expectedBytes <= 0L) return null
        if (actualBytes == expectedBytes) return null
        return "file_size"
    }

    fun format(
        stage: String,
        id: String,
        fileName: String,
        fileBytes: Long,
        expectedBytes: Long,
        nCtx: Int = 0,
        threads: Int = 0,
        availRamMb: Long = 0,
        totalRamMb: Long = 0,
        native: String = "",
    ): String {
        val parts = mutableListOf<String>()
        parts.add("stage=$stage")
        if (id.isNotBlank()) parts.add("id=$id")
        if (fileName.isNotBlank()) parts.add("file=$fileName")
        parts.add("bytes=$fileBytes/$expectedBytes")
        if (nCtx > 0) parts.add("nCtx=$nCtx")
        if (threads > 0) parts.add("threads=$threads")
        parts.add("ram=$availRamMb/${totalRamMb}MB")
        val nativeBit = native.trim().replace('\n', ' ')
        if (nativeBit.isNotEmpty()) parts.add("native=$nativeBit")
        return parts.joinToString(" ")
    }

    fun causeDetail(error: Throwable?): String? {
        if (error == null) return null
        val cause = error.cause?.message?.trim().orEmpty()
        if (cause.isNotEmpty() && cause != error.message) return cause.take(1024)
        val own = error.message?.trim().orEmpty()
        return own.takeIf { it.isNotEmpty() }?.take(1024)
    }

    fun putFields(
        obj: JSONObject,
        error: String?,
        code: String?,
        detail: String?,
    ): JSONObject {
        obj.put("error", error ?: "")
        if (!code.isNullOrBlank()) obj.put("code", code)
        if (!detail.isNullOrBlank()) obj.put("detail", detail)
        return obj
    }
}
