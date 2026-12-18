package app.sepzok.plugin.gallery

import app.sepzok.plugin.HostContext

/** The merged manifest is the capability. Photo picker does not need this module. */
object GalleryWideReadPlugin {
    fun register(@Suppress("UNUSED_PARAMETER") host: HostContext) = Unit
}
