package app.sepzok.plugin

/**
 * Host-page consent for a sensor the peer asked to use.
 * The sensor-capture plugin owns the wait. A missing hook refuses the capture.
 */
object SensorCaptureBridge {
    var awaitConsent: ((detailJson: String, post: (String) -> Boolean) -> Boolean)? = null

    /**
     * Host-page gate for a web completion. The activity checks the bridge token
     * and returns whether that choice may be applied. A missing hook refuses.
     */
    var accept: ((token: String?, allowed: Boolean) -> Boolean)? = null

    /** The page could not be shown. Releases a wait that would otherwise sit until timeout. */
    var onRefuse: (() -> Unit)? = null

    fun await(detailJson: String, post: (String) -> Boolean): Boolean =
        awaitConsent?.invoke(detailJson, post) ?: false

    fun refuse() {
        onRefuse?.invoke()
    }

    fun resetForTests() {
        awaitConsent = null
        onRefuse = null
        accept = null
    }
}
