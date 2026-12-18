package app.sepzok.runtime

import android.app.Activity
import android.os.Build
import android.util.Log
import androidx.annotation.RequiresApi

/**
 * Isolated from [MainActivity] so API 34 types are not in that class file.
 * A field typed [Activity.ScreenCaptureCallback] crashes class load on
 * Android 13 and below (minSdk 24).
 *
 * [Activity.registerScreenCaptureCallback] also needs
 * DETECT_SCREEN_CAPTURE; Android 15/16 throw SecurityException without it.
 */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
internal class ScreenshotCaptureFeedback(
    private val activity: Activity,
    onCaptured: () -> Unit,
) {
    private val callback = Activity.ScreenCaptureCallback { onCaptured() }
    private val registered: Boolean

    init {
        registered =
            try {
                activity.registerScreenCaptureCallback(activity.mainExecutor, callback)
                true
            } catch (e: SecurityException) {
                Log.w(TAG, "screenshot callback not registered", e)
                false
            }
    }

    fun unregister() {
        if (!registered) return
        try {
            activity.unregisterScreenCaptureCallback(callback)
        } catch (e: RuntimeException) {
            Log.w(TAG, "screenshot callback unregister failed", e)
        }
    }

    private companion object {
        const val TAG = "ScreenshotFeedback"
    }
}
