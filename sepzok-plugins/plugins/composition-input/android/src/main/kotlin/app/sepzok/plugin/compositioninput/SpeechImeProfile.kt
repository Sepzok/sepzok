package app.sepzok.plugin.compositioninput

/** Clamp Studio-custom IME labels. Empty means use the built-in string. */
object SpeechImeProfile {
    const val TITLE_MAX = 16
    const val HOLD_MAX = 16
    const val HINT_MAX = 40

    fun sanitizeLabel(raw: String?, maxLen: Int): String {
        val t =
            raw
                ?.replace('\n', ' ')
                ?.replace('\r', ' ')
                ?.replace('\t', ' ')
                ?.replace(Regex(" +"), " ")
                ?.trim()
                .orEmpty()
        return if (t.length <= maxLen) t else t.substring(0, maxLen)
    }
}
