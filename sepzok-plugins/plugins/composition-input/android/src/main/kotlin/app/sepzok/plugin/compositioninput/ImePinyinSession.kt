package app.sepzok.plugin.compositioninput

/** Shared pinyin session for the built-in pad and claimed Studio keyboards. */
class ImePinyinSession(
    private val engine: ImePinyinEngine,
) {
    data class Step(
        val composing: String,
        val candidates: List<ImePinyinEngine.Candidate>,
        val commit: String = "",
        val deleteField: Boolean = false,
        val updateCompose: Boolean = true,
    )

    fun type(raw: String): Step? {
        val mapped = ImePinyinLexicon.normalizePinyin(raw)
        if (mapped.length != 1) return null
        if (!engine.type(mapped[0])) return null
        return snap()
    }

    fun delete(): Step {
        return if (engine.delete()) snap() else Step("", emptyList(), deleteField = true)
    }

    fun pick(index: Int): Step {
        val chosen = engine.pick(index) ?: return snap()
        return Step(engine.composing, engine.candidates(), commit = chosen.text)
    }

    fun finish(): Step {
        if (engine.composing.isEmpty()) return snap(updateCompose = false)
        val chosen = engine.pickFirst() ?: engine.commitRaw() ?: return snap(updateCompose = false)
        return Step(engine.composing, engine.candidates(), commit = chosen.text)
    }

    fun clear(): Step {
        engine.clear()
        return snap()
    }

    fun snap(updateCompose: Boolean = true): Step =
        Step(engine.composing, engine.candidates(), updateCompose = updateCompose)
}
