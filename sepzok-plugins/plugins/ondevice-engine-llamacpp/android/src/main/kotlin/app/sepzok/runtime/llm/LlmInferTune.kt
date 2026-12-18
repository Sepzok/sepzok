package app.sepzok.runtime.llm

/** CPU thread pick for llama.cpp on phones. */
object LlmInferTune {
    fun threadCount(processors: Int): Int = processors.coerceIn(2, 6)
}
