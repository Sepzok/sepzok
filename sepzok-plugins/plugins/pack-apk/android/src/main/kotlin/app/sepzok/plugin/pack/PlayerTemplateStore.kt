package app.sepzok.plugin.pack

import android.content.Context
import android.util.Log
import java.io.FileNotFoundException
import java.io.InputStream

/** Pack template is an asset of this plugin. Login templates are gone. */
class PlayerTemplateStore(
    private val context: Context,
) {
    enum class Kind {
        LOCAL,
    }

    fun hasUsableTemplate(kind: Kind): Boolean {
        return kind == Kind.LOCAL && hasAssetFallback()
    }

    fun openTemplate(kind: Kind): InputStream {
        if (kind != Kind.LOCAL || !hasAssetFallback()) {
            throw PackException("还没有打包模板。请先更新应用。")
        }
        return context.assets.open(ASSET_FALLBACK)
    }

    companion object {
        private const val TAG = "PlayerTemplate"
        const val ASSET_FALLBACK = "player-template.apk"

        @Suppress("UNUSED_PARAMETER")
        fun resolvePackTemplateKind(region: String, requested: String?): Kind {
            if (requested?.trim().equals("cloud", ignoreCase = true)) {
                throw PackException("不能打包需要账号的应用")
            }
            return Kind.LOCAL
        }
    }

    private fun hasAssetFallback(): Boolean {
        return try {
            context.assets.open(ASSET_FALLBACK).close()
            true
        } catch (_: FileNotFoundException) {
            false
        } catch (e: Throwable) {
            Log.w(TAG, "player template asset present but open failed", e)
            true
        }
    }
}
