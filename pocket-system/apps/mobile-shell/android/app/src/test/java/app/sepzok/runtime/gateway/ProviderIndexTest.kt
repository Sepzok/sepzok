package app.sepzok.runtime.gateway

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ProviderIndexTest {
    private val calendarJson =
        """
        {
          "routes": [
            {
              "name": "list_events",
              "method": "GET",
              "path": "/calendar/v3/calendars/primary/events",
              "readOnly": true,
              "invokeStyle": "json_body"
            },
            {
              "name": "create_event",
              "method": "POST",
              "path": "/calendar/v3/calendars/primary/events",
              "invokeStyle": "json_body"
            }
          ]
        }
        """.trimIndent()

    @Test
    fun parsesCalendarRoutesNotJsonrpc() {
        val table = ProviderIndex.parseTable(calendarJson)
        val list = table.routes.first { it.name == "list_events" }
        val create = table.routes.first { it.name == "create_event" }
        assertEquals("GET", list.method)
        assertTrue(list.readOnly)
        assertEquals("json_body", list.invokeStyle)
        assertTrue(list.path.contains("/calendar/v3/"))
        assertTrue(!list.path.contains("jsonrpc"))
        assertEquals("POST", create.method)
        assertTrue(create.confirmRequired)
    }

    @Test
    fun unpinnedCrossOriginThrows() {
        try {
            ProviderIndex.resolveIndexUrl(
                "https://www.googleapis.com",
                "https://developers.google.com/.well-known/agent-capabilities.json",
                false,
            )
            throw AssertionError("expected cross-origin")
        } catch (e: ProviderIndexError) {
            assertEquals(ProviderIndex.CROSS_ORIGIN, e.code)
        }
    }

    @Test
    fun refresh404RestoresTemplateAndStaysHttp() {
        val template =
            listOf(
                GatewayRoute(
                    name = "placeholder_get",
                    method = "GET",
                    path = "/health",
                    readOnly = true,
                    invokeStyle = "json_body",
                ),
            )
        val conn =
            GatewayConnection(
                id = "cal",
                type = "http",
                enabled = true,
                label = "cal",
                baseUrl = "https://www.googleapis.com",
                credentialRef = "",
                routes = listOf(GatewayRoute(name = "stale", path = "/old", invokeStyle = "json_body")),
                templateRoutes = template,
            )
        val result = ProviderIndex.refresh(conn) { _ -> 404 to "" }
        assertEquals(false, result.ok)
        assertEquals(ProviderIndex.ABSENT, result.code)
        assertEquals("http", result.connection.type)
        assertEquals("placeholder_get", result.connection.routes[0].name)
    }

    @Test
    fun rejectsMcpEnvelope() {
        try {
            ProviderIndex.parseTable("""{"jsonrpc":"2.0","method":"tools/call","params":{"name":"x"}}""")
            throw AssertionError("expected invalid")
        } catch (e: ProviderIndexError) {
            assertEquals(ProviderIndex.INVALID, e.code)
        }
    }

    @Test
    fun registerSameOriginAndRejectsUrlParam() {
        val conn =
            GatewayConnection(
                id = "notes",
                type = "http",
                enabled = true,
                label = "notes",
                baseUrl = "https://notes.example",
                credentialRef = "",
                routes = emptyList(),
            )
        val routes = JSONArray().put(
            JSONObject()
                .put("name", "list_notes")
                .put("method", "GET")
                .put("path", "/index.php/apps/notes/api/v1/notes")
                .put("readOnly", true)
                .put("invokeStyle", "json_body"),
        )
        val ok = ProviderIndex.registerRoutes(conn, routes)
        assertEquals(true, ok.ok)
        assertEquals("list_notes", ok.names[0])
        try {
            ProviderIndex.parseRegisterRoute(
                JSONObject()
                    .put("name", "x")
                    .put("method", "GET")
                    .put("path", "https://evil.example/x")
                    .put("invokeStyle", "json_body"),
                "https://notes.example",
            )
            throw AssertionError("expected cross-origin")
        } catch (e: ProviderIndexError) {
            assertEquals(ProviderIndex.CROSS_ORIGIN, e.code)
        }
        val urlParam =
            ProviderIndex.registerRoutes(
                conn,
                JSONArray().put(
                    JSONObject()
                        .put("name", "proxy")
                        .put("method", "GET")
                        .put("path", "/v1/x")
                        .put("invokeStyle", "json_body")
                        .put(
                            "inputSchema",
                            JSONObject().put(
                                "properties",
                                JSONObject().put("url", JSONObject().put("type", "string")),
                            ),
                        ),
                ),
            )
        assertEquals(false, urlParam.ok)
        assertEquals(ProviderIndex.INVALID, urlParam.code)
    }

    @Test
    fun readDocsNoneWithoutFetch() {
        val conn =
            GatewayConnection(
                id = "cal",
                type = "http",
                enabled = true,
                label = "cal",
                baseUrl = "https://www.googleapis.com",
                credentialRef = "",
                routes = emptyList(),
            )
        var hits = 0
        val result = ProviderIndex.readDocs(conn) { _ ->
            hits += 1
            200 to "secret"
        }
        assertEquals(true, result.ok)
        assertEquals(true, result.empty)
        assertEquals("docs_none", result.code)
        assertEquals(0, hits)
    }
}
