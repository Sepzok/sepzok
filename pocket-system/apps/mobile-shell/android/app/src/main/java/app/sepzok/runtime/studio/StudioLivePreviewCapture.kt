package app.sepzok.runtime.studio

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Rect
import android.os.Build
import android.os.Looper
import android.util.Base64
import android.view.PixelCopy
import android.view.View
import java.io.ByteArrayOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Capture helpers for StudioLivePreview (JPEG snapshot of the overlay). */

internal fun StudioLivePreview.captureOverlayJpeg(activity: Activity, frame: View): String? {
    if (Looper.myLooper() == Looper.getMainLooper()) {
        return drawViewJpeg(frame)
    }
    val latch = CountDownLatch(1)
    var url: String? = null
    main.post {
        val w = frame.width
        val h = frame.height
        val dims = scaledCaptureDimensions(w, h)
        if (dims == null || activity.isFinishing || activity.isDestroyed) {
            latch.countDown()
            return@post
        }
        if (Build.VERSION.SDK_INT < 26) {
            url = drawViewJpeg(frame)
            latch.countDown()
            return@post
        }
        val (destW, destH) = dims
        val loc = IntArray(2)
        frame.getLocationInWindow(loc)
        val src = Rect(loc[0], loc[1], loc[0] + w, loc[1] + h)
        var bitmap: Bitmap? = null
        var asyncStarted = false
        try {
            bitmap = Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
            val target = bitmap
            PixelCopy.request(
                activity.window,
                src,
                target,
                { result ->
                    url =
                        try {
                            if (result == PixelCopy.SUCCESS) {
                                encodeJpegDataUrl(target)
                            } else {
                                if (!target.isRecycled) target.recycle()
                                drawViewJpeg(frame)
                            }
                        } catch (_: Throwable) {
                            if (!target.isRecycled) target.recycle()
                            null
                        } finally {
                            latch.countDown()
                        }
                },
                main,
            )
            asyncStarted = true
        } catch (_: Throwable) {
            bitmap?.let { if (!it.isRecycled) it.recycle() }
            url = drawViewJpeg(frame)
        } finally {
            if (!asyncStarted) latch.countDown()
        }
    }
    return if (latch.await(3, TimeUnit.SECONDS)) url else null
}

private fun StudioLivePreview.drawViewJpeg(view: View): String? {
    val w = view.width
    val h = view.height
    val dims = scaledCaptureDimensions(w, h) ?: return null
    val (destW, destH) = dims
    var bitmap: Bitmap? = null
    return try {
        bitmap = Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        if (destW != w || destH != h) {
            canvas.scale(destW.toFloat() / w, destH.toFloat() / h)
        }
        view.draw(canvas)
        encodeJpegDataUrl(bitmap)
    } catch (_: Throwable) {
        bitmap?.let { if (!it.isRecycled) it.recycle() }
        null
    }
}

private fun StudioLivePreview.encodeJpegDataUrl(src: Bitmap): String {
    val out = ByteArrayOutputStream()
    try {
        src.compress(Bitmap.CompressFormat.JPEG, 82, out)
    } finally {
        if (!src.isRecycled) src.recycle()
    }
    val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    return "data:image/jpeg;base64,$b64"
}
