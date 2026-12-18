package app.sepzok.runtime.ondevice

import app.sepzok.plugin.pack.PackageRewriter
import java.io.ByteArrayInputStream
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class OnDeviceShareContractTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Before
    fun wirePackInstalled() {
        OnDeviceShareContract.isPackInstalled = { filesDir, spec ->
            OnDevicePackInstaller.isInstalled(filesDir, spec)
        }
    }

    @Test
    fun hostShareAuthorityFollowsApplicationId() {
        assertEquals(
            "com.sepzok.app.ondevice.host",
            OnDeviceShareContract.shareAuthorityFor("com.sepzok.app"),
        )
        assertEquals(
            "com.example.legacy.ondevice.host",
            OnDeviceShareContract.shareAuthorityFor("com.example.legacy"),
        )
        assertTrue(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains(
                "com.sepzok.app.oss.x.ondevice.host",
            ),
        )
        assertTrue(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains(
                "com.sepzok.app.oss.x.dev.ondevice.host",
            ),
        )
        assertFalse(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains(
                "com.sepzok.app.oss.ondevice.host",
            ),
        )
        assertFalse(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains("com.sepzok.app.ondevice.host"),
        )
        assertFalse(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains(
                "com.example.legacy.ondevice.host",
            ),
        )
        assertFalse(
            OnDeviceShareContract.shareAuthoritiesToProbe().contains(
                "app.example.runtime.ondevice.host",
            ),
        )
        assertFalse(
            OnDeviceShareContract.shareAuthorityFor("com.sepzok.app") ==
                OnDeviceShareContract.shareAuthorityFor("com.example.legacy"),
        )
    }

    @Test
    fun allowsPackedPlayerPackageNames() {
        assertTrue(
            OnDeviceShareContract.isAllowedCallerPackage(PackageRewriter.PLACEHOLDER_PACKAGE),
        )
        assertTrue(
            OnDeviceShareContract.isAllowedCallerPackage(
                PackageRewriter.packageNameFor("acct", "note-1", 30),
            ),
        )
        assertTrue(
            OnDeviceShareContract.isAllowedCallerPackage("app.suyzoy.play.x0123456789a"),
        )
        assertTrue(
            OnDeviceShareContract.isAllowedCallerPackage("app.pocket.play.x0123456789a"),
        )
        assertTrue(
            OnDeviceShareContract.isAllowedCallerPackage(
                PackageRewriter.packageNameFor("", "note-1", 28),
            ),
        )
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage(null))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage(""))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage("app.example.runtime"))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage("app.random.app.x0123456789a"))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage("app.pocket.play.x00000000000.evil"))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage("app.pocket.play.x0000000000"))
        assertFalse(OnDeviceShareContract.isAllowedCallerPackage("app.pocket.play.xABCDEF00000"))
    }

    @Test
    fun rejectsPathTraversal() {
        assertNull(OnDeviceShareContract.normalizeRelPath("../secret"))
        assertNull(OnDeviceShareContract.normalizeRelPath("speech-engine/../ondevice-models/x"))
        assertNull(OnDeviceShareContract.normalizeRelPath("cache/share/x"))
        assertNull(OnDeviceShareContract.normalizeRelPath("/speech-engine/1.13.5/x"))
        assertEquals(
            "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so",
            OnDeviceShareContract.normalizeRelPath(
                "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so",
            ),
        )
        assertEquals(
            "image-engine/be0e34480dad/arm64-v8a/libsepzok_image.so",
            OnDeviceShareContract.normalizeRelPath(
                "image-engine/be0e34480dad/arm64-v8a/libsepzok_image.so",
            ),
        )
        assertNull(OnDeviceShareContract.normalizeRelPath("image-engine/../secret"))
        assertEquals(
            "llm-engine/b9222/arm64-v8a/libsepzok_llm.so",
            OnDeviceShareContract.normalizeRelPath(
                "llm-engine/b9222/arm64-v8a/libsepzok_llm.so",
            ),
        )
        assertEquals(
            "needle-engine/needle2/arm64-v8a/libsepzok_needle.so",
            OnDeviceShareContract.normalizeRelPath(
                "needle-engine/needle2/arm64-v8a/libsepzok_needle.so",
            ),
        )
        assertNull(OnDeviceShareContract.normalizeRelPath("llm-engine/../secret"))
        assertNull(OnDeviceShareContract.normalizeRelPath("needle-engine/../secret"))
        assertNull(OnDeviceShareContract.normalizeRelPath("ondevice-image-packs/fast/x"))
    }

    @Test
    fun resolveSharedFileStaysInAllowedTrees() {
        val filesDir = tmp.newFolder("files")
        val allowed = File(filesDir, "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so")
        allowed.parentFile!!.mkdirs()
        allowed.writeText("so")
        val outside = File(filesDir, "secret.txt")
        outside.writeText("no")

        val resolved =
            OnDeviceShareContract.resolveSharedFile(
                filesDir,
                "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so",
            )
        assertEquals(allowed.canonicalFile, resolved?.canonicalFile)
        assertNull(OnDeviceShareContract.resolveSharedFile(filesDir, "secret.txt"))
        assertNull(
            OnDeviceShareContract.resolveSharedFile(
                filesDir,
                "speech-engine/1.13.5/../../secret.txt",
            ),
        )
    }

    @Test
    fun catalogListsOnlyInstalledTrees() {
        val filesDir = tmp.newFolder("files")
        val engine = File(filesDir, "speech-engine/1.13.5")
        File(engine, "arm64-v8a").mkdirs()
        File(engine, ".installed").writeText("sha")
        File(engine, "arm64-v8a/libonnxruntime.so").writeText("a")
        File(engine, "arm64-v8a/libsherpa-onnx-c-api.so").writeText("b")
        File(engine, "arm64-v8a/libsherpa-onnx-cxx-api.so").writeText("c")
        File(engine, "arm64-v8a/libsherpa-onnx-jni.so").writeText("d")

        val pack = File(filesDir, "speech-packs/speech-asr-ondevice-zh")
        pack.mkdirs()
        File(pack, ".installed").writeText("pack")
        File(pack, "model.onnx").writeText("onnx")

        val stale = File(filesDir, "speech-packs/speech-tts-old")
        stale.mkdirs()
        File(stale, "model.onnx").writeText("no-marker")

        val model = File(filesDir, "ondevice-models/qwen35-08b")
        model.mkdirs()
        File(model, ".installed").writeText("ok")
        File(model, "model.gguf").writeText("gguf")

        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                "speech-engine-ondevice",
                listOf(
                    "libonnxruntime.so",
                    "libsherpa-onnx-c-api.so",
                    "libsherpa-onnx-cxx-api.so",
                    "libsherpa-onnx-jni.so",
                ),
            )
        val ids = catalog.map { it.id }.toSet()
        assertTrue(ids.contains("speech-engine-ondevice"))
        assertTrue(ids.contains("speech-asr-ondevice-zh"))
        assertTrue(ids.contains("qwen35-08b"))
        assertFalse(ids.contains("speech-tts-old"))
        assertTrue(catalog.any { it.relPath.endsWith("libonnxruntime.so") })
        assertTrue(catalog.any { it.relPath.endsWith(".installed") && it.kind == "speech" })
        assertFalse(ids.contains("image-engine-ondevice"))
    }

    @Test
    fun catalogListsLlmAndNeedleEnginesWhenComplete() {
        val filesDir = tmp.newFolder("files")
        val llm = File(filesDir, "llm-engine/b9222")
        File(llm, "arm64-v8a").mkdirs()
        File(llm, ".installed").writeText("sha")
        File(llm, "arm64-v8a/libsepzok_llm.so").writeText("so")
        val needle = File(filesDir, "needle-engine/needle2")
        File(needle, "arm64-v8a").mkdirs()
        File(needle, ".installed").writeText("sha")
        File(needle, "arm64-v8a/libsepzok_needle.so").writeText("so")

        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                listOf(
                    OnDevicePackSpec(
                        id = "llm-engine-ondevice",
                        layout = OnDevicePackLayout.ARCHIVE,
                        installRelDir = "llm-engine/b9222",
                        files = listOf(OnDevicePackFile("archive", emptyList(), "", 0)),
                        bytes = 0,
                        shareKind = OnDeviceShareContract.KIND_LLM_ENGINE,
                        requiredAfterExtract = listOf("arm64-v8a/libsepzok_llm.so"),
                    ),
                    OnDevicePackSpec(
                        id = "needle-engine-ondevice",
                        layout = OnDevicePackLayout.ARCHIVE,
                        installRelDir = "needle-engine/needle2",
                        files = listOf(OnDevicePackFile("archive", emptyList(), "", 0)),
                        bytes = 0,
                        shareKind = OnDeviceShareContract.KIND_NEEDLE_ENGINE,
                        requiredAfterExtract = listOf("arm64-v8a/libsepzok_needle.so"),
                    ),
                ),
            )
        assertTrue(catalog.any { it.kind == "llm-engine" && it.id == "llm-engine-ondevice" })
        assertTrue(catalog.any { it.kind == "needle-engine" && it.id == "needle-engine-ondevice" })
        assertTrue(catalog.any { it.relPath.endsWith("libsepzok_llm.so") })
        assertTrue(catalog.any { it.relPath.endsWith("libsepzok_needle.so") })
    }

    @Test
    fun catalogListsImageEngineWhenComplete() {
        val filesDir = tmp.newFolder("files")
        val image = File(filesDir, "image-engine/be0e34480dad")
        File(image, "arm64-v8a").mkdirs()
        File(image, ".installed").writeText("sha")
        File(image, "arm64-v8a/libsepzok_image.so").writeText("so")

        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                "speech-engine-ondevice",
                listOf("libonnxruntime.so"),
                "be0e34480dad",
                "image-engine-ondevice",
                listOf("libsepzok_image.so"),
            )
        assertTrue(catalog.any { it.kind == "image-engine" && it.id == "image-engine-ondevice" })
        assertTrue(catalog.any { it.relPath.endsWith("libsepzok_image.so") })
    }

    @Test
    fun catalogSkipsImageEngineWhenSoMissing() {
        val filesDir = tmp.newFolder("files")
        val image = File(filesDir, "image-engine/be0e34480dad")
        image.mkdirs()
        File(image, ".installed").writeText("sha")
        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                "speech-engine-ondevice",
                listOf("libonnxruntime.so"),
                "be0e34480dad",
                "image-engine-ondevice",
                listOf("libsepzok_image.so"),
            )
        assertTrue(catalog.none { it.kind == "image-engine" })
    }

    @Test
    fun catalogDoesNotListImageModelPacks() {
        val filesDir = tmp.newFolder("files")
        val image = File(filesDir, "ondevice-image-packs/image-ondevice-fast")
        image.mkdirs()
        File(image, ".installed").writeText("sha")
        File(image, "sd_turbo.safetensors").writeText("weights")
        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                "speech-engine-ondevice",
                listOf("libonnxruntime.so"),
                "be0e34480dad",
                "image-engine-ondevice",
                listOf("libsepzok_image.so"),
            )
        assertTrue(catalog.none { it.relPath.contains("ondevice-image-packs") })
        assertTrue(catalog.none { it.id == "image-ondevice-fast" })
    }

    @Test
    fun catalogSkipsEngineWhenLibsMissing() {
        val filesDir = tmp.newFolder("files")
        val engine = File(filesDir, "speech-engine/1.13.5")
        engine.mkdirs()
        File(engine, ".installed").writeText("sha")
        val catalog =
            OnDeviceShareContract.listCatalog(
                filesDir,
                "1.13.5",
                "speech-engine-ondevice",
                listOf("libonnxruntime.so"),
            )
        assertTrue(catalog.isEmpty())
    }

    @Test
    fun installIntoCopiesThenReplaces() {
        val filesDir = tmp.newFolder("files")
        val entries =
            listOf(
                OnDeviceShareContract.CatalogEntry(
                    "engine",
                    "speech-engine-ondevice",
                    "speech-engine/1.13.5/.installed",
                    3,
                ),
                OnDeviceShareContract.CatalogEntry(
                    "engine",
                    "speech-engine-ondevice",
                    "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so",
                    2,
                ),
            )
        val blobs =
            mapOf(
                "speech-engine/1.13.5/.installed" to "sha",
                "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so" to "so",
            )
        val ok =
            OnDeviceShareContract.installInto(filesDir, "speech-engine/1.13.5", entries, { rel ->
                ByteArrayInputStream(blobs.getValue(rel).toByteArray())
            })
        assertTrue(ok)
        assertEquals("sha", File(filesDir, "speech-engine/1.13.5/.installed").readText())
        assertEquals(
            "so",
            File(filesDir, "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so").readText(),
        )
        assertFalse(File(filesDir, "speech-engine/1.13.5.share-import").exists())
    }

    @Test
    fun installIntoRejectsNestedTraversal() {
        val filesDir = tmp.newFolder("files")
        val entries =
            listOf(
                OnDeviceShareContract.CatalogEntry(
                    "engine",
                    "speech-engine-ondevice",
                    "speech-engine/1.13.5/../../secret.txt",
                    1,
                ),
            )
        val ok =
            OnDeviceShareContract.installInto(filesDir, "speech-engine/1.13.5", entries, { rel ->
                ByteArrayInputStream(rel.toByteArray())
            })
        assertFalse(ok)
        assertNull(
            File(filesDir, "secret.txt").takeIf { it.isFile },
        )
    }

    @Test
    fun installIntoNoopsWithoutEntries() {
        val filesDir = tmp.newFolder("files")
        assertFalse(
            OnDeviceShareContract.installInto(
                filesDir,
                "speech-engine/1.13.5",
                emptyList(),
                { ByteArrayInputStream(ByteArray(0)) },
            ),
        )
    }

    @Test
    fun fileUriPathRoundTrip() {
        val rel = "speech-engine/1.13.5/arm64-v8a/libonnxruntime.so"
        assertEquals(rel, OnDeviceShareContract.relPathFromFileUriPath("/file/$rel"))
        assertNull(OnDeviceShareContract.relPathFromFileUriPath("/catalog"))
        assertNotNull(OnDeviceShareContract.relPathFromFileUriPath("/file/speech-packs/x/.installed"))
    }
}
