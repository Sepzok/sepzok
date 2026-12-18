package app.sepzok.plugin

/**
 * Serializes runtime permission dialogs for one host activity.
 *
 * Several plugins can declare the same permission (RECORD_AUDIO, NEARBY_WIFI_DEVICES, …).
 * A request that only asks for permissions already in the dialog on screen joins that dialog
 * instead of launching another one. Other requests wait until the dialog returns, then ask
 * only for what is still missing. Each request gets exactly one callback, once its batch is done.
 *
 * [launch] must show a dialog for the given permissions; the host calls [onLaunchResult] once
 * per launch with the system result map.
 */
class RuntimePermissionGate(
    private val isGranted: (String) -> Boolean,
    private val launch: (Array<String>) -> Unit,
) {
    private class Batch(
        val names: Set<String>,
        val waiters: MutableList<(Map<String, Boolean>) -> Unit>,
    )

    private class Request(
        val names: Array<String>,
        val onResult: (Map<String, Boolean>) -> Unit,
    )

    private var active: Batch? = null
    private val queue = ArrayDeque<Request>()

    fun request(permissions: Array<String>, onResult: (Map<String, Boolean>) -> Unit) {
        val missing = permissions.distinct().filter { !isGranted(it) }
        if (missing.isEmpty()) {
            onResult(emptyMap())
            return
        }
        val inFlight = active
        if (inFlight != null && inFlight.names.containsAll(missing)) {
            inFlight.waiters.add(onResult)
            return
        }
        queue.addLast(Request(missing.toTypedArray(), onResult))
        pump()
    }

    fun onLaunchResult(result: Map<String, Boolean>) {
        val done = active ?: return
        active = null
        for (waiter in done.waiters) waiter(result)
        pump()
    }

    private fun pump() {
        while (active == null) {
            val next = queue.removeFirstOrNull() ?: return
            val missing = next.names.filter { !isGranted(it) }
            if (missing.isEmpty()) {
                next.onResult(emptyMap())
                continue
            }
            active = Batch(missing.toSet(), mutableListOf(next.onResult))
            launch(missing.toTypedArray())
        }
    }
}
