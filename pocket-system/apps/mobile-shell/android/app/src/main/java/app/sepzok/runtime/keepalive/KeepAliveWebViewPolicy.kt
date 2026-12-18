package app.sepzok.runtime.keepalive

/**
 * Pin the Activity WebView renderer so returning from the background does not
 * kill Chromium and remount the SPA (wallpaper → list skeleton → empty desktop).
 * A keep-alive lease still drives timer resume ticks for the Studio HUD.
 * This is not the Agent loop heartbeat: installed-app Studio turns run in
 * [app.sepzok.runtime.studio.StudioAgentCore].
 */
object KeepAliveWebViewPolicy {
    const val RESUME_TICK_MS: Long = 2_000L

    fun waivedWhenNotVisible(leaseCount: Int): Boolean = false

    fun shouldResumeTimersOnPause(leaseCount: Int): Boolean = leaseCount > 0

    fun shouldPinRenderer(leaseCount: Int): Boolean = true

    fun shouldTickResume(leaseCount: Int): Boolean = leaseCount > 0
}
