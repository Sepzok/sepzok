package app.sepzok.plugin

import app.sepzok.runtime.ondevice.OnDevicePackException
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import java.io.File

/**
 * Model-pack install for plugins that ship more than one archive.
 * The host points these at the pack installer. A missing callback means
 * this build has no installer, so a query reports the pack absent.
 */
object ModelPackBridge {
    var installed: ((File, OnDevicePackSpec) -> Boolean)? = null
    var download: ((File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancelPack: ((String) -> Unit)? = null
    var cancelAllPacks: (() -> Unit)? = null
    var removePack: ((File, OnDevicePackSpec) -> Unit)? = null

    fun isInstalled(filesDir: File, spec: OnDevicePackSpec): Boolean =
        installed?.invoke(filesDir, spec) == true

    fun downloadAndInstall(
        filesDir: File,
        spec: OnDevicePackSpec,
        isCanceled: () -> Boolean = { false },
        onProgress: (received: Long, total: Long) -> Unit = { _, _ -> },
    ) {
        val fn = download ?: throw missing()
        fn(filesDir, spec, isCanceled, onProgress)
    }

    fun cancel(packId: String) {
        val fn = cancelPack ?: throw missing()
        fn(packId)
    }

    fun cancelAll() {
        val fn = cancelAllPacks ?: throw missing()
        fn()
    }

    fun remove(filesDir: File, spec: OnDevicePackSpec) {
        val fn = removePack ?: throw missing()
        fn(filesDir, spec)
    }

    fun resetForTests() {
        installed = null
        download = null
        cancelPack = null
        cancelAllPacks = null
        removePack = null
    }

    private fun missing(): OnDevicePackException =
        OnDevicePackException(404, "还没有安装通道", "pack_host_missing")
}
