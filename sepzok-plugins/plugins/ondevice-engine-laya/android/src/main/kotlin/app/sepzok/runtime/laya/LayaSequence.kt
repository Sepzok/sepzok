package app.sepzok.runtime.laya

/**
 * Pure port of receptron/laya `sequence.ts` / upstream `rl_common.build_sequence`.
 * Contract: `[CLS] {type} question: {ins} [SEP] [MASK] opt0 … [SEP] state [SEP]`.
 */
object LayaSequence {
    val QTYPES: Map<String, Int> = mapOf("choice" to 0, "score" to 1, "noul" to 2)
    private val QTYPE_NAMES = arrayOf("choice", "score", "noul")

    data class SpecialIds(
        val cls: Int,
        val sep: Int,
        val mask: Int,
        val pad: Int,
        val maskTok: String,
    )

    data class InternalQ(
        val t: String,
        val ins: String,
        val crit: Any?,
    )

    data class Built(
        val ids: IntArray,
        val markers: IntArray,
    )

    fun toInternal(type: String, instructions: String, criteria: Any?): InternalQ {
        var crit = criteria
        if (type == "choice" && criteria is List<*>) {
            crit = criteria.filterIsInstance<String>().associateWith { null as String? }
        }
        return InternalQ(t = type, ins = instructions, crit = crit)
    }

    @Suppress("UNCHECKED_CAST")
    fun renderOptions(q: InternalQ): List<String> {
        when (q.t) {
            "choice" -> {
                val map =
                    when (val c = q.crit) {
                        is Map<*, *> -> c.entries.associate { it.key.toString() to (it.value as? String) }
                        else -> emptyMap()
                    }
                return map.map { (k, v) -> if (v.isNullOrBlank()) k else "$k: $v" }
            }
            "score" -> {
                val levels =
                    when (val c = q.crit) {
                        is List<*> -> c.map { it?.toString().orEmpty() }
                        else -> emptyList()
                    }
                return levels.mapIndexed { i, c -> "level $i: $c" }
            }
            else -> {
                val c =
                    when (val raw = q.crit) {
                        is Map<*, *> -> raw
                        else -> emptyMap<Any?, Any?>()
                    }
                val falseText = (c["false"] as? String)?.takeIf { it.isNotBlank() }
                    ?: "no, the statement does not hold"
                val trueText = (c["true"] as? String)?.takeIf { it.isNotBlank() }
                    ?: "yes, the statement holds"
                return listOf("false: $falseText", "true: $trueText")
            }
        }
    }

    /** Python json.dumps(ensure_ascii=False) with ", " / ": " separators. */
    fun pyJsonDumps(v: Any?): String {
        when (v) {
            null, org.json.JSONObject.NULL -> return "null"
            is String -> return org.json.JSONObject.quote(v)
            is Number ->
                return if (v is Int || v is Long || (v is Double && v % 1.0 == 0.0 && !v.isInfinite())) {
                    v.toLong().toString()
                } else {
                    v.toString()
                }
            is Boolean -> return if (v) "true" else "false"
            is org.json.JSONArray -> return pyJsonDumps(jsonArrayToAnyList(v))
            is org.json.JSONObject -> return pyJsonDumps(jsonObjectToAnyMap(v))
            is List<*> -> return "[" + v.joinToString(", ") { pyJsonDumps(it) } + "]"
            is Map<*, *> ->
                return "{" +
                    v.entries.joinToString(", ") { (k, x) ->
                        "${org.json.JSONObject.quote(k.toString())}: ${pyJsonDumps(x)}"
                    } +
                    "}"
            else -> return org.json.JSONObject.quote(v.toString())
        }
    }

    fun jsonObjectToAnyMap(obj: org.json.JSONObject): Map<String, Any?> {
        val out = linkedMapOf<String, Any?>()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            out[k] = normalizeJsonValue(obj.opt(k))
        }
        return out
    }

    fun jsonArrayToAnyList(arr: org.json.JSONArray): List<Any?> {
        val out = ArrayList<Any?>(arr.length())
        for (i in 0 until arr.length()) out.add(normalizeJsonValue(arr.opt(i)))
        return out
    }

    private fun normalizeJsonValue(v: Any?): Any? =
        when (v) {
            null, org.json.JSONObject.NULL -> null
            is org.json.JSONObject -> jsonObjectToAnyMap(v)
            is org.json.JSONArray -> jsonArrayToAnyList(v)
            else -> v
        }

    fun serializeState(state: Any?): String =
        when (state) {
            null -> "null"
            is String -> state
            else -> pyJsonDumps(state)
        }

    fun sizeBucket(k: Int): String =
        when {
            k <= 2 -> "2"
            k <= 5 -> "3-5"
            k <= 10 -> "6-10"
            else -> "11+"
        }

    fun tempBucket(qtype: Int, k: Int): String =
        "${QTYPE_NAMES.getOrElse(qtype) { "choice" }}:${sizeBucket(k)}"

    fun buildSequence(
        encode: (String) -> IntArray,
        ids: SpecialIds,
        state: Any?,
        q: InternalQ,
        maxLen: Int,
        headMaxLen: Int,
    ): Built {
        fun scrub(s: String): String = s.split(ids.maskTok).joinToString(" ")
        val opts = renderOptions(q)
        var headIds = encode("${q.t} question: ${scrub(q.ins)}").toMutableList()
        var optIds =
            opts.map { o ->
                (listOf(ids.mask) + encode(" " + scrub(o)).toList().take(48)).toMutableList()
            }
        fun total(xs: List<List<Int>>) = xs.sumOf { it.size }
        var optBudget = headMaxLen - total(optIds)
        if (optBudget < 16) {
            val per = maxOf(4, (headMaxLen - 16) / maxOf(1, optIds.size))
            optIds = optIds.map { it.take(per).toMutableList() }
            optBudget = headMaxLen - total(optIds)
        }
        headIds = headIds.take(maxOf(8, optBudget)).toMutableList()
        val seq = mutableListOf(ids.cls)
        seq.addAll(headIds)
        seq.add(ids.sep)
        val markers = mutableListOf<Int>()
        for (o in optIds) {
            markers.add(seq.size)
            seq.addAll(o)
        }
        seq.add(ids.sep)
        val room = maxOf(0, maxLen - seq.size - 1)
        val st = encode(scrub(serializeState(state))).toList().take(room)
        seq.addAll(st)
        seq.add(ids.sep)
        val clipped = seq.take(maxLen)
        return Built(
            ids = clipped.toIntArray(),
            markers = markers.filter { it < maxLen }.toIntArray(),
        )
    }
}
