package app.sepzok.plugin.pack

import app.sepzok.packinline.PlayerBootInline
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/**
 * Two-pass player-template rewrite. Pass 1 keeps only `resources.arsc` so
 * launcher paths can be read. Pass 2 reopens the template and writes each
 * other entry immediately. DEX is copied unchanged — rewriting it breaks
 * ART string_ids / checksums (ClassNotFoundException on PocketApp).
 */
object PlayerZipRewriter {
    const val ARSC_ENTRY = "resources.arsc"
    const val MANIFEST_ENTRY = "AndroidManifest.xml"
    val BUNDLED_ENTRY: String = BuildConfig.PLAYER_BUNDLED_ENTRY
    const val META_ENTRY = "assets/player/export-meta.json"

    data class Request(
        val packageJson: String,
        val name: String,
        val appId: String,
        val packageName: String,
        val versionCode: Int,
        val versionName: String,
        val iconPng: ByteArray?,
        val iconBackground: String,
        val iconColor: String,
        val stripAssetPrefixes: List<String> = emptyList(),
    )

    data class Stats(
        val templateOpens: Int,
        val pass1Retained: List<String>,
        val replacedIcons: Int,
        val strippedEntries: Int,
    )

    private const val ASSETS_ROOT = "assets/"
    private const val PLAYER_ROOT = "assets/player/"

    /**
     * Authority for the `stripAssetPrefixes` contract. Each prefix must name a
     * sub-tree under `assets/` (never the root, never `assets/player/`).
     */
    fun validateStripAssetPrefixes(prefixes: List<String>) {
        for (p in prefixes) {
            val ok =
                p.startsWith(ASSETS_ROOT) &&
                    p.length > ASSETS_ROOT.length &&
                    p.endsWith("/") &&
                    !p.contains("..") &&
                    !p.startsWith(PLAYER_ROOT) &&
                    !PLAYER_ROOT.startsWith(p)
            if (!ok) throw PlayerZipRewriteException("打包请求的资源裁剪列表不合法")
        }
    }

    private fun matchesStrip(nameOnZip: String, prefixes: List<String>): Boolean =
        prefixes.any { nameOnZip.startsWith(it) }

    fun detectPlaceholderLength(openTemplate: () -> InputStream): Int {
        openTemplate().use { input ->
            ZipInputStream(input).use { zin ->
                while (true) {
                    val entry = zin.nextEntry ?: break
                    val nameOnZip = normalizeEntryName(entry.name) ?: continue
                    if (nameOnZip != MANIFEST_ENTRY && nameOnZip != ARSC_ENTRY) {
                        drain(zin)
                        continue
                    }
                    val raw = zin.readBytes()
                    val len = PackageRewriter.placeholderLengthIn(raw)
                    if (len != null) return len
                }
            }
        }
        throw PlayerZipRewriteException("安装包模板包名对不上，请先更新应用")
    }

    fun rewrite(
        openTemplate: () -> InputStream,
        outFile: File,
        request: Request,
        replaceLauncher: (zipPath: String, raw: ByteArray, size: Int) -> ByteArray,
    ): Stats {
        var templateOpens = 0
        validateStripAssetPrefixes(request.stripAssetPrefixes)
        val strip = normalizedStrip(request)
        val bundled = request.packageJson.toByteArray(Charsets.UTF_8)
        val meta = exportMeta(request)
        return try {
            var arsc: ByteArray? = null
            var hasNamedLauncher = false
            openTemplate().use { input ->
                templateOpens += 1
                ZipInputStream(input).use { zin ->
                    val seen = HashSet<String>()
                    while (true) {
                        val entry = zin.nextEntry ?: break
                        val nameOnZip = normalizeEntryName(entry.name) ?: continue
                        if (!seen.add(nameOnZip)) {
                            drain(zin)
                            continue
                        }
                        if (nameOnZip == ARSC_ENTRY) {
                            arsc = zin.readBytes()
                        } else {
                            if (LauncherIconPng.sizeForZipPath(nameOnZip) != null) {
                                hasNamedLauncher = true
                            }
                            drain(zin)
                        }
                    }
                }
            }
            val launcherPaths = ArscLauncherIcons.zipPaths(arsc)
            if (launcherPaths.isEmpty() && !hasNamedLauncher) {
                throw PlayerZipRewriteException("安装包模板没有启动图标，请先检查应用更新")
            }
            val retained = if (arsc != null) listOf(ARSC_ENTRY) else emptyList()
            var replaced = 0
            var stripped = 0
            openTemplate().use { input ->
                templateOpens += 1
                ZipOutputStream(FileOutputStream(outFile)).use { zout ->
                    ZipInputStream(input).use { zin ->
                        val seen = HashSet<String>()
                        while (true) {
                            val entry = zin.nextEntry ?: break
                            val nameOnZip = normalizeEntryName(entry.name) ?: continue
                            if (!seen.add(nameOnZip)) {
                                drain(zin)
                                continue
                            }
                            if (matchesStrip(nameOnZip, strip)) {
                                check(nameOnZip != BUNDLED_ENTRY && nameOnZip != META_ENTRY) {
                                    "stripped entry must not be a bundled or meta entry"
                                }
                                drain(zin)
                                stripped += 1
                                continue
                            }
                            val raw = zin.readBytes()
                            val method =
                                if (entry.method == ZipEntry.STORED) {
                                    ZipEntry.STORED
                                } else {
                                    ZipEntry.DEFLATED
                                }
                            val rewritten =
                                rewriteEntry(
                                    nameOnZip,
                                    raw,
                                    request,
                                    launcherPaths,
                                    replaceLauncher,
                                )
                            if (!PackageRewriter.protectedActionsUnchanged(raw, rewritten)) {
                                throw PlayerZipRewriteException("打包改写了闹钟标识，已中止")
                            }
                            if (
                                LauncherIconPng.sizeForEntry(
                                    nameOnZip,
                                    raw,
                                    launcherPaths,
                                ) != null
                            ) {
                                replaced += 1
                            }
                            putEntry(zout, nameOnZip, rewritten, method)
                        }
                    }
                    putEntry(zout, BUNDLED_ENTRY, bundled, ZipEntry.DEFLATED)
                    putEntry(zout, META_ENTRY, meta, ZipEntry.DEFLATED)
                }
            }
            if (replaced == 0) {
                throw PlayerZipRewriteException("应用图标无法写入安装包")
            }
            Stats(
                templateOpens = templateOpens,
                pass1Retained = retained,
                replacedIcons = replaced,
                strippedEntries = stripped,
            )
        } catch (e: PlayerZipRewriteException) {
            throw e
        } catch (e: java.util.zip.ZipException) {
            throw PlayerZipRewriteException("安装包模板无法读取，请稍后再试", e)
        }
    }

    internal fun rewriteEntry(
        nameOnZip: String,
        raw: ByteArray,
        request: Request,
        launcherPaths: Set<String>,
        replaceLauncher: (zipPath: String, raw: ByteArray, size: Int) -> ByteArray,
    ): ByteArray {
        if (nameOnZip == PlayerBootInline.INDEX_HTML_ENTRY) {
            return PlayerBootInline.inject(raw, request.packageJson)
        }
        val launcherSize = LauncherIconPng.sizeForEntry(nameOnZip, raw, launcherPaths)
        if (launcherSize != null) {
            return replaceLauncher(nameOnZip, raw, launcherSize)
        }
        if (nameOnZip.endsWith(".dex")) return raw
        if (nameOnZip != MANIFEST_ENTRY && nameOnZip != ARSC_ENTRY) return raw
        if (nameOnZip == MANIFEST_ENTRY && !PackageRewriter.hasPlayerPackagePlaceholder(raw)) {
            throw PlayerZipRewriteException("安装包模板包名对不上，请先更新应用")
        }
        val hadPackagePlaceholder = PackageRewriter.hasPlayerPackagePlaceholder(raw)
        var next =
            PackageRewriter.rewritePlayerIdentity(
                raw,
                request.packageName,
                request.name,
                rewriteLabel = true,
            )
        next = PackageRewriter.rewriteVersionName(next, request.versionName)
        if (nameOnZip == MANIFEST_ENTRY) {
            next =
                PackageRewriter.replaceIntLe(
                    next,
                    PackageRewriter.PLACEHOLDER_VERSION_CODE,
                    request.versionCode,
                )
        }
        if (hadPackagePlaceholder) {
            if (PackageRewriter.hasPlayerPackagePlaceholder(next)) {
                throw PlayerZipRewriteException("安装包模板包名无法改写")
            }
            if (!PackageRewriter.containsPackageToken(next, request.packageName)) {
                throw PlayerZipRewriteException("安装包模板包名无法改写")
            }
        }
        return next
    }

    private fun normalizeEntryName(raw: String?): String? {
        val nameOnZip = raw?.trim().orEmpty()
        if (nameOnZip.isEmpty() || nameOnZip.endsWith("/")) return null
        if (nameOnZip.startsWith("META-INF/")) return null
        if (nameOnZip == BUNDLED_ENTRY || nameOnZip == META_ENTRY) return null
        return nameOnZip
    }

    private fun drain(zin: ZipInputStream) {
        val buf = ByteArray(8192)
        while (zin.read(buf) >= 0) {
            // discard
        }
    }

    private fun normalizedStrip(request: Request): List<String> =
        request.stripAssetPrefixes.distinct().sorted()

    private fun exportMeta(request: Request): ByteArray {
        val stripped =
            normalizedStrip(request).joinToString(",", "[", "]") { jsonString(it) }
        val body =
            "{" +
                "\"id\":${jsonString(request.appId)}," +
                "\"name\":${jsonString(request.name)}," +
                "\"packageName\":${jsonString(request.packageName)}," +
                "\"versionCode\":${request.versionCode}," +
                "\"versionName\":${jsonString(request.versionName)}," +
                "\"strippedAssetPrefixes\":$stripped" +
                "}"
        return body.toByteArray(Charsets.UTF_8)
    }

    private fun jsonString(value: String): String {
        val escaped =
            value
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
        return "\"$escaped\""
    }

    private fun putEntry(
        zout: ZipOutputStream,
        name: String,
        data: ByteArray,
        method: Int,
    ) {
        val entry = ZipEntry(name)
        if (method == ZipEntry.STORED) {
            entry.method = ZipEntry.STORED
            entry.size = data.size.toLong()
            entry.compressedSize = data.size.toLong()
            val crc = java.util.zip.CRC32()
            crc.update(data)
            entry.crc = crc.value
        } else {
            entry.method = ZipEntry.DEFLATED
        }
        zout.putNextEntry(entry)
        zout.write(data)
        zout.closeEntry()
    }
}

class PlayerZipRewriteException(
    message: String,
    cause: Throwable? = null,
) : RuntimeException(message, cause)
