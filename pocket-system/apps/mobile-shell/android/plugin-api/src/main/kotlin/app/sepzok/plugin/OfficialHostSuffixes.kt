package app.sepzok.plugin

/**
 * Official host suffixes registered by the shelf plugin. Empty until that
 * plugin installs, so an open build does not carry the list.
 */
object OfficialHostSuffixes {
    private val suffixes = linkedSetOf<String>()

    fun replace(values: Collection<String>) {
        suffixes.clear()
        for (value in values) {
            val suffix = value.trim().lowercase().trim('.')
            if (suffix.isNotEmpty()) suffixes.add(suffix)
        }
    }

    fun matches(host: String): Boolean {
        val name = host.trim().lowercase().trimEnd('.')
        if (name.isEmpty()) return false
        return suffixes.any { suffix -> name == suffix || name.endsWith(".$suffix") }
    }

    fun reset() {
        suffixes.clear()
    }
}
