package app.sepzok.plugin

/**
 * Official download hosts for one channel.
 * Empty until the app installs the list from its channel build config.
 */
object OfficialHostPolicy {
    private var suffixes: List<String> = emptyList()
    private var refuseProfile: String = ""

    fun install(suffixes: List<String>, refuseProfile: String) {
        this.suffixes = suffixes.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        this.refuseProfile = refuseProfile.trim()
    }

    fun reset() {
        suffixes = emptyList()
        refuseProfile = ""
    }

    fun denies(host: String, profileId: String): Boolean {
        if (refuseProfile.isEmpty() || profileId != refuseProfile) return false
        val normalized = host.lowercase().trimEnd('.')
        if (normalized.isEmpty()) return false
        return suffixes.any { suffix -> normalized == suffix || normalized.endsWith(".$suffix") }
    }
}
