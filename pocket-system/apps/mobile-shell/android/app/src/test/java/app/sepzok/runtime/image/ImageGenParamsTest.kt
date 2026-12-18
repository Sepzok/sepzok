package app.sepzok.runtime.image

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ImageGenParamsTest {
    @Test
    fun parseUsesTurboSafeDefaults() {
        val req =
            ImageGenParams.parse(
                JSONObject().put("prompt", "a red apple"),
            )
        assertEquals("a red apple", req.prompt)
        assertEquals("", req.negativePrompt)
        assertEquals(512, req.size)
        assertEquals(ImageGenParams.DEFAULT_STEPS, req.steps)
        assertEquals(ImageGenParams.DEFAULT_CFG, req.cfg, 0.001f)
        assertEquals(-1L, req.seed)
        assertEquals(ImageGenParams.DEFAULT_PACK_ID, req.packId)
    }

    @Test
    fun parseAcceptsExplicitParams() {
        val req =
            ImageGenParams.parse(
                JSONObject()
                    .put("prompt", "a cat")
                    .put("negativePrompt", "blur")
                    .put("size", 768)
                    .put("steps", 3)
                    .put("cfg", 1.5)
                    .put("seed", 42)
                    .put("packId", "image-ondevice-fast"),
            )
        assertEquals(768, req.size)
        assertEquals(3, req.steps)
        assertEquals(1.5f, req.cfg, 0.001f)
        assertEquals(42L, req.seed)
        assertEquals("blur", req.negativePrompt)
    }

    @Test
    fun parseRejectsEmptyPromptAndBadRanges() {
        assertThrows(ImageOnDeviceException::class.java) {
            ImageGenParams.parse(JSONObject().put("prompt", "  "))
        }
        assertEquals(
            20,
            ImageGenParams.parse(JSONObject().put("prompt", "cat").put("steps", 20)).steps,
        )
        assertThrows(ImageOnDeviceException::class.java) {
            ImageGenParams.parse(JSONObject().put("prompt", "cat").put("steps", 0))
        }
        assertThrows(ImageOnDeviceException::class.java) {
            ImageGenParams.parse(JSONObject().put("prompt", "cat").put("steps", 21))
        }
        assertThrows(ImageOnDeviceException::class.java) {
            ImageGenParams.parse(JSONObject().put("prompt", "cat").put("cfg", 9))
        }
        assertThrows(ImageOnDeviceException::class.java) {
            ImageGenParams.parse(JSONObject().put("prompt", "cat").put("size", 256))
        }
    }
}
