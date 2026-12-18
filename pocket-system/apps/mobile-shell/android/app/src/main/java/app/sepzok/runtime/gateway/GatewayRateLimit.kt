package app.sepzok.runtime.gateway

class GatewayRateLimit {
    private data class Bucket(var start: Long, var count: Int)

    private val buckets = HashMap<String, Bucket>()

    @Synchronized
    fun check(principal: String): Pair<Boolean, String?> {
        val now = System.currentTimeMillis()
        var entry = buckets[principal]
        if (entry == null || now - entry.start > WINDOW_MS) {
            entry = Bucket(now, 0)
            buckets[principal] = entry
        }
        entry.count += 1
        if (entry.count > MAX_INVOKE_PER_WINDOW) {
            return false to "调用过于频繁，请稍后再试"
        }
        return true to null
    }

    companion object {
        private const val WINDOW_MS = 60_000L
        private const val MAX_INVOKE_PER_WINDOW = 120
    }
}
