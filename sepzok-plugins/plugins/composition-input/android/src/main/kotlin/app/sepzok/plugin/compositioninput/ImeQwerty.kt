package app.sepzok.plugin.compositioninput

/** Adjacent QWERTY letters for fat-finger correction. */
object ImeQwerty {
    private val neighbors: Map<Char, String> =
        mapOf(
            'q' to "wa",
            'w' to "qeas",
            'e' to "wrsd",
            'r' to "etdf",
            't' to "ryfg",
            'y' to "tugh",
            'u' to "yihj",
            'i' to "uojk",
            'o' to "ipkl",
            'p' to "ol",
            'a' to "qwsz",
            's' to "awedxz",
            'd' to "serfcx",
            'f' to "drtgvc",
            'g' to "ftyhbv",
            'h' to "gyujnb",
            'j' to "huiknm",
            'k' to "jiolm",
            'l' to "kop",
            'z' to "asx",
            'x' to "zsdc",
            'c' to "xdfv",
            'v' to "cfgb",
            'b' to "vghn",
            'n' to "bhjm",
            'm' to "njk",
        )

    fun neighborsOf(ch: Char): String = neighbors[ch] ?: ""

    fun adjacent(a: Char, b: Char): Boolean = a != b && neighborsOf(a).indexOf(b) >= 0

    /** Every string that differs by one adjacent-key substitution. */
    fun substitutions(input: String): List<String> {
        if (input.isEmpty()) return emptyList()
        val out = ArrayList<String>(input.length * 6)
        for (i in input.indices) {
            val around = neighborsOf(input[i])
            if (around.isEmpty()) continue
            val head = input.substring(0, i)
            val tail = input.substring(i + 1)
            for (ch in around) {
                out.add(head + ch + tail)
            }
        }
        return out
    }
}
