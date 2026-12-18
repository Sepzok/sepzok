package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.image.ImageOnDeviceException
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import java.io.File

/** Edition gate for on-device image. The app installs this before the first call. */
object ImageHost {
    var capOn: (() -> Boolean)? = null

    fun requireCap(): Boolean {
        val read = capOn ?: throw ImageOnDeviceException(500, "本机出图能力未接入", "image_cap_missing")
        return read()
    }

    fun resetForTests() {
        capOn = null
    }
}

/** Pack download and the foreground notice. Missing hooks throw. */
object ImagePackInstall {
    var download: ((File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancel: ((String) -> Unit)? = null
    var cancelAll: (() -> Unit)? = null
    var noteStart: ((Context, String) -> Unit)? = null
    var noteStop: ((Context) -> Unit)? = null

    fun requireDownload(): (File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit =
        download ?: missing()

    fun requireCancel(): (String) -> Unit = cancel ?: missing()

    fun requireCancelAll(): () -> Unit = cancelAll ?: missing()

    fun requireNoteStart(): (Context, String) -> Unit = noteStart ?: missing()

    fun requireNoteStop(): (Context) -> Unit = noteStop ?: missing()

    fun resetForTests() {
        download = null
        cancel = null
        cancelAll = null
        noteStart = null
        noteStop = null
    }

    private fun missing(): Nothing =
        throw ImageOnDeviceException(501, "出图包安装未接入", "pack_install_missing")
}
