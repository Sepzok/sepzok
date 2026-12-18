package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import java.io.File

/**
 * Pack download and player share import for the speech runtime.
 * The host installs these; the speech plugin does not own the shared downloader.
 */
object SpeechPackInstall {
    var tryImport: ((Context, OnDevicePackSpec, (Long, Long) -> Unit) -> Boolean)? = null
    var download: ((File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancel: ((String) -> Unit)? = null
    var cancelAll: (() -> Unit)? = null
    var tryImportFirst: ((Context, String) -> String?)? = null
    var tokenFileNames: (() -> Set<String>)? = null

    fun resetForTests() {
        tryImport = null
        download = null
        cancel = null
        cancelAll = null
        tryImportFirst = null
        tokenFileNames = null
    }
}
