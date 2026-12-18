package app.sepzok.runtime.studio

/** Keep in sync with `src/lib/agent/tools/unknownTool.ts`. */
object StudioUnknownTool {
    private fun editDistance(a: String, b: String): Int {
        val prev = IntArray(b.length + 1) { it }
        for (i in 1..a.length) {
            var diag = prev[0]
            prev[0] = i
            for (j in 1..b.length) {
                val up = prev[j]
                prev[j] =
                    minOf(
                        prev[j] + 1,
                        prev[j - 1] + 1,
                        diag + if (a[i - 1] == b[j - 1]) 0 else 1,
                    )
                diag = up
            }
        }
        return prev[b.length]
    }

    /**
     * Closest offered tool name: containment first (grep → grep_file), then small
     * edit distance (typos). Null when nothing is plausibly the same tool.
     */
    fun closestToolName(name: String, candidates: Iterable<String>): String? {
        val raw = name.trim().lowercase()
        if (raw.isEmpty()) return null
        var bestName: String? = null
        var bestTier = Int.MAX_VALUE
        var bestScore = Int.MAX_VALUE
        for (candidate in candidates) {
            val c = candidate.lowercase()
            if (c.isEmpty() || c == raw) continue
            val tier: Int
            val score: Int
            if (raw.length >= 3 && (c.contains(raw) || raw.contains(c))) {
                tier = 0
                score = kotlin.math.abs(c.length - raw.length)
            } else {
                val d = editDistance(raw, c)
                if (d > maxOf(2, raw.length / 3)) continue
                tier = 1
                score = d
            }
            val current = bestName
            if (current == null ||
                tier < bestTier ||
                (tier == bestTier && score < bestScore) ||
                (tier == bestTier && score == bestScore && candidate < current)
            ) {
                bestName = candidate
                bestTier = tier
                bestScore = score
            }
        }
        return bestName
    }

    fun message(name: String, candidates: Iterable<String>, locale: String): String {
        val closest = closestToolName(name, candidates)
        if (StudioToolCopy.isEn(locale)) {
            return if (closest != null) {
                "Unknown tool: $name. The closest tool is $closest; use it instead."
            } else {
                "Unknown tool: $name"
            }
        }
        return if (closest != null) {
            "未知工具：$name。最接近的工具是 $closest，请改用它。"
        } else {
            "未知工具：$name"
        }
    }
}
