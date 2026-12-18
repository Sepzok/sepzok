package app.sepzok.runtime.camera

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.TotalCaptureResult
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.util.Base64
import android.util.Size
import androidx.core.content.ContextCompat
import app.sepzok.plugin.HostMediaLimits
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import org.json.JSONObject

/**
 * Mine peer host-rpc camera: still JPEG after consented host-session.
 * Short side capped at [HostMediaLimits.CAMERA_MAX_SHORT_SIDE]; min interval between frames.
 */
class CameraCaptureCore(
    private val context: Context,
) {
    private val lock = Any()
    private val lastFrameAt = AtomicLong(0L)
    private var thread: HandlerThread? = null
    private var handler: Handler? = null

    fun rpc(method: String, bodyJson: String): String {
        val body =
            try {
                if (bodyJson.isBlank()) JSONObject() else JSONObject(bodyJson)
            } catch (_: Exception) {
                return err(400, "invalid json", "bad_request")
            }
        return try {
            when (method) {
                "available", "status" -> ok(JSONObject().put("available", isAvailable()))
                "frame", "oneshot", "snapshot" -> ok(captureFrame(body))
                else -> err(400, "未知相机方法：$method", "unknown_method")
            }
        } catch (e: CameraCaptureException) {
            err(e.status, e.message ?: "camera_failed", e.code)
        } catch (e: Exception) {
            err(500, e.message ?: "camera_failed", "camera_failed")
        }
    }

    fun isAvailable(): Boolean {
        if (
            ContextCompat.checkSelfPermission(context, android.Manifest.permission.CAMERA) !=
                PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager ?: return false
        return try {
            cm.cameraIdList.isNotEmpty()
        } catch (_: Exception) {
            false
        }
    }

    private fun captureFrame(body: JSONObject): JSONObject {
        if (!isAvailable()) {
            throw CameraCaptureException(403, "没有相机权限或设备", "permission_denied")
        }
        val now = System.currentTimeMillis()
        val prev = lastFrameAt.get()
        if (now - prev < MIN_FRAME_INTERVAL_MS) {
            throw CameraCaptureException(429, "取帧太快", "rate_limited")
        }
        val maxShort =
            body
                .optInt("maxShortSide", HostMediaLimits.CAMERA_MAX_SHORT_SIDE)
                .coerceIn(160, HostMediaLimits.CAMERA_MAX_SHORT_SIDE)
        val facing = body.optString("facing", "environment").trim().ifEmpty { "environment" }
        val jpeg = takeStillJpeg(facing, maxShort)
        lastFrameAt.set(System.currentTimeMillis())
        return JSONObject()
            .put("imageBase64", Base64.encodeToString(jpeg, Base64.NO_WRAP))
            .put("mime", "image/jpeg")
            .put("maxShortSide", maxShort)
            .put("format", "jpeg")
    }

    @SuppressLint("MissingPermission")
    private fun takeStillJpeg(facing: String, maxShortSide: Int): ByteArray {
        ensureHandler()
        val cm = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val cameraId = pickCameraId(cm, facing) ?: throw CameraCaptureException(501, "没有可用相机", "slot_unavailable")
        val chars = cm.getCameraCharacteristics(cameraId)
        val map = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            ?: throw CameraCaptureException(501, "相机不可用", "slot_unavailable")
        val size =
            pickJpegSize(map.getOutputSizes(ImageFormat.JPEG), maxShortSide)
                ?: throw CameraCaptureException(501, "没有合适的分辨率", "slot_unavailable")
        val sensorOrientation = chars.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 0

        val latch = CountDownLatch(1)
        var jpegBytes: ByteArray? = null
        var openError: Exception? = null
        val reader = ImageReader.newInstance(size.width, size.height, ImageFormat.JPEG, 2)
        reader.setOnImageAvailableListener(
            {
                try {
                    val image = reader.acquireNextImage() ?: return@setOnImageAvailableListener
                    image.use { img ->
                        val buf = img.planes[0].buffer
                        val bytes = ByteArray(buf.remaining())
                        buf.get(bytes)
                        jpegBytes = maybeDownscale(bytes, maxShortSide, sensorOrientation)
                    }
                } catch (e: Exception) {
                    openError = e
                } finally {
                    latch.countDown()
                }
            },
            handler,
        )

        val openLatch = CountDownLatch(1)
        var device: CameraDevice? = null
        var session: CameraCaptureSession? = null
        try {
            cm.openCamera(
                cameraId,
                object : CameraDevice.StateCallback() {
                    override fun onOpened(camera: CameraDevice) {
                        device = camera
                        openLatch.countDown()
                    }

                    override fun onDisconnected(camera: CameraDevice) {
                        camera.close()
                        openError = CameraCaptureException(500, "相机已断开", "camera_failed")
                        openLatch.countDown()
                        latch.countDown()
                    }

                    override fun onError(camera: CameraDevice, error: Int) {
                        camera.close()
                        openError = CameraCaptureException(500, "相机错误 $error", "camera_failed")
                        openLatch.countDown()
                        latch.countDown()
                    }
                },
                handler,
            )
            if (!openLatch.await(8, TimeUnit.SECONDS)) {
                throw CameraCaptureException(504, "打开相机超时", "camera_timeout")
            }
            openError?.let { throw it }
            val cam = device ?: throw CameraCaptureException(500, "打开相机失败", "camera_failed")
            val surfaces = listOf(reader.surface)
            val sessionLatch = CountDownLatch(1)
            cam.createCaptureSession(
                surfaces,
                object : CameraCaptureSession.StateCallback() {
                    override fun onConfigured(s: CameraCaptureSession) {
                        session = s
                        sessionLatch.countDown()
                    }

                    override fun onConfigureFailed(s: CameraCaptureSession) {
                        openError = CameraCaptureException(500, "相机会话配置失败", "camera_failed")
                        sessionLatch.countDown()
                        latch.countDown()
                    }
                },
                handler,
            )
            if (!sessionLatch.await(5, TimeUnit.SECONDS)) {
                throw CameraCaptureException(504, "相机会话超时", "camera_timeout")
            }
            openError?.let { throw it }
            val capSession = session ?: throw CameraCaptureException(500, "相机会话失败", "camera_failed")
            val req =
                cam.createCaptureRequest(CameraDevice.TEMPLATE_STILL_CAPTURE).apply {
                    addTarget(reader.surface)
                    set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                    set(CaptureRequest.JPEG_ORIENTATION, sensorOrientation)
                }.build()
            capSession.capture(
                req,
                object : CameraCaptureSession.CaptureCallback() {
                    override fun onCaptureCompleted(
                        session: CameraCaptureSession,
                        request: CaptureRequest,
                        result: TotalCaptureResult,
                    ) {
                        /* image listener finishes */
                    }

                    override fun onCaptureFailed(
                        session: CameraCaptureSession,
                        request: CaptureRequest,
                        failure: android.hardware.camera2.CaptureFailure,
                    ) {
                        openError = CameraCaptureException(500, "拍照失败", "camera_failed")
                        latch.countDown()
                    }
                },
                handler,
            )
            if (!latch.await(8, TimeUnit.SECONDS)) {
                throw CameraCaptureException(504, "拍照超时", "camera_timeout")
            }
            openError?.let { throw it }
            return jpegBytes ?: throw CameraCaptureException(500, "没有拍到画面", "camera_failed")
        } finally {
            try {
                session?.close()
            } catch (_: Exception) {
            }
            try {
                device?.close()
            } catch (_: Exception) {
            }
            try {
                reader.close()
            } catch (_: Exception) {
            }
        }
    }

    private fun pickCameraId(cm: CameraManager, facing: String): String? {
        val wantFront = facing == "user" || facing == "front"
        var fallback: String? = null
        for (id in cm.cameraIdList) {
            val facingVal =
                cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING)
            val isFront = facingVal == CameraCharacteristics.LENS_FACING_FRONT
            if (wantFront == isFront) return id
            if (fallback == null) fallback = id
        }
        return fallback
    }

    private fun pickJpegSize(sizes: Array<Size>?, maxShortSide: Int): Size? {
        if (sizes == null || sizes.isEmpty()) return null
        val sorted = sizes.sortedByDescending { it.width.toLong() * it.height }
        for (s in sorted) {
            val short = minOf(s.width, s.height)
            if (short <= maxShortSide * 2) return s
        }
        return sorted.lastOrNull()
    }

    private fun maybeDownscale(jpeg: ByteArray, maxShortSide: Int, sensorOrientation: Int): ByteArray {
        val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, opts)
        var w = opts.outWidth
        var h = opts.outHeight
        if (w <= 0 || h <= 0) return jpeg
        var sample = 1
        while (minOf(w / sample, h / sample) > maxShortSide * 2) sample *= 2
        val decode =
            BitmapFactory.Options().apply { inSampleSize = sample }
        var bmp =
            BitmapFactory.decodeByteArray(jpeg, 0, jpeg.size, decode)
                ?: return jpeg
        if (sensorOrientation != 0) {
            val m = Matrix().apply { postRotate(sensorOrientation.toFloat()) }
            val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
            if (rotated !== bmp) bmp.recycle()
            bmp = rotated
        }
        val short = minOf(bmp.width, bmp.height)
        val scaled =
            if (short > maxShortSide) {
                val scale = maxShortSide.toFloat() / short
                val nw = (bmp.width * scale).toInt().coerceAtLeast(1)
                val nh = (bmp.height * scale).toInt().coerceAtLeast(1)
                val out = Bitmap.createScaledBitmap(bmp, nw, nh, true)
                if (out !== bmp) bmp.recycle()
                out
            } else {
                bmp
            }
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 80, baos)
        if (!scaled.isRecycled) scaled.recycle()
        return baos.toByteArray()
    }

    private fun ensureHandler() {
        synchronized(lock) {
            if (thread != null) return
            val t = HandlerThread("sepzok-cam-mesh").also { it.start() }
            thread = t
            handler = Handler(t.looper)
        }
    }

    fun shutdown() {
        synchronized(lock) {
            thread?.quitSafely()
            thread = null
            handler = null
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String, code: String? = null): String {
        val body = JSONObject().put("error", message)
        if (!code.isNullOrBlank()) body.put("code", code)
        return JSONObject().put("ok", false).put("status", status).put("body", body).toString()
    }

    private class CameraCaptureException(
        val status: Int,
        message: String,
        val code: String,
    ) : Exception(message)

    companion object {
        const val MIN_FRAME_INTERVAL_MS = 200L
    }
}
