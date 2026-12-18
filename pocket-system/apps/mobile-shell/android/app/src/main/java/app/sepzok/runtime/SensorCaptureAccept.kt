package app.sepzok.runtime

import app.sepzok.plugin.SensorCaptureBridge

/**
 * Web completion of a sensor capture. The plugin applies [allowed] only
 * after [completeSensorCapture] returns true. A light-app iframe does not
 * have the host token.
 */
internal class SensorCaptureAccept(
    private val hostBridgeToken: String,
) {
    fun install() {
        SensorCaptureBridge.accept = callback
    }

    fun clear() {
        if (SensorCaptureBridge.accept === callback) SensorCaptureBridge.accept = null
    }

    @Suppress("UNUSED_PARAMETER")
    fun completeSensorCapture(token: String?, allowed: Boolean): Boolean {
        if (!validHostBridgeToken(token)) return false
        return true
    }

    private fun validHostBridgeToken(token: String?): Boolean =
        HostBridgeToken.accepted(hostBridgeToken, token)

    private val callback: (String?, Boolean) -> Boolean =
        { token, allowed -> completeSensorCapture(token, allowed) }
}
