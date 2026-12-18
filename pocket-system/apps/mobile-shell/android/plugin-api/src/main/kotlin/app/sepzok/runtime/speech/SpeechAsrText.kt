package app.sepzok.runtime.speech

/**
 * Drop known ASR caption hallucinations. Real short replies like 谢谢 / 嗯 stay.
 */
object SpeechAsrText {
    private val exact =
        setOf(
            "谢谢观看",
            "感谢观看",
            "谢谢收看",
            "请订阅",
            "字幕志愿者",
            "thanks for watching",
            "thank you for watching",
            "thanks for listening",
            "please subscribe",
            "please like and subscribe",
            "null",
            "【音乐】",
            "[音乐]",
            "(音乐)",
            "（音乐）",
        )

    private val foldedExact =
        setOf(
            "thanksforwatching",
            "thankyouforwatching",
            "thanksforlistening",
            "pleasesubscribe",
        )

    fun sanitize(text: String): String {
        val raw = TAG_RE.replace(text, "").trim()
        if (raw.isEmpty()) return ""
        val folded = fold(raw)
        if (folded.isEmpty()) return ""
        if (exact.contains(raw) || exact.contains(raw.lowercase()) || exact.contains(folded)) {
            return ""
        }
        if (foldedExact.contains(folded)) return ""
        if (CAPTION_RE.containsMatchIn(raw) || PUNCT_ONLY.matches(raw) || MUSIC_NOTES.matches(raw)) {
            return ""
        }
        return raw
    }

    private fun fold(text: String): String =
        TAG_RE.replace(text, "")
            .lowercase()
            .replace(FOLD_PUNCT, "")

    private val TAG_RE = Regex("""<\|[^|]*\|>""")
    private val FOLD_PUNCT = Regex("""[\s.。,，!！?？~…·'"`“”‘’]+""")
    private val CAPTION_RE =
        Regex(
            """^(字幕(由|志愿者)|thanks for watching\b|thank you for watching\b|please subscribe\b)""",
            RegexOption.IGNORE_CASE,
        )
    private val PUNCT_ONLY = Regex("""^[\s.。,，!！?？~…·]+$""")
    private val MUSIC_NOTES = Regex("""^♪+$""")
}
