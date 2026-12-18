package app.sepzok.runtime

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.view.PixelCopy
import android.view.View
import android.webkit.WebView
import androidx.annotation.RequiresApi
import java.io.ByteArrayOutputStream

/** WebView 截图与 JPEG 编码（反馈截屏、同步导出）。 */
internal object MainActivityCapture {
    /** Feedback / recapture: allocate dest at this width, not full-screen ARGB. */
    const val CAPTURE_JPEG_MAX_WIDTH = 720

    const val CAPTURE_JPEG_QUALITY = 62

    fun captureDestSize(srcW: Int, srcH: Int): Pair<Int, Int> {
        if (srcW <= CAPTURE_JPEG_MAX_WIDTH) return srcW to srcH
        val destW = CAPTURE_JPEG_MAX_WIDTH
        val destH = (srcH.toLong() * destW / srcW).toInt().coerceAtLeast(1)
        return destW to destH
    }

    fun encodeJpegDataUrl(src: Bitmap): String {
        val out = ByteArrayOutputStream()
        src.compress(Bitmap.CompressFormat.JPEG, CAPTURE_JPEG_QUALITY, out)
        src.recycle()
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        return "data:image/jpeg;base64,$b64"
    }

    fun drawWebViewJpeg(activity: MainActivity, view: WebView): String? {
        val w = view.width
        val h = view.height
        if (w <= 0 || h <= 0) return null
        val (destW, destH) = captureDestSize(w, h)
        return try {
            val bitmap = Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            if (destW != w || destH != h) {
                canvas.scale(destW.toFloat() / w, destH.toFloat() / h)
            }
            view.draw(canvas)
            encodeJpegDataUrl(bitmap)
        } catch (_: Exception) {
            null
        }
    }

    fun captureWebViewJpeg(activity: MainActivity, view: WebView, onDone: (String?) -> Unit) {
        val w = view.width
        val h = view.height
        if (w <= 0 || h <= 0) {
            onDone(null)
            return
        }
        val (destW, destH) = captureDestSize(w, h)
        if (Build.VERSION.SDK_INT >= 26 && destW == w && destH == h) {
            val loc = IntArray(2)
            view.getLocationInWindow(loc)
            val src = android.graphics.Rect(loc[0], loc[1], loc[0] + w, loc[1] + h)
            val bitmap = Bitmap.createBitmap(destW, destH, Bitmap.Config.ARGB_8888)
            try {
                PixelCopy.request(
                    activity.window,
                    src,
                    bitmap,
                    { result ->
                        if (result == PixelCopy.SUCCESS) {
                            onDone(encodeJpegDataUrl(bitmap))
                        } else {
                            bitmap.recycle()
                            onDone(drawWebViewJpeg(activity, view))
                        }
                    },
                    Handler(Looper.getMainLooper()),
                )
            } catch (_: Exception) {
                bitmap.recycle()
                onDone(drawWebViewJpeg(activity, view))
            }
        } else {
            onDone(drawWebViewJpeg(activity, view))
        }
    }

    @RequiresApi(34)
    fun registerScreenshotFeedback(activity: MainActivity) {
        activity.screenshotFeedback =
            ScreenshotCaptureFeedback(activity) {
                captureWebViewJpegForActivity(activity) { dataUrl ->
                    activity.pushScreenshotEventToDocument(dataUrl)
                }
            }
    }

    private fun captureWebViewJpegForActivity(
        activity: MainActivity,
        onDone: (String?) -> Unit,
    ) {
        if (!activity.webViewReady()) {
            onDone(null)
            return
        }
        captureWebViewJpeg(activity, activity.webView, onDone)
    }

    @RequiresApi(34)
    fun unregisterScreenshotFeedback(activity: MainActivity) {
        (activity.screenshotFeedback as? ScreenshotCaptureFeedback)?.unregister()
        activity.screenshotFeedback = null
    }
}