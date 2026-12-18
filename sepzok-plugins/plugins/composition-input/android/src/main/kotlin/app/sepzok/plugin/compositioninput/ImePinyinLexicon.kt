package app.sepzok.plugin.compositioninput

import android.content.Context
import app.sepzok.plugin.compositioninput.R
import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader
import java.util.zip.GZIPInputStream

/** Offline pinyin → word table. Tests parse a fixture; the device loads res/raw. */
class ImePinyinLexicon internal constructor(
    private val byPinyin: Map<String, List<Entry>>,
    private val sortedKeys: List<String>,
) {
    data class Entry(
        val pinyin: String,
        val word: String,
        val freq: Int,
    )

    fun exact(pinyin: String): List<Entry> = byPinyin[pinyin].orEmpty()

    fun topPrefixEntries(prefix: String, limit: Int): List<Entry> {
        if (prefix.isEmpty() || limit <= 0) return emptyList()
        val raw = ArrayList<Entry>()
        for (key in keysWithPrefix(prefix)) {
            if (key.length == prefix.length) continue
            raw.addAll(exact(key))
            if (raw.size >= limit * 4) break
        }
        return raw
            .sortedWith(compareByDescending<Entry> { it.freq }.thenBy { it.word })
            .take(limit)
    }

    fun keysWithPrefix(prefix: String): List<String> {
        if (prefix.isEmpty()) return emptyList()
        var lo = 0
        var hi = sortedKeys.size
        while (lo < hi) {
            val mid = (lo + hi) ushr 1
            if (sortedKeys[mid] < prefix) lo = mid + 1 else hi = mid
        }
        val out = ArrayList<String>()
        var i = lo
        while (i < sortedKeys.size && sortedKeys[i].startsWith(prefix)) {
            out.add(sortedKeys[i])
            i++
        }
        return out
    }

    companion object {
        private val lock = Any()

        @Volatile
        private var cached: ImePinyinLexicon? = null

        fun parse(text: String): ImePinyinLexicon = parseLines(text.lineSequence())

        fun loadOrEmpty(context: Context): ImePinyinLexicon {
            synchronized(lock) {
                cached?.let { return it }
                return try {
                    context.resources.openRawResource(R.raw.ime_pinyin).use { raw ->
                        load(raw).also { cached = it }
                    }
                } catch (_: Throwable) {
                    parse("")
                }
            }
        }

        fun load(stream: InputStream): ImePinyinLexicon {
            GZIPInputStream(stream).use { gzip ->
                BufferedReader(InputStreamReader(gzip, Charsets.UTF_8)).use { reader ->
                    return parseLines(reader.readLines().asSequence())
                }
            }
        }

        private fun parseLines(lines: Sequence<String>): ImePinyinLexicon {
            val grouped = LinkedHashMap<String, ArrayList<Entry>>()
            for (raw in lines) {
                val line = raw.trim()
                if (line.isEmpty() || line.startsWith("#")) continue
                val parts = line.split('\t')
                if (parts.size < 2) continue
                val pinyin = normalizePinyin(parts[0])
                val word = parts[1].trim()
                if (pinyin.isEmpty() || word.isEmpty()) continue
                val freq = parts.getOrNull(2)?.toIntOrNull() ?: 1
                grouped.getOrPut(pinyin) { ArrayList() }.add(Entry(pinyin, word, freq))
            }
            for (list in grouped.values) {
                list.sortWith(compareByDescending<Entry> { it.freq }.thenBy { it.word })
            }
            return ImePinyinLexicon(grouped, grouped.keys.sorted())
        }

        fun normalizePinyin(raw: String): String {
            if (raw.isEmpty()) return ""
            val out = StringBuilder(raw.length)
            for (ch in raw) {
                val mapped =
                    when (ch) {
                        'ü', 'ǖ', 'ǘ', 'ǚ', 'ǜ', 'Ü' -> 'v'
                        else -> ch.lowercaseChar()
                    }
                if (mapped in 'a'..'z') out.append(mapped)
            }
            return out.toString()
        }
    }
}
