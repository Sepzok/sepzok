package app.sepzok.runtime.speech

import android.util.Log
import java.io.File

/** Structured ASR diagnostics for logcat (tag: PocketSpeechAsr). */
object SpeechAsrLog {
    const val TAG = "PocketSpeechAsr"

    fun step(message: String) {
        Log.i(TAG, message)
    }

    fun warn(message: String, error: Throwable? = null) {
        if (error == null) Log.w(TAG, message) else Log.w(TAG, message, error)
    }

    fun error(message: String, error: Throwable? = null) {
        if (error == null) Log.e(TAG, message) else Log.e(TAG, message, error)
    }

    fun packDir(label: String, dir: File) {
        step("$label dir=${dir.absolutePath} exists=${dir.isDirectory}")
        dir.listFiles()?.sortedBy { it.name }?.forEach { child ->
            step(
                "$label entry ${child.name} " +
                    "${if (child.isDirectory) "dir" else "file"} " +
                    "${if (child.isFile) child.length() else ""}",
            )
        }
    }
}
