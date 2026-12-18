package app.sepzok.runtime.lan

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReplicaRpcCallbackTest {
    @Test
    fun dispatchScriptQuotesCallIdAndPayload() {
        val raw = """{"ok":true,"body":{"t":"a\"b\nc"}}"""
        val script = ReplicaRpcCallback.dispatchScript("c-1", raw)
        assertTrue(script.contains("window.__sepzokReplicaRpcDone"))
        assertTrue(script.contains("\"c-1\""))
        // Payload must be a single JS string literal (no raw newline breaks the script).
        assertFalse(script.contains("\n"))
        assertTrue(script.contains(JSONObject.quote(raw)))
    }

    @Test
    fun errorEnvelopeHasStatusAndMessage() {
        val o = JSONObject(ReplicaRpcCallback.errorEnvelope(400, "缺少 callId"))
        assertFalse(o.getBoolean("ok"))
        assertEquals(400, o.getInt("status"))
        assertEquals("缺少 callId", o.getJSONObject("body").getString("error"))
    }
}
