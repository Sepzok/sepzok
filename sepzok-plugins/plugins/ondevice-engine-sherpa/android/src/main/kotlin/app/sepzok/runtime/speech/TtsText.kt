package app.sepzok.runtime.speech

/**
 * Split long TTS input so Piper/Kokoro stay under the per-call timeout
 * and do not build one multi-megabyte WAV on the JS bridge thread.
 * Cap matches cloud `TTS_TEXT_MAX_CHARS`.
 */
object TtsText {
    const val MAX_CHARS = 2000
    const val CHUNK_CHARS = 240

    fun split(text: String, maxChars: Int = CHUNK_CHARS): List<String> {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return emptyList()
        if (trimmed.length <= maxChars) return listOf(trimmed)
        val parts = mutableListOf<String>()
        val sentences = trimmed.split(SENTENCE_BREAK)
        val buf = StringBuilder()
        for (raw in sentences) {
            val piece = raw.trim()
            if (piece.isEmpty()) continue
            if (piece.length > maxChars) {
                flush(buf, parts)
                var i = 0
                while (i < piece.length) {
                    val end = (i + maxChars).coerceAtMost(piece.length)
                    parts.add(piece.substring(i, end))
                    i = end
                }
                continue
            }
            if (buf.isNotEmpty() && buf.length + piece.length > maxChars) {
                flush(buf, parts)
            }
            buf.append(piece)
        }
        flush(buf, parts)
        return parts
    }

    private fun flush(buf: StringBuilder, parts: MutableList<String>) {
        if (buf.isEmpty()) return
        parts.add(buf.toString())
        buf.clear()
    }

    private val SENTENCE_BREAK = Regex("(?<=[。！？.!?;；\\n])")
}
