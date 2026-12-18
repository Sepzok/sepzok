package app.sepzok.runtime.llm

/** Output reserve for a short context window. No model names. */
object LlmContextBudget {
    fun outputCap(nCtx: Int): Int {
        if (nCtx >= 4096) return 2048
        if (nCtx <= 0) return 256
        return minOf(768, maxOf(128, nCtx / 2))
    }
}
