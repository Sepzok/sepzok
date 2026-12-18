package app.sepzok.runtime.video

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VideoEditArgsTest {
    @Test
    fun parsesSideBySide() {
        val req = VideoEditRequest.parse(JSONObject().put("op", "sideBySide"))
        assertEquals("sideBySide", req.op)
        assertNull(req.startMs)
    }

    @Test
    fun parsesTrimRange() {
        val req = VideoEditRequest.parse(
            JSONObject().put("op", "trim").put("startMs", 1000).put("endMs", 4000),
        )
        assertEquals(1000L, req.startMs)
        assertEquals(4000L, req.endMs)
    }

    @Test(expected = VideoEditException::class)
    fun rejectsUnknownOp() {
        VideoEditRequest.parse(JSONObject().put("op", "ffmpeg"))
    }

    @Test(expected = VideoEditException::class)
    fun rejectsTrimWithoutRange() {
        VideoEditRequest.parse(JSONObject().put("op", "trim"))
    }
}
