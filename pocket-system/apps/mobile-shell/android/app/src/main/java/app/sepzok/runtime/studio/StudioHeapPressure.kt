package app.sepzok.runtime.studio

/**
 * Compact before the heap dies. Threshold is a named constant — tests lock it.
 */
object StudioHeapPressure {
    const val JAVA_HEAP_RATIO = 0.80

    fun shouldCompact(used: Long, max: Long): Boolean {
        if (max <= 0L) return false
        return used.toDouble() / max.toDouble() >= JAVA_HEAP_RATIO
    }

    fun runtimeUsedAndMax(): Pair<Long, Long> {
        val rt = Runtime.getRuntime()
        val used = (rt.totalMemory() - rt.freeMemory()).coerceAtLeast(0L)
        return used to rt.maxMemory()
    }
}
