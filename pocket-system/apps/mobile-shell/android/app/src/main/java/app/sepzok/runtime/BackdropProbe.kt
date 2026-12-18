package app.sepzok.runtime

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.view.PixelCopy
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Composited pixels of a CSS rect (PixelCopy of the window).
 * [android.view.View.draw] replays the display list and omits backdrop-filter, so it
 * must not be used to decide whether blur paints.
 */
internal object BackdropProbe {
    private val handler: Handler by lazy {
        val thread = HandlerThread("sepzok-backdrop-probe")
        thread.start()
        Handler(thread.looper)
    }

    private fun inconclusiveJson(): String =
        JSONObject().put("ok", false).put("composited", false).toString()

    /** Mean RGB of a 3×3 around (x, y). Null when the bitmap is too small. */
    private fun averageRgb(bitmap: Bitmap, x: Int, y: Int): JSONObject? {
        if (bitmap.width < 8 || bitmap.height < 8) return null
        val cx = x.coerceIn(1, bitmap.width - 2)
        val cy = y.coerceIn(1, bitmap.height - 2)
        var r = 0
        var g = 0
        var b = 0
        var n = 0
        for (dy in -1..1) {
            for (dx in -1..1) {
                val color = bitmap.getPixel(cx + dx, cy + dy)
                r += Color.red(color)
                g += Color.green(color)
                b += Color.blue(color)
                n += 1
            }
        }
        if (n < 1) return null
        return JSONObject()
            .put("r", r.toDouble() / n)
            .put("g", g.toDouble() / n)
            .put("b", b.toDouble() / n)
    }

    private fun samplesJson(bitmap: Bitmap): String? {
        val left = averageRgb(bitmap, bitmap.width / 4, bitmap.height / 2) ?: return null
        val right = averageRgb(bitmap, bitmap.width * 3 / 4, bitmap.height / 2) ?: return null
        return JSONObject()
            .put("ok", true)
            .put("composited", true)
            .put("left", left)
            .put("right", right)
            .toString()
    }

    fun sampleSync(activity: MainActivity, specJson: String): String {
        val fail = inconclusiveJson()
        if (Build.VERSION.SDK_INT < 26) return fail
        if (Looper.myLooper() == Looper.getMainLooper()) return fail
        if (activity.hostWebViewOrNull() == null) return fail
        val spec =
            try {
                JSONObject(specJson)
            } catch (_: Throwable) {
                return fail
            }
        val cssL = spec.optDouble("l", Double.NaN)
        val cssT = spec.optDouble("t", Double.NaN)
        val cssW = spec.optDouble("w", Double.NaN)
        val cssH = spec.optDouble("h", Double.NaN)
        val vw = spec.optDouble("vw", Double.NaN)
        val vh = spec.optDouble("vh", Double.NaN)
        if (!cssL.isFinite() || !cssT.isFinite() || !cssW.isFinite() || !cssH.isFinite()) {
            return fail
        }
        if (!vw.isFinite() || !vh.isFinite() || vw < 8.0 || vh < 8.0 || cssW < 4.0 || cssH < 4.0) {
            return fail
        }
        val result = AtomicReference<String?>(null)
        val latch = CountDownLatch(1)
        activity.runOnUiThread {
            try {
                val view = activity.hostWebViewOrNull()
                if (activity.isFinishing || activity.isDestroyed || view == null) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val viewW = view.width
                val viewH = view.height
                if (viewW < 8 || viewH < 8) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val scaleX = viewW.toDouble() / vw
                val scaleY = viewH.toDouble() / vh
                val width = (cssW * scaleX).toInt().coerceAtLeast(1)
                val height = (cssH * scaleY).toInt().coerceAtLeast(1)
                if (width < 8 || height < 8) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val localLeft = (cssL * scaleX).toInt()
                val localTop = (cssT * scaleY).toInt()
                if (
                    localLeft < 0 ||
                    localTop < 0 ||
                    localLeft + width > viewW ||
                    localTop + height > viewH
                ) {
                    latch.countDown()
                    return@runOnUiThread
                }
                val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                val onCopy =
                    PixelCopy.OnPixelCopyFinishedListener { code ->
                        try {
                            if (code == PixelCopy.SUCCESS) {
                                result.set(samplesJson(bitmap))
                            }
                        } finally {
                            bitmap.recycle()
                            latch.countDown()
                        }
                    }
                view.post {
                    if (activity.isFinishing || activity.isDestroyed) {
                        bitmap.recycle()
                        latch.countDown()
                        return@post
                    }
                    try {
                        // API 34 Request.ofWindow(View) copies the view buffer and
                        // child surfaces (backdrop-filter included). The Window
                        // overload misses the WebView surface on some OEM builds
                        // and looks like a hard edge. There is no
                        // request(View, Rect, …) overload.
                        if (Build.VERSION.SDK_INT >= 34) {
                            val local = Rect(localLeft, localTop, localLeft + width, localTop + height)
                            val request =
                                PixelCopy.Request.Builder.ofWindow(view)
                                    .setSourceRect(local)
                                    .setDestinationBitmap(bitmap)
                                    .build()
                            PixelCopy.request(request, { handler.post(it) }) { copied ->
                                onCopy.onPixelCopyFinished(copied.status)
                            }
                        } else if (Build.VERSION.SDK_INT >= 26) {
                            val loc = IntArray(2)
                            view.getLocationInWindow(loc)
                            val src =
                                Rect(
                                    loc[0] + localLeft,
                                    loc[1] + localTop,
                                    loc[0] + localLeft + width,
                                    loc[1] + localTop + height,
                                )
                            PixelCopy.request(activity.window, src, bitmap, onCopy, handler)
                        } else {
                            bitmap.recycle()
                            latch.countDown()
                        }
                    } catch (_: Throwable) {
                        bitmap.recycle()
                        latch.countDown()
                    }
                }
            } catch (_: Throwable) {
                latch.countDown()
            }
        }
        if (!latch.await(2, TimeUnit.SECONDS)) return fail
        return result.get() ?: fail
    }
}
