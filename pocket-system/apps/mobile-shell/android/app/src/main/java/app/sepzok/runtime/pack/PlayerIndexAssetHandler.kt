package app.sepzok.runtime.pack

import android.content.Context
import app.sepzok.packinline.PlayerBootInline
import app.sepzok.runtime.BuildConfig
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream

/** Inject bundled sepzok app meta into index.html on player APK cold start. */
class PlayerIndexAssetHandler(
    private val context: Context,
    private val assetsHandler: WebViewAssetLoader.AssetsPathHandler,
) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        if (path != "/index.html" && path != "index.html") {
            return assetsHandler.handle(path)
        }
        val base =
            assetsHandler.handle("/index.html")
                ?: assetsHandler.handle("index.html")
                ?: return null
        val html =
            try {
                base.data.use { it.readBytes() }
            } catch (_: Throwable) {
                return base
            }
        val bundled =
            try {
                context.assets.open(BuildConfig.PLAYER_BUNDLED_ASSET).use { input ->
                    input.readBytes().toString(Charsets.UTF_8)
                }
            } catch (_: Throwable) {
                return base
            }
        if (bundled.isBlank()) return base
        val injected = PlayerBootInline.inject(html, bundled)
        return WebResourceResponse(
            "text/html",
            "utf-8",
            ByteArrayInputStream(injected),
        )
    }
}
