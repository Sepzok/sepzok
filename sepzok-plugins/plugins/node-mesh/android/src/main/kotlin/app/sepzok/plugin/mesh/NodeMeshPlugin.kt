package app.sepzok.plugin.mesh

import app.sepzok.plugin.HostContext
import app.sepzok.plugin.PageAssetRoutes
import app.sepzok.runtime.lan.DeliveryCache
import app.sepzok.runtime.lan.DeliveryPathHandler
import java.io.FileInputStream

object NodeMeshPlugin {
    fun register(host: HostContext) {
        val filesDir = host.appContext.filesDir
        DeliveryCache.clear(filesDir)
        PageAssetRoutes.put(DeliveryPathHandler.URL_PREFIX) { path ->
            val id = path.trim().trimStart('/').substringBefore('/')
            val file = DeliveryCache.resolve(filesDir, id) ?: return@put null
            PageAssetRoutes.Asset(DeliveryCache.contentType(filesDir, id), FileInputStream(file))
        }
    }
}
