package app.sepzok.runtime

import android.content.Context
import android.util.Log
import app.sepzok.runtime.ondevice.OnDeviceRuntimeLog
import org.json.JSONObject
import java.io.File

/** Last-resort guards so bridge failures return JSON errors instead of crashing the app. */
object PocketBridgeGuard {
    private const val TAG = "PocketBridge"

    @Volatile
    private var filesDir: File? = null

    fun attach(context: Context) {
        filesDir = context.applicationContext.filesDir
    }

    internal fun attachFilesDir(dir: File) {
        filesDir = dir
    }

    fun rpcEnvelope(
        bridge: String,
        method: String,
        error: Throwable,
        userMessage: String,
        code: String,
    ): String {
        Log.e(TAG, "$bridge uncaught method=$method", error)
        OnDeviceRuntimeLog.error("bridge", "$bridge $method", error)
        persist(bridge, method, userMessage)
        val detail =
            listOf(error.javaClass.simpleName, error.message?.trim().orEmpty())
                .filter { it.isNotEmpty() }
                .joinToString(": ")
        return JSONObject()
            .put("ok", false)
            .put("status", 500)
            .put(
                "body",
                JSONObject()
                    .put("error", userMessage)
                    .put("code", code)
                    .put("detail", detail),
            )
            .toString()
    }

    fun simpleError(userMessage: String, error: Throwable? = null): String {
        if (error != null) {
            Log.e(TAG, userMessage, error)
            OnDeviceRuntimeLog.error("bridge", userMessage, error)
            persist("simple", "error", userMessage)
        }
        return JSONObject().put("ok", false).put("error", userMessage).toString()
    }

    private fun persist(bridge: String, method: String, userMessage: String) {
        val dir = filesDir ?: return
        NativeCrashLog.write(
            dir,
            kind = "bridge",
            message = userMessage,
            extra =
                JSONObject()
                    .put("bridge", bridge)
                    .put("method", method),
        )
    }
}
