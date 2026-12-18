package app.sepzok.runtime.studio

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StudioOfficialCloudTest {
    @Before
    fun reset() {
        StudioOfficialCloud.resetHotCacheForTests()
    }

    @Test
    fun unauthorizedBodyMatchesJsSessionCopy() {
        assertTrue(StudioOfficialCloud.isUnauthorizedBody("会话无效或已过期"))
        assertTrue(StudioOfficialCloud.isUnauthorizedBody("需要登录"))
        assertTrue(StudioOfficialCloud.isUnauthorizedBody("Sign-in expired"))
        assertFalse(StudioOfficialCloud.isUnauthorizedBody(""))
        assertFalse(StudioOfficialCloud.isUnauthorizedBody("rate limited"))
    }

    @Test
    fun coldStatusAndNginxHtmlAreNotHot() {
        assertTrue(StudioOfficialCloud.isCloudRunColdStatus(502))
        assertTrue(StudioOfficialCloud.isCloudRunColdStatus(503))
        assertTrue(StudioOfficialCloud.isCloudRunColdStatus(504))
        assertFalse(StudioOfficialCloud.isCloudRunColdStatus(200))
        assertFalse(
            StudioOfficialCloud.isCloudRunHotResponse(
                200,
                "<html>503 Service Temporarily Unavailable</html>",
            ),
        )
        assertTrue(StudioOfficialCloud.isCloudRunHotResponse(200, """{"ok":true}"""))
    }

    @Test
    fun holdColdSkipsLiveJsonErrors() {
        assertTrue(
            StudioOfficialCloud.isOfficialLlmHoldCold(
                503,
                "<html><title>503 Service Temporarily Unavailable</title></html>",
            ),
        )
        assertTrue(StudioOfficialCloud.isOfficialLlmHoldCold(502, ""))
        assertFalse(
            StudioOfficialCloud.isOfficialLlmHoldCold(
                503,
                """{"error":"official_ai_upstream_quota"}""",
            ),
        )
        assertFalse(
            StudioOfficialCloud.isOfficialLlmHoldCold(
                502,
                """{"error":"upstream_unreachable"}""",
            ),
        )
        assertFalse(StudioOfficialCloud.isOfficialLlmHoldCold(401, """{"error":"unauthorized"}"""))
    }

    @Test
    fun holdReadyRetriesThenCaches() {
        var gets = 0
        val http =
            StudioOfficialCloud.OfficialHttp { method, url, _, _ ->
                assertEquals("GET", method)
                assertTrue(url.endsWith("/v1/llm/ready"))
                gets += 1
                if (gets == 1) {
                    StudioOfficialCloud.OfficialHttpResponse(503, "cold")
                } else {
                    StudioOfficialCloud.OfficialHttpResponse(200, """{"ok":true}""")
                }
            }
        var now = 1_000L
        StudioOfficialCloud.ensureHoldReady(
            http,
            "https://example.invalid",
            aborted = { false },
            nowMs = { now },
        )
        assertEquals(2, gets)
        StudioOfficialCloud.ensureHoldReady(
            http,
            "https://example.invalid",
            aborted = { false },
            nowMs = { now + 1_000L },
        )
        assertEquals(2, gets)
        now += StudioOfficialCloud.HOLD_READY_CACHE_MS + 1
        StudioOfficialCloud.ensureHoldReady(
            http,
            "https://example.invalid",
            aborted = { false },
            nowMs = { now },
        )
        assertEquals(3, gets)
    }

    @Test
    fun holdReadyNetworkErrorsUseTheSameCopy() {
        val http =
            StudioOfficialCloud.OfficialHttp { _, _, _, _ ->
                throw java.io.IOException("connection reset")
            }
        try {
            StudioOfficialCloud.ensureHoldReady(
                http,
                "https://example.invalid",
                aborted = { false },
                maxAttempts = 2,
            )
            throw AssertionError("expected hold-ready to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("无法连接线上服务"))
        }
    }

    @Test
    fun holdReadyAllColdThrows() {
        val http =
            StudioOfficialCloud.OfficialHttp { _, _, _, _ ->
                StudioOfficialCloud.OfficialHttpResponse(503, "cold")
            }
        try {
            StudioOfficialCloud.ensureHoldReady(
                http,
                "https://example.invalid",
                aborted = { false },
                maxAttempts = 2,
            )
            throw AssertionError("expected hold-ready to throw")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("无法连接线上服务"))
        }
    }

    @Test
    fun refreshRetriesWithDurableToken() {
        val refresh = "R".repeat(64)
        val next = "N".repeat(64)
        val http =
            StudioOfficialCloud.OfficialHttp { method, url, headers, body ->
                assertEquals("POST", method)
                assertTrue(url.endsWith("/v1/auth/refresh"))
                assertEquals("application/json", headers["Content-Type"])
                val payload = JSONObject(String(body!!, Charsets.UTF_8))
                assertEquals(refresh, payload.getString("refreshToken"))
                StudioOfficialCloud.OfficialHttpResponse(
                    200,
                    """{"token":"access-2","refreshToken":"$next"}""",
                )
            }
        val recovered = StudioOfficialCloud.refreshAccess(http, "https://example.invalid", refresh)
        assertEquals("retry", recovered.action)
        assertEquals("access-2", recovered.token)
        assertEquals(next, recovered.refreshToken)
    }

    @Test
    fun refreshIgnoresShortReturnedRefresh() {
        val http =
            StudioOfficialCloud.OfficialHttp { _, _, _, _ ->
                StudioOfficialCloud.OfficialHttpResponse(
                    200,
                    """{"token":"access-2","refreshToken":"short"}""",
                )
            }
        val recovered =
            StudioOfficialCloud.refreshAccess(http, "https://example.invalid", "R".repeat(64))
        assertEquals("retry", recovered.action)
        assertEquals("access-2", recovered.token)
        assertNull(recovered.refreshToken)
    }

    @Test
    fun refresh401IsLogin() {
        val http =
            StudioOfficialCloud.OfficialHttp { _, _, _, _ ->
                StudioOfficialCloud.OfficialHttpResponse(401, "会话无效或已过期")
            }
        assertEquals(
            "login",
            StudioOfficialCloud.refreshAccess(http, "https://example.invalid", "R".repeat(64)).action,
        )
    }

    @Test
    fun missingRefreshIsLogin() {
        assertEquals(
            "login",
            StudioOfficialCloud.refreshAccess(
                { _, _, _, _ -> StudioOfficialCloud.OfficialHttpResponse(500, "") },
                "https://example.invalid",
                "",
            ).action,
        )
    }
}
