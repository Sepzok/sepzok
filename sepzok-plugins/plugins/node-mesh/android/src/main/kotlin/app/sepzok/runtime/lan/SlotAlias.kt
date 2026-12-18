package app.sepzok.runtime.lan

/** One-way read of a leftover slot name. Not a gate. */
object SlotAlias {
    fun rewriteHostCapabilitySlot(slot: String): String =
        if (slot == "slm.chat") "chat.reply" else slot
}
