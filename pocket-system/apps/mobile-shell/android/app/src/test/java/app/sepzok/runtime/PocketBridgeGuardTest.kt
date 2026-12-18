package app.sepzok.runtime

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class PocketBridgeGuardTest {
    @get:Rule
    val tmp = TemporaryFolder()

    @Test
    fun rpcEnvelopePersistsBridgeRowWithoutPrompt() {
        val files = tmp.newFolder("files")
        PocketBridgeGuard.attachFilesDir(files)
        val json =
            PocketBridgeGuard.rpcEnvelope(
                "llmRpc",
                "chat",
                RuntimeException("native boom"),
                "设备内模型异常，请稍后再试",
                "llm_bridge_error",
            )
        val env = JSONObject(json)
        assertEquals(false, env.getBoolean("ok"))
        assertEquals(500, env.getInt("status"))
        assertEquals("llm_bridge_error", env.getJSONObject("body").getString("code"))
        val raw = NativeCrashLog.peek(files)
        assertTrue(raw.startsWith("{"))
        val doc = JSONObject(raw)
        assertEquals("bridge", doc.getString("kind"))
        assertEquals("llmRpc", doc.getString("bridge"))
        assertEquals("chat", doc.getString("method"))
        assertEquals("设备内模型异常，请稍后再试", doc.getString("message"))
        assertFalse(raw.contains("sk-"))
        assertFalse(raw.contains("Bearer"))
    }
}
