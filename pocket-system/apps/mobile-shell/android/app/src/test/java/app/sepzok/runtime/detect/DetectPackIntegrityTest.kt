package app.sepzok.runtime.detect

import app.sepzok.plugin.PackHostAllowList
import app.sepzok.plugin.ToolModelBridge
import app.sepzok.runtime.ondevice.OnDevicePackHosts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DetectPackIntegrityTest {
    @Test
    fun catalogPinsOpencvZooTagAndSha() {
        val face = DetectPackManifest.find(DetectPackManifest.FACE_ID)
        val obj = DetectPackManifest.find(DetectPackManifest.OBJECT_ID)
        requireNotNull(face)
        requireNotNull(obj)
        assertEquals(1, face.files.size)
        assertEquals(1, obj.files.size)
        assertTrue(face.files.all { it.sha256.length == 64 })
        assertTrue(obj.files.all { it.sha256.length == 64 })
        ToolModelBridge.packHostBase = "https://packs.example.test"
        PackHostAllowList.replace(setOf("packs.example.test"))
        val faceOfficial = DetectPackManifest.pocketHostedUrl(face.id, face.files[0].path)
        val objOfficial = DetectPackManifest.pocketHostedUrl(obj.id, obj.files[0].path)
        val faceUrl = DetectPackManifest.zooUrl(face.files[0].modelDir, face.files[0].path)
        val objUrl = DetectPackManifest.zooUrl(obj.files[0].modelDir, obj.files[0].path)
        assertTrue(OnDevicePackHosts.isAllowedUrl(faceOfficial))
        assertTrue(OnDevicePackHosts.isAllowedUrl(objOfficial))
        assertTrue(faceOfficial.contains("/detect-packs/detect-ondevice-face/"))
        assertTrue(objOfficial.contains("/detect-packs/detect-ondevice-object/"))
        assertEquals(listOf(faceOfficial, faceUrl), face.toSpec().files[0].urls)
        assertEquals(listOf(objOfficial, objUrl), obj.toSpec().files[0].urls)
        assertTrue(OnDevicePackHosts.isAllowedUrl(faceUrl))
        assertTrue(OnDevicePackHosts.isAllowedUrl(objUrl))
        assertTrue(faceUrl.contains("/4.10.0/"))
        assertTrue(objUrl.contains("/4.10.0/"))
        assertFalse(faceUrl.contains("master"))
        assertFalse(objUrl.contains("yolov8"))
        assertFalse(objUrl.contains("ultralytics"))
        assertFalse(objUrl.contains("mlkit"))
    }

    @Test
    fun longEdgeIs320() {
        assertEquals(320, DetectPackManifest.MAX_LONG_EDGE)
        assertTrue(DetectPackManifest.frameOversize(321, 180))
        assertTrue(DetectPackManifest.frameOversize(0, 320))
        assertFalse(DetectPackManifest.frameOversize(320, 180))
    }

    @Test
    fun stillPathRejectsPixels() {
        assertTrue(DetectPackManifest.stillRejectsPixels(setOf("source", "dataUrl")))
        assertTrue(DetectPackManifest.stillRejectsPixels(setOf("base64")))
        assertTrue(DetectPackManifest.stillRejectsPixels(setOf("image")))
        assertTrue(DetectPackManifest.stillRejectsPixels(setOf("pngBase64")))
        assertTrue(DetectPackManifest.stillRejectsPixels(setOf("rgba")))
        assertFalse(DetectPackManifest.stillRejectsPixels(setOf("source", "kinds")))
    }

    @Test
    fun detectFrameRejectsEncodedImages() {
        assertTrue(DetectPackManifest.frameRejectsEncoded(setOf("dataUrl")))
        assertTrue(DetectPackManifest.frameRejectsEncoded(setOf("pngBase64")))
        assertFalse(DetectPackManifest.frameRejectsEncoded(setOf("rgba", "width", "height")))
    }
}
