package app.sepzok.plugin.compositioninput

/**
 * Password / PIN fields: host shows a built-in keyboard, claimed apps cannot
 * record or write. Uses raw InputType bits so JVM tests skip Robolectric.
 */
object EditorInfoSecrets {
    private const val TYPE_MASK_CLASS = 0x0000000f
    private const val TYPE_MASK_VARIATION = 0x00000ff0
    private const val TYPE_CLASS_TEXT = 0x00000001
    private const val TYPE_CLASS_NUMBER = 0x00000002
    private const val TYPE_TEXT_VARIATION_PASSWORD = 0x00000080
    private const val TYPE_TEXT_VARIATION_VISIBLE_PASSWORD = 0x00000090
    private const val TYPE_TEXT_VARIATION_WEB_PASSWORD = 0x000000e0
    private const val TYPE_NUMBER_VARIATION_PASSWORD = 0x00000010

    private val PASSWORD_HINTS =
        setOf(
            "password",
            "passwordAuto",
            "newPassword",
            "newPasswordAuto",
            "current-password",
            "new-password",
        )

    fun isSecretField(inputType: Int, autofillHints: Array<String>? = null): Boolean {
        if (autofillHints != null) {
            for (hint in autofillHints) {
                val key = hint.trim()
                if (key.isNotEmpty() && PASSWORD_HINTS.contains(key)) return true
            }
        }
        val klass = inputType and TYPE_MASK_CLASS
        val variation = inputType and TYPE_MASK_VARIATION
        return when (klass) {
            TYPE_CLASS_TEXT ->
                variation == TYPE_TEXT_VARIATION_PASSWORD ||
                    variation == TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                    variation == TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            TYPE_CLASS_NUMBER -> variation == TYPE_NUMBER_VARIATION_PASSWORD
            else -> false
        }
    }

    /** Number-class secret fields get the PIN pad; everything else is QWERTY. */
    fun isPinField(inputType: Int, autofillHints: Array<String>? = null): Boolean {
        if (!isSecretField(inputType, autofillHints)) return false
        return (inputType and TYPE_MASK_CLASS) == TYPE_CLASS_NUMBER
    }
}
