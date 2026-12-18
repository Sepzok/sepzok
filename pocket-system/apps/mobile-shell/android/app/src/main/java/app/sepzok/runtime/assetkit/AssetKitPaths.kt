package app.sepzok.runtime.assetkit

import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import app.sepzok.plugin.AssetKitBridge
import java.io.File
import java.io.FileInputStream

/** Serves installed kit JS only when the asset-kit plugin registered a resolver. */
fun WebViewAssetLoader.Builder.addInstalledAssetKits(filesDir: File) {
    val resolve = AssetKitBridge.resolveInstalledJs ?: return
    addPathHandler(
        AssetKitBridge.URL_PREFIX,
        object : WebViewAssetLoader.PathHandler {
            override fun handle(path: String): WebResourceResponse? {
                val file = resolve(filesDir, path) ?: return null
                return WebResourceResponse(
                    "text/javascript",
                    "utf-8",
                    FileInputStream(file),
                )
            }
        },
    )
}
