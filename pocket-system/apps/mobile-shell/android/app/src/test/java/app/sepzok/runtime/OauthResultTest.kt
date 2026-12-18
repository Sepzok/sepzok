package app.sepzok.runtime

import app.sepzok.plugin.OauthResult

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OauthResultTest {
    @Test
    fun idTokenPayloadAndFailureCode() {
        val ok = JSONObject(OauthResult.ok("id-token"))
        assertTrue(ok.getBoolean("ok"))
        assertEquals("google", ok.getString("provider"))
        assertEquals("id-token", ok.getString("idToken"))
        val fail = JSONObject(OauthResult.fail("cancelled"))
        assertFalse(fail.getBoolean("ok"))
        assertEquals("cancelled", fail.getString("code"))
    }
}
