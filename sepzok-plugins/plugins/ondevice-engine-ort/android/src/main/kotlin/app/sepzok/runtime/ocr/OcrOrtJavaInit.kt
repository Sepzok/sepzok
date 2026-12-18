package app.sepzok.runtime.ocr

import android.util.Log
import java.lang.reflect.InvocationTargetException

/**
 * [ai.onnxruntime.OrtEnvironment] clinit calls [ai.onnxruntime.OnnxRuntime.init],
 * which on Android does [System.loadLibrary] for `onnxruntime4j_jni` (APK
 * search path). OCR natives live under filesDir and are already
 * [System.load]ed. Finish Java ORT init before the first OrtEnvironment
 * touch so clinit cannot poison the class for the process.
 */
object OcrOrtJavaInit {
    private const val TAG = "OcrOrtJavaInit"
    private const val ORT_API_VERSION = 14

    @Volatile
    private var prepared = false

    @Synchronized
    fun prepareAfterNativeLoad() {
        if (prepared) return
        val cls = Class.forName("ai.onnxruntime.OnnxRuntime")
        val loaded = cls.getDeclaredField("loaded")
        loaded.isAccessible = true
        if (loaded.getBoolean(null)) {
            prepared = true
            return
        }
        val init = cls.getDeclaredMethod("init")
        init.isAccessible = true
        try {
            init.invoke(null)
        } catch (e: InvocationTargetException) {
            val cause = e.cause
            if (cause is UnsatisfiedLinkError) {
                Log.i(TAG, "OnnxRuntime.init loadLibrary missed filesDir; finishing after System.load")
                try {
                    finishInitAfterSystemLoad(cls, loaded)
                } catch (finish: InvocationTargetException) {
                    throw wrap(finish.cause ?: finish)
                }
            } else {
                throw wrap(cause ?: e)
            }
        }
        if (!loaded.getBoolean(null)) {
            throw OcrOnDeviceException(501, "识字引擎没准备好，请重新下载", "ocr_ort_init_failed")
        }
        prepared = true
    }

    private fun finishInitAfterSystemLoad(cls: Class<*>, loaded: java.lang.reflect.Field) {
        val initApi = cls.getDeclaredMethod("initialiseAPIBase", Int::class.javaPrimitiveType)
        initApi.isAccessible = true
        val handle = initApi.invoke(null, ORT_API_VERSION) as Long
        if (handle == 0L) {
            throw OcrOnDeviceException(501, "识字引擎没准备好，请重新下载", "ocr_ort_init_failed")
        }
        val apiHandle = cls.getDeclaredField("ortApiHandle")
        apiHandle.isAccessible = true
        apiHandle.setLong(null, handle)

        val initTraining =
            cls.getDeclaredMethod(
                "initialiseTrainingAPIBase",
                Long::class.javaPrimitiveType,
                Int::class.javaPrimitiveType,
            )
        initTraining.isAccessible = true
        val training = initTraining.invoke(null, handle, ORT_API_VERSION) as Long
        val trainingHandle = cls.getDeclaredField("ortTrainingApiHandle")
        trainingHandle.isAccessible = true
        trainingHandle.setLong(null, training)
        val trainingEnabled = cls.getDeclaredField("trainingEnabled")
        trainingEnabled.isAccessible = true
        trainingEnabled.setBoolean(null, training != 0L)

        val initProviders = cls.getDeclaredMethod("initialiseProviders", Long::class.javaPrimitiveType)
        initProviders.isAccessible = true
        val providers = cls.getDeclaredField("providers")
        providers.isAccessible = true
        providers.set(null, initProviders.invoke(null, handle))

        val initVersion = cls.getDeclaredMethod("initialiseVersion")
        initVersion.isAccessible = true
        val version = cls.getDeclaredField("version")
        version.isAccessible = true
        version.set(null, initVersion.invoke(null))

        loaded.setBoolean(null, true)
    }

    private fun wrap(cause: Throwable): OcrOnDeviceException {
        Log.e(TAG, "OnnxRuntime.init failed", cause)
        return OcrOnDeviceException(501, "识字引擎没准备好，请重新下载", "ocr_ort_init_failed")
    }
}
