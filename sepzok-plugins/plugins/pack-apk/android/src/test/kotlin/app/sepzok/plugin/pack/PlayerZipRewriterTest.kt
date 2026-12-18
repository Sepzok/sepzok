package app.sepzok.plugin.pack

import app.sepzok.packinline.PlayerBootInline

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

class PlayerZipRewriterTest {
    @Test
    fun streamsTwoPassesAndLeavesDexUntouched() {
        val dex =
            ("dex\nXXXX" + PackageRewriter.PLACEHOLDER_PACKAGE + "example.note.PocketApp")
                .toByteArray(Charsets.UTF_8)
        val manifest =
            (
                "pkg=" + PackageRewriter.PLACEHOLDER_PACKAGE +
                    ";label=" + PackageRewriter.LABEL_PLACEHOLDER +
                    ";ver=" + PackageRewriter.PLACEHOLDER_VERSION_NAME
                ).toByteArray(Charsets.UTF_8) +
                PackageRewriter.PLACEHOLDER_VERSION_CODE.let { code ->
                    byteArrayOf(
                        (code and 0xff).toByte(),
                        (code shr 8 and 0xff).toByte(),
                        (code shr 16 and 0xff).toByte(),
                        (code shr 24 and 0xff).toByte(),
                    )
                }
        val html =
            "<html><head></head><body>player</body></html>".toByteArray(Charsets.UTF_8)
        val launcher = ByteArray(32) { 7 }
        val bulky = ByteArray(256 * 1024) { 0x5A }
        val arsc = byteArrayOf(0x02, 0x00, 0x0C, 0x00, 0x0C, 0x00, 0x00, 0x00, 0, 0, 0, 0)
        val template =
            zipBytes(
                "payload.bin" to bulky,
                PlayerZipRewriter.MANIFEST_ENTRY to manifest,
                "classes.dex" to dex,
                "res/mipmap-mdpi-v4/ic_launcher.png" to launcher,
                PlayerBootInline.INDEX_HTML_ENTRY to html,
                PlayerZipRewriter.ARSC_ENTRY to arsc,
            )
        var opens = 0
        val icons = ArrayList<Int>()
        val out = File.createTempFile("player-zip", ".apk")
        out.deleteOnExit()
        val pkgA = PackageRewriter.packageNameFor("note-1")
        val stats =
            PlayerZipRewriter.rewrite(
                openTemplate = {
                    opens += 1
                    ByteArrayInputStream(template)
                },
                outFile = out,
                request = request(pkgA, "Snap", 3),
                replaceLauncher = { _, _, size ->
                    icons.add(size)
                    byteArrayOf(size.toByte())
                },
            )
        assertEquals(2, stats.templateOpens)
        assertEquals(2, opens)
        assertEquals(listOf(PlayerZipRewriter.ARSC_ENTRY), stats.pass1Retained)
        assertEquals(1, stats.replacedIcons)
        assertEquals(listOf(48), icons)
        val written = readZip(out)
        assertTrue(written.getValue("classes.dex").contentEquals(dex))
        val manifestText = String(written.getValue(PlayerZipRewriter.MANIFEST_ENTRY), Charsets.UTF_8)
        assertTrue(manifestText.contains(pkgA))
        assertTrue(!manifestText.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
        assertTrue(manifestText.contains("Snap"))
        assertTrue(
            String(written.getValue(PlayerBootInline.INDEX_HTML_ENTRY), Charsets.UTF_8)
                .contains(PlayerBootInline.INLINE_ID),
        )
        assertTrue(written.containsKey(PlayerZipRewriter.BUNDLED_ENTRY))
        assertTrue(written.containsKey(PlayerZipRewriter.META_ENTRY))
        assertEquals(256 * 1024, written.getValue("payload.bin").size)
    }

    @Test
    fun secondPackageAndCjkLabelRewriteManifestOnly() {
        val dex =
            ("dex\n" + PackageRewriter.PLACEHOLDER_PACKAGE).toByteArray(Charsets.UTF_8)
        val manifest =
            (
                PackageRewriter.PLACEHOLDER_PACKAGE +
                    PackageRewriter.LABEL_PLACEHOLDER +
                    PackageRewriter.PLACEHOLDER_VERSION_NAME
                ).toByteArray(Charsets.UTF_8)
        val template =
            zipBytes(
                PlayerZipRewriter.MANIFEST_ENTRY to manifest,
                "classes2.dex" to dex,
                "res/mipmap-xxxhdpi-v4/ic_launcher_round.png" to ByteArray(8),
                PlayerBootInline.INDEX_HTML_ENTRY to
                    "<html><head></head></html>".toByteArray(Charsets.UTF_8),
            )
        val out = File.createTempFile("player-zip-cjk", ".apk")
        out.deleteOnExit()
        val pkgB = PackageRewriter.packageNameFor("demo-2")
        assertTrue(pkgB != PackageRewriter.packageNameFor("note-1"))
        PlayerZipRewriter.rewrite(
            openTemplate = { ByteArrayInputStream(template) },
            outFile = out,
            request = request(pkgB, "系统快照", 9),
            replaceLauncher = { _, _, _ -> byteArrayOf(1) },
        )
        val written = readZip(out)
        assertTrue(written.getValue("classes2.dex").contentEquals(dex))
        val manifestText = String(written.getValue(PlayerZipRewriter.MANIFEST_ENTRY), Charsets.UTF_8)
        assertTrue(manifestText.contains(pkgB))
        assertTrue(manifestText.contains(PackageRewriter.padLabel("系统快照").trim()))
        assertTrue(!manifestText.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
    }

    @Test
    fun rewriteEntryCopiesDexAndRewritesManifest() {
        val pkg = PackageRewriter.packageNameFor("entry")
        val req = request(pkg, "日记", 2)
        val dex = ("dex\n" + PackageRewriter.PLACEHOLDER_PACKAGE).toByteArray(Charsets.UTF_8)
        val manifest = PackageRewriter.PLACEHOLDER_PACKAGE.toByteArray(Charsets.UTF_8)
        val replace = { _: String, _: ByteArray, _: Int -> byteArrayOf(9) }
        assertTrue(
            PlayerZipRewriter.rewriteEntry(
                "classes3.dex",
                dex,
                req,
                emptySet(),
                replace,
            ).contentEquals(dex),
        )
        val next =
            PlayerZipRewriter.rewriteEntry(
                PlayerZipRewriter.MANIFEST_ENTRY,
                manifest,
                req,
                emptySet(),
                replace,
            )
        assertTrue(String(next, Charsets.UTF_8).contains(pkg))
        assertTrue(!String(next, Charsets.UTF_8).contains(PackageRewriter.PLACEHOLDER_PACKAGE))
    }

    @Test
    fun detectPlaceholderLengthReadsNewAndLegacyManifests() {
        val next =
            zipBytes(PlayerZipRewriter.MANIFEST_ENTRY to PackageRewriter.PLACEHOLDER_PACKAGE.toByteArray())
        assertEquals(
            30,
            PlayerZipRewriter.detectPlaceholderLength { ByteArrayInputStream(next) },
        )
        val legacy =
            zipBytes(
                PlayerZipRewriter.MANIFEST_ENTRY to
                    PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE.toByteArray(),
            )
        assertEquals(
            28,
            PlayerZipRewriter.detectPlaceholderLength { ByteArrayInputStream(legacy) },
        )
    }

    @Test
    fun rewriteEntryRewritesLegacyPocketManifestPlaceholder() {
        val pkg = PackageRewriter.packageNameFor("", "legacy-manifest", 28)
        val req = request(pkg, "日记", 4)
        val manifest = PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE.toByteArray(Charsets.UTF_8)
        val next =
            PlayerZipRewriter.rewriteEntry(
                PlayerZipRewriter.MANIFEST_ENTRY,
                manifest,
                req,
                emptySet(),
            ) { _, _, _ -> byteArrayOf(9) }
        val text = String(next, Charsets.UTF_8)
        assertTrue(text.contains(pkg))
        assertTrue(!text.contains(PackageRewriter.LEGACY_PLACEHOLDER_PACKAGE))
        assertTrue(!text.contains(PackageRewriter.PLACEHOLDER_PACKAGE))
    }

    @Test
    fun rewriteEntryAbortsManifestWithoutPackagePlaceholder() {
        val pkg = PackageRewriter.packageNameFor("missing-placeholder")
        val req = request(pkg, "日记", 5)
        try {
            PlayerZipRewriter.rewriteEntry(
                PlayerZipRewriter.MANIFEST_ENTRY,
                "package=app.other.play.x00000000000".toByteArray(Charsets.UTF_8),
                req,
                emptySet(),
            ) { _, _, _ -> byteArrayOf(9) }
            throw AssertionError("expected PlayerZipRewriteException")
        } catch (e: PlayerZipRewriteException) {
            assertTrue(e.message!!.contains("包名"))
        }
    }

    @Test
    fun stripsRequestedAssetPrefixAndRecordsMeta() {
        val (written, stats) = rewriteStrip(listOf("assets/sherpa-onnx/"))
        assertTrue(written.keys.none { it.startsWith("assets/sherpa-onnx/") })
        assertTrue(written.containsKey("assets/keep/b.js"))
        assertEquals(1, stats.strippedEntries)
        val meta = String(written.getValue(PlayerZipRewriter.META_ENTRY), Charsets.UTF_8)
        assertTrue(meta.contains("\"strippedAssetPrefixes\":[\"assets/sherpa-onnx/\"]"))
    }

    @Test
    fun noStripKeepsEveryEntryAndEmptyMeta() {
        val (written, stats) = rewriteStrip(emptyList())
        assertTrue(written.containsKey("assets/sherpa-onnx/a.wasm"))
        assertTrue(written.containsKey("assets/keep/b.js"))
        assertEquals(0, stats.strippedEntries)
        val meta = String(written.getValue(PlayerZipRewriter.META_ENTRY), Charsets.UTF_8)
        assertTrue(meta.contains("\"strippedAssetPrefixes\":[]"))
    }

    @Test
    fun rejectsInvalidStripPrefixes() {
        val invalid =
            listOf(
                "res/",
                "assets/../x/",
                "assets/player/",
                "assets/sherpa-onnx",
                "assets/",
            )
        for (prefix in invalid) {
            try {
                rewriteStrip(listOf(prefix))
                throw AssertionError("expected rejection for $prefix")
            } catch (e: PlayerZipRewriteException) {
                assertTrue(e.message!!.contains("裁剪"))
            }
        }
    }

    private fun rewriteStrip(prefixes: List<String>): Pair<Map<String, ByteArray>, PlayerZipRewriter.Stats> {
        val template =
            zipBytes(
                PlayerZipRewriter.MANIFEST_ENTRY to
                    (PackageRewriter.PLACEHOLDER_PACKAGE + PackageRewriter.LABEL_PLACEHOLDER +
                        PackageRewriter.PLACEHOLDER_VERSION_NAME).toByteArray(Charsets.UTF_8) +
                        PackageRewriter.PLACEHOLDER_VERSION_CODE.let { code ->
                            byteArrayOf(
                                (code and 0xff).toByte(),
                                (code shr 8 and 0xff).toByte(),
                                (code shr 16 and 0xff).toByte(),
                                (code shr 24 and 0xff).toByte(),
                            )
                        },
                "classes.dex" to ("dex\n" + PackageRewriter.PLACEHOLDER_PACKAGE).toByteArray(Charsets.UTF_8),
                "res/mipmap-mdpi-v4/ic_launcher.png" to ByteArray(32) { 7 },
                PlayerBootInline.INDEX_HTML_ENTRY to
                    "<html><head></head><body>player</body></html>".toByteArray(Charsets.UTF_8),
                PlayerZipRewriter.ARSC_ENTRY to
                    byteArrayOf(0x02, 0x00, 0x0C, 0x00, 0x0C, 0x00, 0x00, 0x00, 0, 0, 0, 0),
                "assets/sherpa-onnx/a.wasm" to ByteArray(64) { 1 },
                "assets/keep/b.js" to "console.log(1)".toByteArray(Charsets.UTF_8),
            )
        val out = File.createTempFile("player-zip-strip", ".apk")
        out.deleteOnExit()
        val req = request(PackageRewriter.packageNameFor("strip-test"), "Snap", 3)
            .copy(stripAssetPrefixes = prefixes)
        val stats =
            PlayerZipRewriter.rewrite(
                openTemplate = { ByteArrayInputStream(template) },
                outFile = out,
                request = req,
                replaceLauncher = { _, _, size -> byteArrayOf(size.toByte()) },
            )
        return readZip(out) to stats
    }

    private fun request(
        packageName: String,
        name: String,
        versionCode: Int,
    ): PlayerZipRewriter.Request {
        val versionName = PackageRewriter.padVersionName("1.0.0", versionCode)
        return PlayerZipRewriter.Request(
            packageJson =
                """{"format":"sepzok-app","version":1,"app":{"name":"$name","files":{"index.html":"<p>ok</p>"}}}""",
            name = name,
            appId = "app-$versionCode",
            packageName = packageName,
            versionCode = versionCode,
            versionName = versionName,
            iconPng = null,
            iconBackground = "#112233",
            iconColor = "#ffffff",
        )
    }

    private fun zipBytes(vararg entries: Pair<String, ByteArray>): ByteArray {
        val out = ByteArrayOutputStream()
        ZipOutputStream(out).use { zout ->
            for ((name, data) in entries) {
                zout.putNextEntry(ZipEntry(name))
                zout.write(data)
                zout.closeEntry()
            }
        }
        return out.toByteArray()
    }

    private fun readZip(file: File): Map<String, ByteArray> {
        val result = LinkedHashMap<String, ByteArray>()
        ZipInputStream(file.inputStream()).use { zin ->
            while (true) {
                val entry = zin.nextEntry ?: break
                result[entry.name] = zin.readBytes()
            }
        }
        return result
    }
}
