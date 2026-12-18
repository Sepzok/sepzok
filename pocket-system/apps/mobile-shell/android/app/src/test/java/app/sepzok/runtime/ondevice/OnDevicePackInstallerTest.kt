package app.sepzok.runtime.ondevice

import app.sepzok.plugin.PackHostAllowList
import java.io.File
import java.io.InterruptedIOException
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class OnDevicePackInstallerTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @After
    fun resetFetcher() {
        OnDevicePackInstaller.fetcherOverride = null
        OnDevicePackInstaller.cancelAll()
        PackHostAllowList.reset()
    }

    @Test
    fun installsArchiveTarBz2AfterSha() {
        val filesDir = tmp.newFolder("files")
        val soBytes = "native-lib".toByteArray()
        val archiveBytes = tarBz2(mapOf("arm64-v8a/libsepzok_image.so" to soBytes))
        val sha = sha256Hex(archiveBytes)
        val spec =
            OnDevicePackSpec(
                id = "image-engine-ondevice",
                layout = OnDevicePackLayout.ARCHIVE,
                installRelDir = "image-engine/be0e34480dad",
                files =
                    listOf(
                        OnDevicePackFile(
                            path = "pocket-image-be0e34480dad-arm64.tar.bz2",
                            urls =
                                listOf(
                                    "https://packs.example.test/image-packs/x.tar.bz2",
                                ),
                            sha256 = sha,
                            sizeBytes = archiveBytes.size.toLong(),
                        ),
                    ),
                bytes = archiveBytes.size.toLong(),
                shareKind = OnDeviceShareContract.KIND_IMAGE_ENGINE,
                requiredAfterExtract = listOf("arm64-v8a/libsepzok_image.so"),
                markerText = sha,
            )
        PackHostAllowList.replace(setOf("packs.example.test"))
        OnDevicePackInstaller.fetcherOverride =
            OnDevicePackFetcher { _, dest, _, onProgress ->
                dest.parentFile?.mkdirs()
                dest.writeBytes(archiveBytes)
                onProgress(archiveBytes.size.toLong(), archiveBytes.size.toLong())
            }
        OnDevicePackInstaller.downloadAndInstall(filesDir, spec)
        assertTrue(OnDevicePackInstaller.isInstalled(filesDir, spec))
        assertEquals(
            "native-lib",
            File(filesDir, "image-engine/be0e34480dad/arm64-v8a/libsepzok_image.so").readText(),
        )
        assertEquals(sha, File(filesDir, "image-engine/be0e34480dad/.installed").readText())
    }

    @Test
    fun installsFilesAndChecksEachSha() {
        val filesDir = tmp.newFolder("files")
        val llm = "gguf-bytes".toByteArray()
        val mmproj = "mmproj-bytes".toByteArray()
        val spec =
            OnDevicePackSpec(
                id = "qwen35-08b",
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-models/qwen35-08b",
                files =
                    listOf(
                        OnDevicePackFile(
                            path = "Qwen3.5-0.8B-Q4_K_M.gguf",
                            urls =
                                listOf(
                                    "https://www.modelscope.cn/models/unsloth/Qwen3.5-0.8B-GGUF/resolve/master/a.gguf",
                                ),
                            sha256 = sha256Hex(llm),
                            sizeBytes = llm.size.toLong(),
                        ),
                        OnDevicePackFile(
                            path = "mmproj-BF16.gguf",
                            urls =
                                listOf(
                                    "https://www.modelscope.cn/models/unsloth/Qwen3.5-0.8B-GGUF/resolve/master/b.gguf",
                                ),
                            sha256 = sha256Hex(mmproj),
                            sizeBytes = mmproj.size.toLong(),
                        ),
                    ),
                bytes = (llm.size + mmproj.size).toLong(),
                shareKind = OnDeviceShareContract.KIND_LLM,
                markerText = sha256Hex(llm),
            )
        OnDevicePackInstaller.fetcherOverride =
            OnDevicePackFetcher { url, dest, _, onProgress ->
                dest.parentFile?.mkdirs()
                val bytes = if (url.endsWith("a.gguf")) llm else mmproj
                dest.writeBytes(bytes)
                onProgress(bytes.size.toLong(), bytes.size.toLong())
            }
        OnDevicePackInstaller.downloadAndInstall(filesDir, spec)
        assertTrue(OnDevicePackInstaller.isInstalled(filesDir, spec))
        assertEquals(
            "gguf-bytes",
            File(filesDir, "ondevice-models/qwen35-08b/Qwen3.5-0.8B-Q4_K_M.gguf").readText(),
        )
        assertEquals(
            "mmproj-bytes",
            File(filesDir, "ondevice-models/qwen35-08b/mmproj-BF16.gguf").readText(),
        )
    }

    @Test
    fun rejectsShaMismatch() {
        val filesDir = tmp.newFolder("files")
        val spec = oneFileSpec("bad-sha", "hello".toByteArray(), sha256Hex("other".toByteArray()))
        OnDevicePackInstaller.fetcherOverride =
            OnDevicePackFetcher { _, dest, _, _ ->
                dest.parentFile?.mkdirs()
                dest.writeBytes("hello".toByteArray())
            }
        val err =
            assertThrows(OnDevicePackException::class.java) {
                OnDevicePackInstaller.downloadAndInstall(filesDir, spec)
            }
        assertEquals("sha256_mismatch", err.code)
        assertFalse(OnDevicePackInstaller.isInstalled(filesDir, spec))
    }

    @Test
    fun rejectsHostNotAllowed() {
        val filesDir = tmp.newFolder("files")
        val spec =
            OnDevicePackSpec(
                id = "blocked",
                layout = OnDevicePackLayout.FILES,
                installRelDir = "ondevice-models/blocked",
                files =
                    listOf(
                        OnDevicePackFile(
                            path = "model.gguf",
                            urls = listOf("https://huggingface.co/someone/model.gguf"),
                            sha256 = sha256Hex("x".toByteArray()),
                            sizeBytes = 1,
                        ),
                    ),
                bytes = 1,
            )
        OnDevicePackInstaller.fetcherOverride =
            OnDevicePackFetcher { _, _, _, _ -> error("must not fetch") }
        val err =
            assertThrows(OnDevicePackException::class.java) {
                OnDevicePackInstaller.downloadAndInstall(filesDir, spec)
            }
        assertEquals("host_not_allowed", err.code)
    }

    @Test
    fun cancelStopsInFlightFetch() {
        val filesDir = tmp.newFolder("files")
        val payload = "partial".toByteArray()
        val spec = oneFileSpec("cancel-me", payload, sha256Hex(payload))
        val started = CountDownLatch(1)
        val released = CountDownLatch(1)
        OnDevicePackInstaller.fetcherOverride =
            OnDevicePackFetcher { _, dest, isCanceled, _ ->
                dest.parentFile?.mkdirs()
                dest.writeBytes(payload)
                started.countDown()
                assertTrue(released.await(2, TimeUnit.SECONDS))
                if (isCanceled()) throw InterruptedIOException("Canceled")
            }
        val worker =
            Thread {
                val err =
                    assertThrows(InterruptedIOException::class.java) {
                        OnDevicePackInstaller.downloadAndInstall(filesDir, spec)
                    }
                assertEquals("Canceled", err.message)
            }
        worker.start()
        assertTrue(started.await(2, TimeUnit.SECONDS))
        OnDevicePackInstaller.cancel("cancel-me")
        released.countDown()
        worker.join(2_000)
        assertFalse(worker.isAlive)
        assertFalse(OnDevicePackInstaller.isInstalled(filesDir, spec))
    }

    @Test
    fun isInstalledRejectsStaleMarker() {
        val filesDir = tmp.newFolder("files")
        val bytes = "hello".toByteArray()
        val sha = sha256Hex(bytes)
        val spec = oneFileSpec("stale-engine", bytes, sha)
        val root = File(filesDir, spec.installRelDir)
        root.mkdirs()
        File(root, "model.gguf").writeBytes(bytes)
        File(root, ".installed").writeText("old-sha")
        assertFalse(OnDevicePackInstaller.isInstalled(filesDir, spec))
        File(root, ".installed").writeText(sha)
        assertTrue(OnDevicePackInstaller.isInstalled(filesDir, spec))
    }

    private fun oneFileSpec(id: String, bytes: ByteArray, sha: String): OnDevicePackSpec =
        OnDevicePackSpec(
            id = id,
            layout = OnDevicePackLayout.FILES,
            installRelDir = "ondevice-models/$id",
            files =
                listOf(
                    OnDevicePackFile(
                        path = "model.gguf",
                        urls =
                            listOf(
                                "https://www.modelscope.cn/models/unsloth/x/resolve/master/model.gguf",
                            ),
                        sha256 = sha,
                        sizeBytes = bytes.size.toLong(),
                    ),
                ),
            bytes = bytes.size.toLong(),
            shareKind = OnDeviceShareContract.KIND_LLM,
        )

    private fun tarBz2(entries: Map<String, ByteArray>): ByteArray {
        val src = tmp.newFolder("tar-src")
        for ((name, bytes) in entries) {
            val file = File(src, name)
            file.parentFile?.mkdirs()
            file.writeBytes(bytes)
        }
        val archive = File(tmp.root, "pack.tar.bz2")
        val top = entries.keys.map { it.substringBefore('/') }.distinct()
        val proc =
            ProcessBuilder(
                listOf("tar", "-C", src.absolutePath, "-cjf", archive.absolutePath) + top,
            )
                .redirectErrorStream(true)
                .start()
        val log = proc.inputStream.readBytes().toString(Charsets.UTF_8)
        check(proc.waitFor() == 0) { "tar failed: $log" }
        return archive.readBytes()
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256")
        return digest.digest(bytes).joinToString("") { b -> "%02x".format(b) }
    }
}
