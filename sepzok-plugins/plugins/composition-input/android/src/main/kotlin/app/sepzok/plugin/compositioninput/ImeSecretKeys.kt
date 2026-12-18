package app.sepzok.plugin.compositioninput

import app.sepzok.plugin.compositioninput.R

/** Built-in password / PIN key rows. Everyday QWERTY adds a 中/英 toggle. */
object ImeSecretKeys {
    enum class Kind {
        CHAR,
        SHIFT,
        DELETE,
        ENTER,
        SYMBOLS,
        LETTERS,
        SPACE,
        SWITCH,
        LANG,
        EMPTY,
    }

    data class Spec(
        val kind: Kind,
        val label: String = "",
        val shifted: String = "",
        val weight: Float = 1f,
    )

    fun pinRows(): List<List<Spec>> =
        listOf(
            listOf(ch("1"), ch("2"), ch("3")),
            listOf(ch("4"), ch("5"), ch("6")),
            listOf(ch("7"), ch("8"), ch("9")),
            listOf(Spec(Kind.SWITCH), ch("0"), Spec(Kind.DELETE)),
            listOf(Spec(Kind.ENTER)),
        )

    fun letterRows(langToggle: Boolean = false): List<List<Spec>> =
        listOf(
            "qwertyuiop".map { ch(it.toString()) },
            listOf(Spec(Kind.EMPTY, weight = 0.35f)) +
                "asdfghjkl".map { ch(it.toString()) } +
                listOf(Spec(Kind.EMPTY, weight = 0.35f)),
            listOf(Spec(Kind.SHIFT, weight = 1.4f)) +
                "zxcvbnm".map { ch(it.toString()) } +
                listOf(Spec(Kind.DELETE, weight = 1.4f)),
            bottomRow(Kind.SYMBOLS, langToggle),
        )

    fun symbolRows(langToggle: Boolean = false): List<List<Spec>> =
        listOf(
            "1234567890".map { ch(it.toString()) },
            listOf("-", "/", ":", ";", "(", ")", "$", "&", "@", "\"").map { ch(it) },
            listOf(ch("#"), ch("."), ch(","), ch("?"), ch("!"), ch("'"), ch("+"), ch("="), ch("_")) +
                listOf(Spec(Kind.DELETE, weight = 1.4f)),
            bottomRow(Kind.LETTERS, langToggle),
        )

    private fun bottomRow(left: Kind, langToggle: Boolean): List<Spec> =
        if (langToggle) {
            listOf(
                Spec(left, weight = 1.15f),
                Spec(Kind.LANG, weight = 1.05f),
                Spec(Kind.SWITCH, weight = 1.05f),
                Spec(Kind.SPACE, weight = 2.4f),
                Spec(Kind.ENTER, weight = 1.35f),
            )
        } else {
            listOf(
                Spec(left, weight = 1.3f),
                Spec(Kind.SWITCH, weight = 1.1f),
                Spec(Kind.SPACE, weight = 3.2f),
                Spec(Kind.ENTER, weight = 1.4f),
            )
        }


    enum class EnterKind {
        GO,
        SEARCH,
        SEND,
        NEXT,
        PREVIOUS,
        DONE,
    }

    fun enterLabelRes(kind: EnterKind): Int =
        when (kind) {
            EnterKind.GO -> R.string.ime_action_go
            EnterKind.SEARCH -> R.string.ime_action_search
            EnterKind.SEND -> R.string.ime_action_send
            EnterKind.NEXT -> R.string.ime_action_next
            EnterKind.PREVIOUS -> R.string.ime_action_previous
            EnterKind.DONE -> R.string.ime_key_enter
        }

    /** IME action (EditorInfo.IME_MASK_ACTION bits) → fixed pad label kind. */
    fun enterKind(editorAction: Int): EnterKind =
        when (editorAction) {
            2 -> EnterKind.GO // IME_ACTION_GO
            3 -> EnterKind.SEARCH // IME_ACTION_SEARCH
            4 -> EnterKind.SEND // IME_ACTION_SEND
            5 -> EnterKind.NEXT // IME_ACTION_NEXT
            7 -> EnterKind.PREVIOUS // IME_ACTION_PREVIOUS
            else -> EnterKind.DONE // NONE/UNSPECIFIED/DONE/unknown → 完成
        }

    fun glyph(spec: Spec, shifted: Boolean): String {
        if (spec.kind != Kind.CHAR) return spec.label
        return if (shifted && spec.shifted.isNotEmpty()) spec.shifted else spec.label
    }

    fun pinDigits(): Set<String> =
        pinRows().flatten().map { it.label }.filter { it.length == 1 && it[0].isDigit() }.toSet()

    fun letterGlyphs(): Set<String> =
        letterRows().flatten().filter { it.kind == Kind.CHAR }.map { it.label }.toSet()

    private fun ch(lower: String): Spec {
        val upper =
            if (lower.length == 1 && lower[0].isLetter()) lower.uppercase() else lower
        return Spec(Kind.CHAR, label = lower, shifted = upper)
    }
}