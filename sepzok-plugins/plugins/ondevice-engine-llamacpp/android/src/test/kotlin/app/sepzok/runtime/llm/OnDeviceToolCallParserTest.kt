package app.sepzok.runtime.llm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.json.JSONObject
import org.junit.Test

class OnDeviceToolCallParserTest {
    @Test
    fun parsesMinicpmXmlWriteFileWithCdata() {
        val html = "<!doctype html><html><body>Hi</body></html>"
        val src =
            """<function name="write_file"><param name="path">index.html</param><param name="content"><![CDATA[$html]]></param></function>"""
        val calls = OnDeviceToolCallParser.parse(src)
        assertEquals(1, calls.length())
        val fn = calls.getJSONObject(0).getJSONObject("function")
        assertEquals("write_file", fn.getString("name"))
        val args = JSONObject(fn.getString("arguments"))
        assertEquals("index.html", args.getString("path"))
        assertEquals(html, args.getString("content"))
    }

    @Test
    fun prefersXmlOverQwenBlocksWhenBothPresent() {
        val src =
            """<function name="finish"><param name="summary">好了</param></function>
<tool_call>{"name":"write_file","arguments":{"path":"page.data.json"}}</tool_call>"""
        val calls = OnDeviceToolCallParser.parse(src)
        assertEquals(1, calls.length())
        assertEquals(
            "finish",
            calls.getJSONObject(0).getJSONObject("function").getString("name"),
        )
    }

    @Test
    fun parsesQwenToolCallWhenNoXml() {
        val calls =
            OnDeviceToolCallParser.parse(
                """<tool_call>{"name":"finish","arguments":{"summary":"ok"}}</tool_call>""",
            )
        assertEquals(1, calls.length())
        assertEquals(
            "finish",
            calls.getJSONObject(0).getJSONObject("function").getString("name"),
        )
        assertTrue(OnDeviceToolCallParser.parse("just text").length() == 0)
    }
}
