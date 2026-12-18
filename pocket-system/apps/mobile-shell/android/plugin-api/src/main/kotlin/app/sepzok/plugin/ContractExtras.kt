package app.sepzok.plugin

/** Method allow-list and absent envelopes supplied by a commercial channel build. */
object ContractExtras {
    var methods: Map<String, Set<String>> = emptyMap()
    var absentJson: String = ""

    fun reset() {
        methods = emptyMap()
        absentJson = ""
    }
}
