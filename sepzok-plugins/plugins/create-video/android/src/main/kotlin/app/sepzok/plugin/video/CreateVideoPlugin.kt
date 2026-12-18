package app.sepzok.plugin.video

import app.sepzok.plugin.HostContext

/** The editor is created by CreateVideoInitProvider. This only satisfies module registration. */
object CreateVideoPlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) = Unit
}
