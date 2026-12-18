package app.sepzok.plugin

/** On-device memory policy. The ondevice-base plugin owns the implementation. */
interface MemoryRuntime {
    fun rpc(method: String, bodyJson: String?): String

    fun onAppBackgrounded()

    fun onTrimMemory(level: Int)
}

object MemoryRuntimeBridge {
    @Volatile
    var runtime: MemoryRuntime? = null

    fun resetForTests() {
        runtime = null
    }
}

/** Disk occupancy for settings. The ondevice-base plugin owns the implementation. */
interface StorageRuntime {
    fun rpc(method: String, bodyJson: String?): String
}

object StorageRuntimeBridge {
    @Volatile
    var runtime: StorageRuntime? = null

    fun resetForTests() {
        runtime = null
    }
}

/** Shared preference names. The app reads the lazy-load flag; the plugin writes it. */
object OnDeviceMemoryPrefs {
    const val NAME = "pocket_ondevice_memory"
    const val LAZY_LOAD_LLM = "lazyLoadLlm"
}

/**
 * Keep-alive and input-method state the memory policy needs.
 * The app installs both before the first background or trim callback.
 */
object MemoryHost {
    var keepAliveActive: (() -> Boolean)? = null
    var imeInputActive: (() -> Boolean)? = null

    fun hasKeepAliveLeases(): Boolean {
        val read = keepAliveActive ?: throw IllegalStateException("保活状态未接入")
        return read()
    }

    fun imeInputViewActive(): Boolean {
        val read = imeInputActive ?: throw IllegalStateException("输入法状态未接入")
        return read()
    }

    fun resetForTests() {
        keepAliveActive = null
        imeInputActive = null
    }
}
