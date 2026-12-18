package app.sepzok.plugin

import android.app.Activity
import android.content.Intent

/**
 * Activity capabilities plugins use. The permission launcher and the activity-result
 * launcher stay on the host activity; this is the only way a plugin reaches them.
 */
interface HostActivitySession {
    val packageName: String

    fun checkSelfPermission(permission: String): Int

    /** True when the merged APK manifest declares this permission (plugin present). */
    fun isPermissionDeclared(permission: String): Boolean = true

    fun shouldShowRequestPermissionRationale(permission: String): Boolean

    fun requestRuntimePermissions(
        permissions: Array<String>,
        onResult: (Map<String, Boolean>) -> Unit,
    )

    /** Returns true when the activity started. */
    fun startActivity(intent: Intent): Boolean

    fun launchForResult(intent: Intent, onResult: (resultCode: Int, data: Intent?) -> Unit)

    fun openApplicationSettings()

    fun postPageEvent(eventName: String, detailJson: String)

    fun runOnMain(block: () -> Unit)

    /** One-shot or long-lived. The returned function removes the listener. */
    fun addResumeListener(listener: () -> Unit): () -> Unit

    fun notificationsEnabled(): Boolean

    /** True when exact alarms need no further settings screen. */
    fun canScheduleExactAlarms(): Boolean

    /** True when full-screen intents need no further settings screen. */
    fun canUseFullScreenIntent(): Boolean

    /** Screen-on flag for the device plugin. Default no-ops for tests. */
    fun setKeepScreenOn(on: Boolean) {}

    /** Activity orientation flag for the orientation plugin. */
    fun setRequestedOrientation(orientation: Int) {}

    /**
     * Run on the main thread and wait. Inline when already on the main thread,
     * so a bridge call that is already there does not deadlock.
     */
    fun runOnMainSync(block: () -> Unit): Boolean {
        block()
        return true
    }

    /** Run a script in the host page. The ads plugin uses this for the play result. */
    fun runPageScript(script: String) {}

    /** Activity for a plugin that must present a system UI. Null in tests. */
    fun pageActivity(): Activity? = null

    /** True while the host page activity is resumed. */
    fun pageResumed(): Boolean = true

    /** True after the host page view exists. */
    fun pageReady(): Boolean = true
}
