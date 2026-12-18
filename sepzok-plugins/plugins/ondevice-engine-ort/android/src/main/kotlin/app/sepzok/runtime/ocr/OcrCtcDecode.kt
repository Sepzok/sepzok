package app.sepzok.runtime.ocr

import java.io.File

object OcrCtcDecode {
    fun loadKeys(file: File): List<String> {
        if (!file.isFile) {
            throw OcrOnDeviceException(500, "识字字典缺失", "ocr_dict_missing")
        }
        val keys = file.readLines(Charsets.UTF_8).map { it }
        if (keys.isEmpty()) {
            throw OcrOnDeviceException(500, "识字字典为空", "ocr_dict_missing")
        }
        return keys
    }

    fun decode(logits: FloatArray, time: Int, classes: Int, keys: List<String>): Pair<String, Float> {
        if (time <= 0 || classes <= 0 || logits.size < time * classes) return "" to 0f
        val chars = StringBuilder()
        var last = -1
        var scoreSum = 0f
        var kept = 0
        for (t in 0 until time) {
            var best = 0
            var bestV = logits[t * classes]
            for (c in 1 until classes) {
                val v = logits[t * classes + c]
                if (v > bestV) {
                    bestV = v
                    best = c
                }
            }
            if (best == 0 || best == last) {
                last = best
                continue
            }
            last = best
            val idx = best - 1
            if (idx in keys.indices) {
                chars.append(keys[idx])
                scoreSum += bestV
                kept += 1
            }
        }
        val text = chars.toString()
        val score = if (kept > 0) scoreSum / kept else 0f
        return text to score
    }
}
