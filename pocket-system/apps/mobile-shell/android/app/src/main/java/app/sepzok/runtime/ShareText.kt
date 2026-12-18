package app.sepzok.runtime

/** Pure text rules for inbound and outbound share payloads. */
internal object ShareText {
    /** The trimmed text when it starts with an http or https scheme, otherwise null. */
    fun httpUrl(text: String): String? {
        val trimmed = text.trim()
        return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else null
    }

    fun safeFileName(raw: String): String {
        val base = raw.trim().ifEmpty { "share.bin" }
            .replace('\\', '_')
            .replace('/', '_')
            .replace("..", "_")
        return base.take(120).ifEmpty { "share.bin" }
    }
}
