package app.sepzok.runtime

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.io.path.createTempDirectory

class EmuDevSessionTest {
    private val jwt = "eyJhbGciOiJub25lIn0.e30.x"
    private val refresh = "R".repeat(EmuDevSession.DURABLE_REFRESH_MIN_LENGTH)
    private val stubRefresh = "x".repeat(20) + "-._"

    @Test
    fun detectsSdkGphoneEmulator() {
        assertTrue(
            EmuDevSession.isEmulator(
                product = "sdk_gphone64_arm64",
                hardware = "ranchu",
                model = "sdk_gphone64_arm64",
                fingerprint = "google/sdk_gphone64_arm64/emu64a:15/test",
            ),
        )
        assertFalse(
            EmuDevSession.isEmulator(
                product = "oriole",
                hardware = "oriole",
                model = "Pixel 6",
                fingerprint = "google/oriole/oriole:15/release",
            ),
        )
    }

    @Test
    fun parseKeepsJwtAndOptionalRefresh() {
        val both = EmuDevSession.parseFile("""{"sessionToken":"$jwt","refreshToken":"$refresh"}""")
        assertEquals(jwt, both?.first)
        assertEquals(refresh, both?.second)
        val jsonNull = EmuDevSession.parseFile("""{"sessionToken":"$jwt","refreshToken":null}""")
        assertEquals(jwt, jsonNull?.first)
        assertNull(jsonNull?.second)
        val stub = EmuDevSession.parseFile("""{"sessionToken":"$jwt","refreshToken":"null"}""")
        assertEquals(jwt, stub?.first)
        assertNull(stub?.second)
        val shortStub = EmuDevSession.parseFile("""{"sessionToken":"$jwt","refreshToken":"$stubRefresh"}""")
        assertEquals(jwt, shortStub?.first)
        assertNull(shortStub?.second)
        assertFalse(EmuDevSession.isDurableRefreshToken(stubRefresh))
        assertTrue(EmuDevSession.isDurableRefreshToken(refresh))
        val accessOnly = EmuDevSession.parseFile("""{"sessionToken":"$jwt"}""")
        assertEquals(jwt, accessOnly?.first)
        assertNull(accessOnly?.second)
    }

    @Test
    fun parseRejectsMockAndShortTokens() {
        assertNull(EmuDevSession.parseFile("""{"sessionToken":"e2e-mock-session"}"""))
        assertNull(EmuDevSession.parseFile("""{"sessionToken":"tok"}"""))
        assertNull(EmuDevSession.parseFile("{"))
        assertNull(EmuDevSession.parseFile("{}"))
    }

    @Test
    fun readDisabledOnReleaseOrPhysicalPhone() {
        val dir = createTempDirectory("emu-sess").toFile()
        val file = File(dir, EmuDevSession.FILE_NAME)
        file.writeText("""{"sessionToken":"$jwt"}""")
        assertEquals(
            "disabled",
            EmuDevSession.readFile(file, debug = false, emulator = true)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertEquals(
            "disabled",
            EmuDevSession.readFile(file, debug = true, emulator = false)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertTrue(EmuDevSession.readFile(file, debug = true, emulator = true).optBoolean("ok"))
    }

    @Test
    fun writeKeepsJwtAndRejectsReleaseOrMock() {
        val dir = createTempDirectory("emu-sess-w").toFile()
        val file = File(dir, EmuDevSession.FILE_NAME)
        assertEquals(
            "disabled",
            EmuDevSession.writeFile(file, false, true, jwt, refresh)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertFalse(file.isFile)
        assertEquals(
            "invalid",
            EmuDevSession.writeFile(file, true, true, "e2e-mock-session", refresh)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertFalse(file.isFile)
        assertTrue(EmuDevSession.writeFile(file, true, true, jwt, refresh).optBoolean("ok"))
        val parsed = EmuDevSession.parseFile(file.readText())
        assertEquals(jwt, parsed?.first)
        assertEquals(refresh, parsed?.second)
        assertTrue(EmuDevSession.writeFile(file, true, true, jwt, "null").optBoolean("ok"))
        val kept = EmuDevSession.parseFile(file.readText())
        assertEquals(refresh, kept?.second)
        val otherJwt = "eyJhbGciOiJub25lIn0.eyJleHAiOjF9.x"
        assertTrue(EmuDevSession.writeFile(file, true, true, otherJwt, "null").optBoolean("ok"))
        val rotated = EmuDevSession.parseFile(file.readText())
        assertEquals(otherJwt, rotated?.first)
        assertEquals(refresh, rotated?.second)
        val tester = jwtWithSub("tester")
        val phone = jwtWithSub("phone")
        assertTrue(EmuDevSession.writeFile(file, true, true, tester, refresh).optBoolean("ok"))
        val skipped = EmuDevSession.writeFile(file, true, true, phone, refresh)
        assertTrue(skipped.optBoolean("ok"))
        assertEquals("different_user", skipped.optJSONObject("body")?.optString("skipped"))
        assertEquals(tester, EmuDevSession.parseFile(file.readText())?.first)
    }

    private fun jwtWithSub(sub: String): String {
        val header = java.util.Base64.getUrlEncoder().withoutPadding()
            .encodeToString("""{"alg":"none"}""".toByteArray())
        val payload = java.util.Base64.getUrlEncoder().withoutPadding()
            .encodeToString("""{"sub":"$sub","exp":2000}""".toByteArray())
        return "$header.$payload.sig"
    }

    @Test
    fun readLlmDisabledOnReleaseOrPhysicalPhone() {
        val dir = createTempDirectory("emu-llm").toFile()
        val file = File(dir, EmuDevSession.LLM_FILE_NAME)
        file.writeText(
            """{"apiKey":"sk-test-key-not-real-000000","baseUrl":"https://api.deepseek.com/v1","model":"deepseek-v4-flash"}""",
        )
        assertEquals(
            "disabled",
            EmuDevSession.readLlmFile(file, debug = false, emulator = true)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertEquals(
            "disabled",
            EmuDevSession.readLlmFile(file, debug = true, emulator = false)
                .optJSONObject("body")
                ?.optString("error"),
        )
        val ok = EmuDevSession.readLlmFile(file, debug = true, emulator = true)
        assertTrue(ok.optBoolean("ok"))
        assertEquals(
            "sk-test-key-not-real-000000",
            ok.optJSONObject("body")?.optString("apiKey"),
        )
        assertEquals(
            "https://api.deepseek.com/v1",
            ok.optJSONObject("body")?.optString("baseUrl"),
        )
    }

    @Test
    fun parseLlmRejectsPlaceholderAndMissingBase() {
        assertNull(EmuDevSession.parseLlmFile("""{"apiKey":"your-key-here","baseUrl":"https://x"}"""))
        assertNull(EmuDevSession.parseLlmFile("""{"apiKey":"sk-short","baseUrl":"https://x"}"""))
        assertNull(EmuDevSession.parseLlmFile("""{"apiKey":"sk-test-key-not-real-000000","baseUrl":""}"""))
        assertNull(EmuDevSession.parseLlmFile("{"))
    }

    @Test
    fun clearRemovesFileOnDebugEmulatorOnly() {
        val dir = createTempDirectory("emu-sess-c").toFile()
        val file = File(dir, EmuDevSession.FILE_NAME)
        assertTrue(EmuDevSession.writeFile(file, true, true, jwt, refresh).optBoolean("ok"))
        assertTrue(file.isFile)
        assertEquals(
            "disabled",
            EmuDevSession.clearFile(file, false, true)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertTrue(file.isFile)
        assertEquals(
            "disabled",
            EmuDevSession.clearFile(file, true, false)
                .optJSONObject("body")
                ?.optString("error"),
        )
        assertTrue(file.isFile)
        assertTrue(EmuDevSession.clearFile(file, true, true).optBoolean("ok"))
        assertFalse(file.isFile)
        assertTrue(EmuDevSession.clearFile(file, true, true).optBoolean("ok"))
    }
}
