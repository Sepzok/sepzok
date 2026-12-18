package app.sepzok.runtime.llm

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream
import kotlin.math.max

/** Shrink album/camera JPEGs before mtmd so CPU encode stays inside the vision budget. */
object LlmVisionImage {
    const val MAX_EDGE_PX = 512

    fun targetSize(width: Int, height: Int, maxEdge: Int = MAX_EDGE_PX): Pair<Int, Int> {
        val w = width.coerceAtLeast(1)
        val h = height.coerceAtLeast(1)
        val edge = maxEdge.coerceAtLeast(1)
        val longest = max(w, h)
        if (longest <= edge) return w to h
        val scale = edge.toDouble() / longest.toDouble()
        return (w * scale).toInt().coerceAtLeast(1) to (h * scale).toInt().coerceAtLeast(1)
    }

    fun shrink(bytes: ByteArray, maxEdge: Int = MAX_EDGE_PX): ByteArray {
        if (bytes.isEmpty()) return bytes
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return bytes
        try {
            val (nw, nh) = targetSize(bitmap.width, bitmap.height, maxEdge)
            if (nw == bitmap.width && nh == bitmap.height && bytes.size <= 350_000) {
                return bytes
            }
            val scaled =
                if (nw == bitmap.width && nh == bitmap.height) bitmap
                else Bitmap.createScaledBitmap(bitmap, nw, nh, true)
            try {
                val out = ByteArrayOutputStream()
                if (!scaled.compress(Bitmap.CompressFormat.JPEG, 85, out)) return bytes
                val shrunk = out.toByteArray()
                return if (shrunk.isNotEmpty() && shrunk.size < bytes.size) shrunk else bytes
            } finally {
                if (scaled !== bitmap) scaled.recycle()
            }
        } finally {
            bitmap.recycle()
        }
    }
}
