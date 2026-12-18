package app.sepzok.runtime.ondevice

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.json.JSONObject

class OnDeviceLoadFailTest {
    @Test
    fun formatIncludesStageIdBytesRam() {
        val detail =
            OnDeviceLoadFail.format(
                stage = "context",
                id = "minicpm5-2b",
                fileName = "MiniCPM5-2B-Q4_K_M.gguf",
                fileBytes = 12L,
                expectedBytes = 1_561_318_368L,
                nCtx = 512,
                threads = 4,
                availRamMb = 400,
                totalRamMb = 1536,
                native = "failed to allocate context",
            )
        assertTrue(detail.contains("stage=context"))
        assertTrue(detail.contains("id=minicpm5-2b"))
        assertTrue(detail.contains("bytes=12/1561318368"))
        assertTrue(detail.contains("nCtx=512"))
        assertTrue(detail.contains("threads=4"))
        assertTrue(detail.contains("ram=400/1536MB"))
        assertTrue(detail.contains("native=failed to allocate context"))
        assertFalse(detail == "模型没加载成功，请再试。")
    }

    @Test
    fun fileSizeStageWhenTruncated() {
        assertEquals("file_size", OnDeviceLoadFail.fileSizeStage(12, 1_561_318_368L))
        assertEquals(null, OnDeviceLoadFail.fileSizeStage(1_561_318_368L, 1_561_318_368L))
        assertEquals(null, OnDeviceLoadFail.fileSizeStage(12, 0))
    }

    @Test
    fun putFieldsKeepsHeadlineAndDetailSeparate() {
        val obj =
            OnDeviceLoadFail.putFields(
                JSONObject(),
                OnDeviceLoadFail.HEADLINE_IMAGE,
                "load_failed",
                "stage=new_sd_ctx id=sd15",
            )
        assertEquals(OnDeviceLoadFail.HEADLINE_IMAGE, obj.getString("error"))
        assertEquals("load_failed", obj.getString("code"))
        assertEquals("stage=new_sd_ctx id=sd15", obj.getString("detail"))
        assertFalse(obj.getString("error") == "出图模型加载失败，请再试一次。")
    }

    @Test
    fun causeDetailPrefersCauseMessage() {
        val wrapped = IllegalStateException("语音识别失败，请再试", RuntimeException("llmCode=-3"))
        assertEquals("llmCode=-3", OnDeviceLoadFail.causeDetail(wrapped))
    }
}
