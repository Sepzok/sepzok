package app.sepzok.plugin

import android.content.Context
import app.sepzok.runtime.llm.LlmOnDeviceException
import app.sepzok.runtime.ondevice.OnDevicePackSpec
import java.io.File
import org.json.JSONArray

/** Read-only weight opened from a trusted share. The caller closes it. */
interface LlmSharedWeight {
    val fdPath: String

    fun close()
}

/**
 * Host services the chat runtime cannot own: edition cap, crash notes,
 * digest, and the shared downloader.
 */
object LlmHost {
    var capOn: (() -> Boolean)? = null
    var lazyLoadPolicy: (() -> Boolean)? = null
    var openImportPicker: (() -> Boolean)? = null
    var noteInflight: ((Context, String) -> Unit)? = null
    var clearInflight: ((Context) -> Unit)? = null
    var sha256Hex: ((File) -> String)? = null
    var verifySha256: ((File, String) -> Unit)? = null

    /** Chat engine installs this. Absent means tool-call text stays plain text. */
    var liftToolCalls: ((String) -> JSONArray)? = null

    fun requireCap(): Boolean {
        val read =
            capOn
                ?: throw LlmOnDeviceException(500, "本机对话能力未接入", "llm_cap_missing")
        return read()
    }

    fun lazyLoad(): Boolean = lazyLoadPolicy?.invoke() ?: true

    fun openPicker(): Boolean = openImportPicker?.invoke() == true

    fun note(context: Context, op: String) {
        val hook =
            noteInflight
                ?: throw LlmOnDeviceException(500, "本机对话能力未接入", "llm_host_missing")
        hook(context, op)
    }

    fun clearNote(context: Context) {
        val hook =
            clearInflight
                ?: throw LlmOnDeviceException(500, "本机对话能力未接入", "llm_host_missing")
        hook(context)
    }

    fun digest(file: File): String {
        val hook =
            sha256Hex
                ?: throw LlmOnDeviceException(501, "模型包安装未接入", "pack_install_missing")
        return hook(file)
    }

    fun verify(file: File, expected: String) {
        val hook =
            verifySha256
                ?: throw LlmOnDeviceException(501, "模型包安装未接入", "pack_install_missing")
        hook(file, expected)
    }

    fun lift(text: String): JSONArray = liftToolCalls?.invoke(text) ?: JSONArray()

    fun resetForTests() {
        capOn = null
        lazyLoadPolicy = null
        openImportPicker = null
        noteInflight = null
        clearInflight = null
        sha256Hex = null
        verifySha256 = null
        liftToolCalls = null
    }
}

/** Download-host policy the chat catalog cannot own. The host installs it. */
object OnDevicePackHostGate {
    var allowed: (() -> Set<String>)? = null
    var allowedUrl: ((String) -> Boolean)? = null

    fun hosts(): Set<String> {
        val read =
            allowed
                ?: throw LlmOnDeviceException(500, "模型来源未接入", "pack_hosts_missing")
        return read()
    }

    fun isAllowed(url: String): Boolean {
        val read =
            allowedUrl
                ?: throw LlmOnDeviceException(500, "模型来源未接入", "pack_hosts_missing")
        return read(url)
    }

    fun resetForTests() {
        allowed = null
        allowedUrl = null
    }
}

/** Pack download and player share open for the chat runtime. */
object LlmPackInstall {
    var tryImport: ((Context, OnDevicePackSpec, (Long, Long) -> Unit) -> Boolean)? = null
    var download: ((File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit)? = null
    var cancel: ((String) -> Unit)? = null
    var cancelAll: (() -> Unit)? = null
    var openWeight: ((Context, String, String, String) -> LlmSharedWeight?)? = null

    fun requireTryImport(): (Context, OnDevicePackSpec, (Long, Long) -> Unit) -> Boolean =
        tryImport ?: missing()

    fun requireDownload(): (File, OnDevicePackSpec, () -> Boolean, (Long, Long) -> Unit) -> Unit =
        download ?: missing()

    fun requireCancel(): (String) -> Unit = cancel ?: missing()

    fun requireCancelAll(): () -> Unit = cancelAll ?: missing()

    fun requireOpen(): (Context, String, String, String) -> LlmSharedWeight? =
        openWeight ?: missing()

    private fun missing(): Nothing =
        throw LlmOnDeviceException(501, "模型包安装未接入", "pack_install_missing")

    fun resetForTests() {
        tryImport = null
        download = null
        cancel = null
        cancelAll = null
        openWeight = null
    }
}
