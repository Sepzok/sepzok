package app.sepzok.runtime.studio

import org.junit.Assert.assertTrue
import org.junit.Test

class StudioProjectCommandTest {
    @Test
    fun echoFinishes() {
        val root = System.getProperty("user.dir") ?: "."
        val result = StudioProjectCommand.run(root, "echo hello-cmd", 5_000)
        assertTrue(result.content.contains("exit 0"))
        assertTrue(result.content.contains("hello-cmd"))
        assertTrue(!result.isError)
    }

    @Test
    fun hungCommandStops() {
        val root = System.getProperty("user.dir") ?: "."
        var threw = false
        try {
            StudioProjectCommand.run(root, "sleep 30", 300)
        } catch (err: IllegalStateException) {
            threw = err.message?.contains("已停止") == true
        }
        assertTrue(threw)
    }
}
