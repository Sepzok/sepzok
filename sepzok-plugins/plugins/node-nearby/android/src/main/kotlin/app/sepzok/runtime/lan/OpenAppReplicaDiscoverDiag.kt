package app.sepzok.runtime.lan

import android.util.Log

/**
 * Developer-only discover diagnostics (logcat / Settings → Developer dump).
 * Not shown on the Linked home path.
 */
object OpenAppReplicaDiscoverDiag {
    const val TAG = "OpenAppReplica"

    /** Stable reason why Android did not actively hear the peer before a passive pair. */
    fun passivePairMissReason(
        seenViaMulticast: Boolean,
        emulator: Boolean,
        lockHeld: Boolean,
        joinOk: Boolean,
        heardOwnBeacon: Boolean,
        multicastReceiveOk: Boolean?,
    ): String {
        if (seenViaMulticast) return "active_discover_ok"
        if (emulator) return "emulator_multicast_asymmetric"
        if (!lockHeld) return "multicast_lock_missing"
        if (!joinOk) return "multicast_join_failed"
        if (multicastReceiveOk == false) return "multicast_receive_dead"
        if (heardOwnBeacon) return "peer_multicast_not_heard"
        if (multicastReceiveOk == null) return "multicast_probe_pending"
        return "peer_multicast_not_heard"
    }

    fun logLine(event: String, fields: Map<String, Any?>) {
        val parts =
            fields.entries.joinToString(" ") { (k, v) ->
                val value =
                    when (v) {
                        null -> "null"
                        else -> v.toString().replace(' ', '_')
                    }
                "$k=$value"
            }
        Log.i(TAG, "oap_discover $event $parts")
    }
}
