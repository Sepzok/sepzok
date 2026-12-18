package app.sepzok.plugin.compositioninput

/**
 * Tracks each finger independently so two-thumb taps both register.
 * Android ViewGroup + OnClickListener only keeps the first pointer's target,
 * and a click (ACTION_UP) is cancelled when the first key relayouts the pad.
 */
class ImeKeyPointerTracker<K : Any> {
    sealed class Effect<K> {
        data class Press<K : Any>(val key: K) : Effect<K>()

        data class Release<K : Any>(val key: K) : Effect<K>()
    }

    private val pointerKey = LinkedHashMap<Int, K>()
    private val keyCount = HashMap<K, Int>()

    val isEmpty: Boolean
        get() = pointerKey.isEmpty()

    fun down(pointerId: Int, key: K?): List<Effect<K>> {
        if (key == null || pointerKey.containsKey(pointerId)) return emptyList()
        pointerKey[pointerId] = key
        val n = (keyCount[key] ?: 0) + 1
        keyCount[key] = n
        return if (n == 1) listOf(Effect.Press(key)) else emptyList()
    }

    fun up(pointerId: Int): List<Effect<K>> = finish(pointerId)

    fun cancel(pointerId: Int): List<Effect<K>> = finish(pointerId)

    fun cancelAll(): List<Effect<K>> {
        if (pointerKey.isEmpty()) return emptyList()
        val keys = pointerKey.values.distinct()
        pointerKey.clear()
        keyCount.clear()
        return keys.map { Effect.Release(it) }
    }

    private fun finish(pointerId: Int): List<Effect<K>> {
        val key = pointerKey.remove(pointerId) ?: return emptyList()
        val n = (keyCount[key] ?: 1) - 1
        if (n <= 0) {
            keyCount.remove(key)
            return listOf(Effect.Release(key))
        }
        keyCount[key] = n
        return emptyList()
    }
}
