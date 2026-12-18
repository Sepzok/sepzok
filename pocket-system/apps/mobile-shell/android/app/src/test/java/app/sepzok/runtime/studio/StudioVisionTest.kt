package app.sepzok.runtime.studio

import app.sepzok.plugin.OnDeviceVision
import app.sepzok.plugin.VisionPreset
import app.sepzok.plugin.deepseek.DeepSeekPresetPlugin
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class StudioVisionTest {
    @Before
    fun installPreset() {
        DeepSeekPresetPlugin.install()
    }

    @After
    fun resetPreset() {
        VisionPreset.resetForTests()
        OnDeviceVision.resetForTests()
    }

    @Test
    fun omitToolImagesDropsPayloadWhenModelCannotSee() {
        val (content, images) =
            StudioVision.omitToolImages(
                "run_tests ok",
                listOf("data:image/png;base64,xx"),
                false,
                "zh-CN",
            )
        assertTrue(images.isEmpty())
        assertTrue(content.contains(StudioVision.OMITTED_NOTE_ZH))
        assertTrue(content.contains("run_tests ok"))
    }

    @Test
    fun omitToolImagesKeepsPayloadWhenModelCanSee() {
        val shots = listOf("data:image/png;base64,xx")
        val (content, images) =
            StudioVision.omitToolImages("ok", shots, true, "zh-CN")
        assertEquals(shots, images)
        assertEquals("ok", content)
    }

    @Test
    fun canReadImagesTreatsDeepSeekFlashAsVision() {
        val off = JSONObject().put("canReadImages", false)
        assertFalse(StudioVision.canReadImages(off))
        val on = JSONObject().put("canReadImages", true)
        assertTrue(StudioVision.canReadImages(on))
        val flash = JSONObject().put("model", "deepseek-flash").put("aiTransport", "byok")
        assertTrue(StudioVision.canReadImages(flash))
        val legacyVision =
            JSONObject()
                .put("model", "deepseek-v4-flash-vision-exp")
                .put("aiTransport", "byok")
        assertTrue(StudioVision.canReadImages(legacyVision))
        val pro = JSONObject().put("model", "deepseek-v4-pro").put("aiTransport", "byok")
        assertFalse(StudioVision.canReadImages(pro))
    }

    @Test
    fun onDeviceImagesStayOffUntilTheEnginePluginInstalls() {
        OnDeviceVision.resetForTests()
        val settings = JSONObject().put("aiTransport", "ondevice").put("model", "qwen35-08b")
        assertFalse(StudioVision.canReadImages(settings))
        OnDeviceVision.decide = { model -> model.startsWith("qwen") }
        assertTrue(StudioVision.canReadImages(settings))
        OnDeviceVision.decide = { model -> model.contains("minicpm", ignoreCase = true) }
        assertFalse(StudioVision.canReadImages(settings))
        val mini = JSONObject().put("aiTransport", "ondevice").put("model", "MiniCPM")
        assertTrue(StudioVision.canReadImages(mini))
    }

    @Test
    fun parseUserAttachmentUrlsKeepsAnnotatedDataUrl() {
        val shot = "data:image/jpeg;base64,ANNOTATED_MARKS"
        val body =
            JSONObject()
                .put(
                    "attachments",
                    org.json.JSONArray()
                        .put(
                            JSONObject()
                                .put("id", "a")
                                .put("mime", "image/jpeg")
                                .put("dataUrl", shot),
                        )
                        .put(JSONObject().put("id", "b").put("dataUrl", "not-an-image"))
                        .put("skip-me"),
                )
        assertEquals(listOf(shot), StudioVision.parseUserAttachmentUrls(body))
        assertTrue(StudioVision.parseUserAttachmentUrls(JSONObject()).isEmpty())
    }

    @Test
    fun applyHintInsertsBeforeLastUser() {
        val messages =
            mutableListOf(
                StudioLlmMessage("system", "fixed prefix"),
                StudioLlmMessage("user", "hello"),
            )
        StudioVision.applyHint(messages, false, "zh-CN")
        assertEquals("fixed prefix", messages[0].content)
        assertEquals("system", messages[1].role)
        assertTrue(messages[1].content!!.contains(StudioVision.HINT_MARKER))
        assertEquals("user", messages[2].role)
        StudioVision.applyHint(messages, true, "zh-CN")
        assertEquals(2, messages.size)
        assertEquals("fixed prefix", messages[0].content)
        assertEquals("user", messages[1].role)
    }
}
