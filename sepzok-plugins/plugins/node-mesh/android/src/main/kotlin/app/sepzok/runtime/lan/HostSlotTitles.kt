package app.sepzok.runtime.lan

/** Capture-page purposes. Not used by the callee gate. */
object HostSlotTitles {
    fun purpose(slot: String): String {
        return when (slot) {
            "device.camera" -> "拍照"
            "speech.mic" -> "录音"
            else -> ""
        }
    }
}
