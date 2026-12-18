package app.sepzok.runtime.lan

import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.io.FileInputStream

/** Serves caller-side delivery handles. Prefix `/delivery/` is registered before `/`. */
class DeliveryPathHandler(
    private val filesDir: File,
) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val id = path.trim().trimStart('/').substringBefore('/')
        val file = DeliveryCache.resolve(filesDir, id) ?: return null
        return WebResourceResponse(
            DeliveryCache.contentType(filesDir, id),
            null,
            FileInputStream(file),
        )
    }

    companion object {
        const val URL_PREFIX = "/delivery/"
    }
}
