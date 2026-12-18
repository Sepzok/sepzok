package app.sepzok.plugin.compositioninput

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** One host pinyin session for the built-in QWERTY and claimed keyboards. Do not ship a dict. */
object ImePinyinGate {
    private val lock = Any()
    private var session: ImePinyinSession? = null

    fun session(context: Context): ImePinyinSession {
        synchronized(lock) {
            session?.let { return it }
            return ImePinyinSession(ImePinyinEngine(ImePinyinLexicon.loadOrEmpty(context))).also {
                session = it
            }
        }
    }

    fun abandon() {
        synchronized(lock) { session?.clear() }
        if (ImeInputGate.active && !ImeInputGate.secret) {
            ImeInputGate.clearComposing()
        }
    }

    fun apply(step: ImePinyinSession.Step): Boolean {
        if (step.deleteField) return ImeInputGate.deleteBackward(1)
        if (step.commit.isNotEmpty()) {
            if (!ImeInputGate.commitText(step.commit)) return false
            return if (step.composing.isEmpty()) {
                true
            } else {
                ImeInputGate.setComposingText(step.composing, 1)
            }
        }
        if (!step.updateCompose) return true
        return if (step.composing.isEmpty()) {
            ImeInputGate.clearComposing()
        } else {
            ImeInputGate.setComposingText(step.composing, 1)
        }
    }

    fun body(step: ImePinyinSession.Step): JSONObject {
        val candidates = JSONArray()
        for (item in step.candidates) {
            candidates.put(
                JSONObject().put("word", item.word).put("consumed", item.consumed),
            )
        }
        return JSONObject()
            .put("composing", step.composing)
            .put("candidates", candidates)
            .put("committed", step.commit)
    }
}
