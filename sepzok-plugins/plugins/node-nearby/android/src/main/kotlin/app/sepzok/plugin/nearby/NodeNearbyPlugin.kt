package app.sepzok.plugin.nearby

import app.sepzok.plugin.FnPlugin
import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PeerNativeHooks
import app.sepzok.plugin.PluginRegistry
import app.sepzok.runtime.OpenAppReplicaHostUi
import app.sepzok.runtime.lan.OpenAppReplicaCore
import app.sepzok.runtime.lan.ReplicaRpcCallback
import java.util.concurrent.Executors

object NodeNearbyPlugin {
    private val pool =
        Executors.newCachedThreadPool { runnable ->
            Thread(runnable, "sepzok-replica-rpc").apply { isDaemon = true }
        }

    fun register(host: HostContext) {
        val session = host.activitySession() ?: return
        val replica = OpenAppReplicaCore(host.appContext)
        OpenAppReplicaHostUi.wire(session, replica)
        PeerNativeHooks.replicaRpc = { method, body -> replica.rpc(method, body) }
        PeerNativeHooks.replicaStart = { method, body, callId ->
            pool.execute {
                val raw =
                    try {
                        replica.rpc(method?.trim().orEmpty(), body)
                    } catch (e: Throwable) {
                        ReplicaRpcCallback.errorEnvelope(500, e.message ?: "副本服务异常")
                    }
                session.runOnMain {
                    session.runPageScript(ReplicaRpcCallback.dispatchScript(callId, raw))
                }
            }
        }
        PeerNativeHooks.shutdowns.add { replica.shutdown() }
        replica.ensureStarted()
        PluginRegistry.register(FnPlugin("node-nearby") { method, body -> replica.rpc(method, body) })
    }
}
