package app.sepzok.runtime.ondevice

import java.io.File
import kotlin.io.path.createTempDirectory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UserModelSlotFilesTest {
    @Test
    fun renamedFilesAreNotTheInstalledWeights() {
        val dir = createTempDirectory("slot-weights").toFile()
        try {
            File(dir, "other.gguf").writeText("x")
            File(dir, "other.safetensors").writeText("x")
            File(dir, "projection.gguf").writeText("x")
            assertFalse(UserModelSlots.chatWeight(dir).isFile)
            assertFalse(UserModelSlots.imageWeight(dir).isFile)
            assertFalse(UserModelSlots.visionProjection(dir).isFile)
            assertEquals("weight.gguf", UserModelSlots.chatWeight(dir).name)
            assertEquals("weight.safetensors", UserModelSlots.imageWeight(dir).name)
            assertEquals("mmproj.gguf", UserModelSlots.visionProjection(dir).name)
            UserModelSlots.chatWeight(dir).writeText("chat")
            UserModelSlots.imageWeight(dir).writeText("image")
            UserModelSlots.visionProjection(dir).writeText("vision")
            assertTrue(UserModelSlots.chatWeight(dir).isFile)
            assertTrue(UserModelSlots.imageWeight(dir).isFile)
            assertTrue(UserModelSlots.visionProjection(dir).isFile)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun enginesDoNotSpellSlotFileNames() {
        val root = repoRoot()
        val slots =
            File(
                    root,
                    "apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt",
                )
                .readText()
        val names = listOf("weight.gguf", "weight.safetensors", "mmproj.gguf")
        for (name in names) {
            assertTrue("$name slot source", count(slots, name) == 1)
        }
        val offenders = ArrayList<String>()
        root.walkTopDown()
            .onEnter { dir ->
                dir.name != "build" && dir.name != "node_modules" && dir.name != ".git"
            }
            .filter { file ->
                file.isFile &&
                    file.extension == "kt" &&
                    file.name != "UserModelSlots.kt" &&
                    file.name != "UserModelSlotFilesTest.kt"
            }
            .forEach { file ->
                val text = file.readText()
                for (name in names) {
                    if (text.contains(name)) {
                        offenders.add("${file.relativeTo(root).path} $name")
                    }
                }
            }
        assertTrue(offenders.joinToString("\n"), offenders.isEmpty())
    }

    private fun repoRoot(): File {
        val cwd = System.getProperty("user.dir") ?: throw AssertionError("没有工作目录")
        val dir = File(cwd)
        val marker = File(dir, "src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt")
        if (!marker.isFile) {
            throw AssertionError("工作目录不是 plugin-api：${dir.absolutePath}")
        }
        val root = dir.resolve("../../../../").canonicalFile
        val slots =
            File(
                root,
                "apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/ondevice/UserModelSlots.kt",
            )
        if (!slots.isFile) throw AssertionError("找不到槽位源码：${slots.absolutePath}")
        return root
    }

    private fun count(text: String, needle: String): Int {
        var n = 0
        var from = 0
        while (true) {
            val at = text.indexOf(needle, from)
            if (at < 0) return n
            n += 1
            from = at + needle.length
        }
    }
}
