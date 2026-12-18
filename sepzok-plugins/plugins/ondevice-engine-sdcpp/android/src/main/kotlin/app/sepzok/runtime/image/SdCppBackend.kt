package app.sepzok.runtime.image

import android.graphics.Bitmap
import android.graphics.Color
import android.util.Base64
import java.io.ByteArrayOutputStream

/**
 * JNI wrapper around stable-diffusion.cpp. Native lib is downloaded at runtime
 * and loaded via [ImageEngineLoader.ensureLoaded] — never [System.loadLibrary].
 */
class SdCppBackend {
    @Volatile
    private var loaded = false

    @Volatile
    private var previewListener: ((step: Int, steps: Int, pngBase64: String) -> Unit)? = null

    fun available(): Boolean = ImageEngineLoader.isLoaded() && loaded

    fun engineLinked(): Boolean = ImageEngineLoader.isLoaded()

    fun load(modelPath: String, nThreads: Int) {
        if (!ImageEngineLoader.isLoaded()) {
            throw ImageOnDeviceException(501, "这台手机还不能本机出图。", "img_native_missing")
        }
        val stage = nativeLoad(modelPath, nThreads).orEmpty()
        if (stage.isNotBlank()) {
            loaded = false
            throw ImageOnDeviceException(
                500,
                "出图模型没加载成功，请再试。",
                "load_failed",
                "stage=$stage native=${nativeLastLoadError()}",
            )
        }
        loaded = true
    }

    fun unload() {
        if (ImageEngineLoader.isLoaded()) nativeUnload()
        loaded = false
    }

    fun generate(
        prompt: String,
        negativePrompt: String,
        width: Int,
        height: Int,
        steps: Int,
        cfg: Float,
        seed: Long,
        onPreview: ((step: Int, steps: Int, pngBase64: String) -> Unit)? = null,
    ): Pair<String, Long> {
        if (!ImageEngineLoader.isLoaded()) {
            throw ImageOnDeviceException(501, "这台手机还不能本机出图。", "img_native_missing")
        }
        if (!loaded) {
            throw ImageOnDeviceException(503, "出图模型还没准备好。", "not_loaded")
        }
        previewListener = onPreview
        try {
            val outWh = IntArray(2)
            val outSeed = LongArray(1)
            val rgb =
                nativeGenerate(
                    prompt,
                    negativePrompt,
                    width,
                    height,
                    steps,
                    cfg,
                    seed,
                    outWh,
                    outSeed,
                ) ?: throw ImageOnDeviceException(500, "本机出图没有返回图片", "generate_empty")
            val w = outWh[0]
            val h = outWh[1]
            if (w <= 0 || h <= 0) {
                throw ImageOnDeviceException(500, "本机出图没有返回图片", "generate_empty")
            }
            val usedSeed = if (outSeed[0] >= 0) outSeed[0] else seed
            return rgbToPngBase64(rgb, w, h) to usedSeed
        } finally {
            previewListener = null
        }
    }

    @Suppress("unused")
    fun onNativeProgress(step: Int, steps: Int) {
        previewListener?.invoke(step, steps, "")
    }

    @Suppress("unused")
    fun onNativePreview(step: Int, steps: Int, rgb: ByteArray, width: Int, height: Int) {
        val listener = previewListener ?: return
        if (width <= 0 || height <= 0) return
        try {
            listener(step, steps, rgbToJpegBase64(rgb, width, height))
        } catch (_: Throwable) {
            listener(step, steps, "")
        }
    }

    private external fun nativeLoad(path: String, nThreads: Int): String

    private external fun nativeLastLoadError(): String

    private external fun nativeUnload()

    private external fun nativeGenerate(
        prompt: String,
        negativePrompt: String,
        width: Int,
        height: Int,
        steps: Int,
        cfg: Float,
        seed: Long,
        outWh: IntArray,
        outSeed: LongArray,
    ): ByteArray?

    companion object {
        fun rgbToPngBase64(rgb: ByteArray, width: Int, height: Int): String {
            return compressRgb(rgb, width, height, Bitmap.CompressFormat.PNG, 100)
        }

        fun rgbToJpegBase64(rgb: ByteArray, width: Int, height: Int): String {
            return compressRgb(rgb, width, height, Bitmap.CompressFormat.JPEG, 70)
        }

        private fun compressRgb(
            rgb: ByteArray,
            width: Int,
            height: Int,
            format: Bitmap.CompressFormat,
            quality: Int,
        ): String {
            val channels =
                when {
                    rgb.size >= width * height * 4 -> 4
                    rgb.size >= width * height * 3 -> 3
                    else ->
                        throw ImageOnDeviceException(500, "本机出图没有返回图片", "generate_empty")
                }
            val pixels = IntArray(width * height)
            var i = 0
            var p = 0
            while (i < pixels.size) {
                val r = rgb[p].toInt() and 0xff
                val g = rgb[p + 1].toInt() and 0xff
                val b = rgb[p + 2].toInt() and 0xff
                pixels[i] = Color.rgb(r, g, b)
                i += 1
                p += channels
            }
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            bitmap.setPixels(pixels, 0, width, 0, 0, width, height)
            val out = ByteArrayOutputStream()
            if (!bitmap.compress(format, quality, out)) {
                bitmap.recycle()
                throw ImageOnDeviceException(500, "本机出图没有返回图片", "generate_empty")
            }
            bitmap.recycle()
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        }
    }
}
