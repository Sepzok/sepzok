package app.sepzok.plugin

/**
 * Download hosts added by the pack-host plugin. The kernel allow-list stays
 * the public mirrors; official hosts arrive only when that plugin installs.
 */
object PackHostAllowList {
    private val extra = linkedSetOf<String>()

    fun replace(hosts: Collection<String>) {
        extra.clear()
        for (host in hosts) {
            val name = host.trim().lowercase()
            if (name.isNotEmpty()) extra.add(name)
        }
    }

    fun hosts(): Set<String> = extra.toSet()

    fun reset() {
        extra.clear()
    }
}
