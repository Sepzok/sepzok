package app.sepzok.plugin.assetlibrary

import java.io.File

/** Installed core kit JS under filesDir/asset-kits/. */
object AssetKitFiles {
    fun resolve(filesDir: File, path: String): File? {
        val cleaned = path.trim().trimStart('/')
        if (cleaned.isEmpty() || cleaned.contains("..") || !cleaned.endsWith(".js")) {
            return null
        }
        if (cleaned.contains('\\') || cleaned.startsWith("/")) return null
        val root = File(filesDir, "asset-kits").canonicalFile
        val target = File(root, cleaned).canonicalFile
        val prefix = root.path + File.separator
        if (!target.path.startsWith(prefix)) return null
        if (!target.isFile) return null
        return target
    }
}
