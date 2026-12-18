package app.sepzok.runtime.store

import java.io.File
import kotlin.io.path.createTempDirectory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DurableDataRootTest {
    private fun filesDir(): File = createTempDirectory("durable-root").toFile()

    @Test
    fun nextDirIsSepzokData() {
        val root = filesDir()
        assertEquals(File(root, DurableDataRoot.NEXT), DurableDataRoot.nextDir(root))
    }

    @Test
    fun leftoversListPriorDataLeaves() {
        assertEquals(emptyList<String>(), DurableDataRoot.LEFTOVERS)
    }

    @Test
    fun emptySepzokAppsIsNotARealTree() {
        val root = filesDir()
        File(root, "sepzok-data/apps").mkdirs()
        assertFalse(DurableDataRoot.isRealTree(File(root, "sepzok-data")))
        val old = File(root, "pocket-data")
        old.mkdirs()
        File(old, "workspace.json").writeText("""{"applied":"anonymous"}""")
        File(old, "workspaces/anonymous").mkdirs()
        assertTrue(DurableDataRoot.isRealTree(old))
        assertFalse(DurableDataRoot.hasAppPayload(old))
    }

    @Test
    fun resolveDoesNotCopyPriorLeaves() {
        val root = filesDir()
        val oldWs = File(root, "pocket-data/workspaces/cloud_user/apps/app-1/files")
        oldWs.mkdirs()
        File(root, "pocket-data/workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(oldWs, "index.html").writeText("<header>Ledger</header>")
        File(root, "zaoget-data/apps").mkdirs()
        val resolved = DurableDataRoot.resolveAndMigrate(root)
        assertEquals(File(root, "sepzok-data").canonicalFile, resolved.canonicalFile)
        assertFalse(File(root, "sepzok-data/workspace.json").exists())
        assertTrue(File(root, "pocket-data").exists())
        assertTrue(File(root, "zaoget-data").exists())
        assertEquals(
            "<header>Ledger</header>",
            File(oldWs, "index.html").readText(),
        )
    }

    @Test
    fun resolveDoesNotReadSepzapLeaf() {
        val root = filesDir()
        val oldWs = File(root, "sepzap-data/workspaces/cloud_user/apps/app-1/files")
        oldWs.mkdirs()
        File(root, "sepzap-data/workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(oldWs, "index.html").writeText("<header>legacy-header</header>")
        val resolved = DurableDataRoot.resolveAndMigrate(root)
        assertEquals(File(root, "sepzok-data").canonicalFile, resolved.canonicalFile)
        assertFalse(resolved.exists())
        assertTrue(File(root, "sepzap-data").exists())
        assertEquals("<header>legacy-header</header>", File(oldWs, "index.html").readText())
    }

    @Test
    fun emptyNextDoesNotReadPriorLeaf() {
        val root = filesDir()
        val next = File(root, "sepzok-data")
        next.mkdirs()
        File(next, "workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(next, "index.json").writeText("""{"apps":[]}""")
        assertTrue(DurableDataRoot.isRealTree(next))
        assertFalse(DurableDataRoot.hasAppPayload(next))

        val oldWs = File(root, "sepzap-data/workspaces/cloud_user/apps/kept/files")
        oldWs.mkdirs()
        File(root, "sepzap-data/workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(oldWs, "index.html").writeText("<header>Kept</header>")

        val resolved = DurableDataRoot.resolveAndMigrate(root)
        assertEquals(next.canonicalFile, resolved.canonicalFile)
        assertFalse(File(root, "sepzok-data/workspaces/cloud_user/apps/kept/files/index.html").exists())
        assertTrue(File(root, "sepzap-data").exists())
        assertEquals("<header>Kept</header>", File(oldWs, "index.html").readText())
    }

    @Test
    fun neitherTreeReturnsSepzokPathWithoutMkdir() {
        val root = filesDir()
        val resolved = DurableDataRoot.resolveAndMigrate(root)
        assertEquals(File(root, "sepzok-data").canonicalFile, resolved.canonicalFile)
        assertFalse(resolved.exists())
        assertFalse(File(root, "pocket-data").exists())
    }

    @Test
    fun populatedNextIsPreferredOverLeftover() {
        val root = filesDir()
        val nextApp = File(root, "sepzok-data/workspaces/cloud_user/apps/current/files")
        nextApp.mkdirs()
        File(root, "sepzok-data/workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(nextApp, "index.html").writeText("<header>Current</header>")
        val oldWs = File(root, "sepzap-data/workspaces/cloud_user/apps/old/files")
        oldWs.mkdirs()
        File(root, "sepzap-data/workspace.json").writeText("""{"applied":"cloud_user"}""")
        File(oldWs, "index.html").writeText("<header>Old</header>")

        val resolved = DurableDataRoot.resolveAndMigrate(root)
        assertEquals(File(root, "sepzok-data").canonicalFile, resolved.canonicalFile)
        assertEquals(
            "<header>Current</header>",
            File(root, "sepzok-data/workspaces/cloud_user/apps/current/files/index.html").readText(),
        )
        assertTrue(File(root, "sepzap-data").exists())
    }
}
