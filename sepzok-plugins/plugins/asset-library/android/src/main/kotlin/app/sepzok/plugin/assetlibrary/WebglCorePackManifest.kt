package app.sepzok.plugin.assetlibrary

import app.sepzok.plugin.AssetKitBridge
import app.sepzok.plugin.AssetKitPackException
import app.sepzok.plugin.AssetKitPackFile
import app.sepzok.plugin.AssetKitPackSpec

/** Twin: `src/lib/assetKits/webglCorePack.ts`. The host supplies the module URL base. */
object WebglCorePackManifest {
    const val PACK_ID = "webgl-core-ondevice"
    const val BYTES = 4_091_138L
    const val MIN_AVAIL_MB = 20L
    const val INSTALL_REL = "asset-kits/webgl-core"

    data class ModuleFile(
        val id: String,
        val fileName: String,
        val bytes: Long,
        val sha256: String,
    )

    val FILES: List<ModuleFile> =
        listOf(
            ModuleFile(
                id = "textures-core",
                fileName = "textures-core.js",
                bytes = 2_676_798L,
                sha256 = "eb9a65122027159baaae0ee063c35823a11b68f498610884edb50bc84cf1e643",
            ),
            ModuleFile(
                id = "sfx-core",
                fileName = "sfx-core.js",
                bytes = 576_005L,
                sha256 = "2e08e11d18b7f255d4c466e62048dc857cabc2b8c90301ece5e16a331fb84678",
            ),
            ModuleFile(
                id = "character-kit",
                fileName = "character-kit.js",
                bytes = 838_335L,
                sha256 = "64c31b522324abbb619299ebc0b87a7d821b83342e2b441f44ad204ffab773b3",
            ),
        )

    fun hostedUrl(fileName: String): String {
        val base = AssetKitBridge.moduleBase?.trim()?.trimEnd('/').orEmpty()
        if (base.isEmpty()) {
            throw AssetKitPackException(500, "立体游戏素材地址不可用", "asset_kit_no_base")
        }
        return "$base/$fileName"
    }

    fun toSpec(): AssetKitPackSpec =
        AssetKitPackSpec(
            id = PACK_ID,
            installRelDir = INSTALL_REL,
            files =
                FILES.map { file ->
                    AssetKitPackFile(
                        path = file.fileName,
                        url = hostedUrl(file.fileName),
                        sha256 = file.sha256,
                        sizeBytes = file.bytes,
                    )
                },
            bytes = BYTES,
            minAvailMb = MIN_AVAIL_MB,
            markerText = FILES.joinToString(",") { it.sha256 },
        )
}
