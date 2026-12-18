package app.sepzok.plugin.compositioninput

/** Everyday QWERTY composition: letters build pinyin, space/pick commits a word. */
class ImePinyinEngine(
    private val lexicon: ImePinyinLexicon,
) {
    data class Candidate(
        val word: String,
        val consumed: Int,
        val freq: Int,
        val errors: Int = 0,
        val segments: Int = 1,
        val partial: Boolean = false,
        val firstKey: Int = consumed,
    )

    data class Commit(
        val text: String,
        val remaining: String,
    )

    private data class Hit(
        val word: String,
        val consumed: Int,
        val freq: Int,
        val errors: Int,
        val partial: Boolean,
    )

    private data class Path(
        val word: String,
        val consumed: Int,
        val freq: Int,
        val errors: Int,
        val segments: Int,
        val partial: Boolean,
        val firstKey: Int,
    )

    var composing: String = ""
        private set

    fun clear() {
        composing = ""
    }

    fun type(letter: Char): Boolean {
        val mapped = ImePinyinLexicon.normalizePinyin(letter.toString())
        if (mapped.length != 1) return false
        if (composing.length >= MAX_COMPOSE) return true
        composing += mapped
        return true
    }

    /** True when this keystroke stayed inside the composing buffer. */
    fun delete(): Boolean {
        if (composing.isEmpty()) return false
        composing = composing.dropLast(1)
        return true
    }

    fun candidates(limit: Int = CANDIDATE_LIMIT): List<Candidate> {
        if (composing.isEmpty() || limit <= 0) return emptyList()
        val n = composing.length
        val hitsAt = Array(n) { matchesAt(composing.substring(it)) }
        val best = Array(n + 1) { ArrayList<Path>() }
        best[0].add(Path("", 0, 0, 0, 0, false, 0))
        for (i in 0 until n) {
            val paths = best[i]
            if (paths.isEmpty()) continue
            val hits = hitsAt[i]
            if (hits.isEmpty()) continue
            for (path in paths) {
                val errorRoom = MAX_ERRORS - path.errors
                for (hit in hits) {
                    if (hit.errors > errorRoom) continue
                    val next = i + hit.consumed
                    insertBeam(
                        best[next],
                        Path(
                            path.word + hit.word,
                            next,
                            path.freq + hit.freq,
                            path.errors + hit.errors,
                            path.segments + 1,
                            path.partial || hit.partial,
                            if (path.segments == 0) hit.consumed else path.firstKey,
                        ),
                    )
                }
            }
        }
        val seen = LinkedHashMap<String, Candidate>()
        for (bucket in best) {
            for (path in bucket) {
                if (path.word.isEmpty()) continue
                val cand =
                    Candidate(
                        path.word,
                        path.consumed,
                        path.freq,
                        path.errors,
                        path.segments,
                        path.partial,
                        path.firstKey,
                    )
                val prev = seen[path.word]
                if (prev == null || better(cand, prev)) seen[path.word] = cand
            }
        }
        return present(seen.values, hitsAt[0], n, limit)
    }

    fun pick(index: Int): Commit? {
        val choice = candidates().getOrNull(index) ?: return null
        return apply(choice.word, choice.consumed)
    }

    fun pickFirst(): Commit? = pick(0)

    fun commitRaw(): Commit? {
        if (composing.isEmpty()) return null
        val text = composing
        composing = ""
        return Commit(text, "")
    }

    private fun apply(word: String, consumed: Int): Commit {
        val used = consumed.coerceIn(0, composing.length)
        val remaining = composing.substring(used)
        composing = remaining
        return Commit(word, remaining)
    }

    private fun matchesAt(rest: String): List<Hit> {
        if (rest.isEmpty()) return emptyList()
        val seen = LinkedHashMap<String, Hit>()
        fun add(entry: ImePinyinLexicon.Entry, consumed: Int, errors: Int, partial: Boolean) {
            val hit = Hit(entry.word, consumed, entry.freq, errors, partial)
            val prev = seen[entry.word]
            if (prev == null || betterHit(hit, prev)) seen[entry.word] = hit
        }
        for (len in rest.length downTo 1) {
            for (entry in lexicon.exact(rest.substring(0, len))) {
                add(entry, len, 0, false)
            }
        }
        for (entry in lexicon.topPrefixEntries(rest, PREFIX_LIMIT)) {
            add(entry, rest.length, 0, true)
        }
        for (len in rest.length downTo 1) {
            val slice = rest.substring(0, len)
            for (variant in ImeQwerty.substitutions(slice)) {
                for (entry in lexicon.exact(variant)) {
                    add(entry, len, 1, false)
                }
            }
        }
        if (rest.length >= 2) {
            for (variant in ImeQwerty.substitutions(rest)) {
                for (entry in lexicon.topPrefixEntries(variant, FUZZY_PREFIX_LIMIT)) {
                    add(entry, rest.length, 1, true)
                }
            }
        }
        return seen.values.toList()
    }

    companion object {
        const val MAX_COMPOSE = 24
        const val CANDIDATE_LIMIT = 24
        private const val MAX_ERRORS = 1
        private const val BEAM = 12
        private const val PREFIX_LIMIT = 24
        private const val FUZZY_PREFIX_LIMIT = 8

        private val CANDIDATE_ORDER =
            compareByDescending<Candidate> { it.consumed }
                .thenBy { it.errors }
                .thenBy { it.partial }
                .thenBy { it.segments }
                .thenByDescending { it.firstKey }
                .thenByDescending { it.freq }
                .thenBy { it.word.length }

        private val PATH_ORDER =
            compareBy<Path> { it.errors }
                .thenBy { it.partial }
                .thenBy { it.segments }
                .thenByDescending { it.firstKey }
                .thenByDescending { it.freq }
                .thenBy { it.word.length }

        private fun better(a: Candidate, b: Candidate): Boolean = CANDIDATE_ORDER.compare(a, b) < 0

        /** Best full decode first; keep first-syllable picks so a long join cannot hide 我/你. */
        private fun present(
            ranked: Collection<Candidate>,
            firstHits: List<Hit>,
            composed: Int,
            limit: Int,
        ): List<Candidate> {
            if (ranked.isEmpty() || limit <= 0) return emptyList()
            val full = ranked.filter { it.consumed == composed }.sortedWith(CANDIDATE_ORDER)
            val partial = ranked.filter { it.consumed != composed }.sortedWith(CANDIDATE_ORDER)
            val firstWords =
                firstHits
                    .filter { it.errors == 0 }
                    .map {
                        Candidate(it.word, it.consumed, it.freq, 0, 1, it.partial, it.consumed)
                    }
                    .sortedWith(CANDIDATE_ORDER)
            val reserved = minOf(8, limit / 3)
            val out = ArrayList<Candidate>(limit)
            val used = HashSet<String>()
            fun add(item: Candidate): Boolean {
                if (out.size >= limit || !used.add(item.word)) return out.size >= limit
                out.add(item)
                return out.size >= limit
            }
            full.firstOrNull()?.let { add(it) }
            for (item in firstWords) {
                if (add(item)) return out
            }
            val roomForFull = (limit - reserved).coerceAtLeast(1)
            for (item in full.drop(1)) {
                if (used.size >= roomForFull) break
                if (add(item)) return out
            }
            for (item in partial) {
                if (add(item)) return out
            }
            for (item in full) {
                if (add(item)) return out
            }
            return out
        }

        private fun betterHit(a: Hit, b: Hit): Boolean {
            if (a.errors != b.errors) return a.errors < b.errors
            if (a.partial != b.partial) return !a.partial
            if (a.consumed != b.consumed) return a.consumed > b.consumed
            if (a.freq != b.freq) return a.freq > b.freq
            return a.word.length < b.word.length
        }

        private fun insertBeam(bucket: ArrayList<Path>, path: Path) {
            for (i in bucket.indices) {
                if (bucket[i].word == path.word) {
                    if (PATH_ORDER.compare(path, bucket[i]) < 0) bucket[i] = path
                    return
                }
            }
            bucket.add(path)
            if (bucket.size <= BEAM) return
            bucket.sortWith(PATH_ORDER)
            while (bucket.size > BEAM) bucket.removeAt(bucket.lastIndex)
        }
    }
}
