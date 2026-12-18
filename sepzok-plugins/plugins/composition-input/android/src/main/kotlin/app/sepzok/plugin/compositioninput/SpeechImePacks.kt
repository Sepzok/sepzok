package app.sepzok.plugin.compositioninput

/**
 * On-device ASR packs the system dictation IME may use.
 * Cloud ids are never returned. Order comes from the speech pack catalog.
 */
object SpeechImePacks {
    val CANDIDATES: List<String> = SpeechImePackList.IDS

    fun isOnDeviceAsr(packId: String): Boolean = packId in CANDIDATES

    /** Prefer [preferred] when it is an installed on-device pack; else catalog order. */
    fun pick(installed: Collection<String>, preferred: String? = null): String? {
        val have = installed.filter { isOnDeviceAsr(it) }.toSet()
        if (have.isEmpty()) return null
        val want = preferred?.trim().orEmpty()
        if (want.isNotEmpty() && want in have) return want
        return CANDIDATES.firstOrNull { it in have }
    }
}
