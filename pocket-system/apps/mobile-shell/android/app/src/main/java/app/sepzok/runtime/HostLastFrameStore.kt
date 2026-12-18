package app.sepzok.runtime

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.File
import java.io.FileOutputStream

object HostLastFrameStore {
    const val FILE_NAME = "host-last-frame.jpg"

    fun file(context: Context): File = File(context.filesDir, FILE_NAME)

    fun hasFrame(context: Context): Boolean {
        val target = file(context)
        return target.isFile && target.length() > 0L
    }

    /** Age of the on-disk cover, or null when missing. */
    fun ageMs(context: Context, nowMs: Long = System.currentTimeMillis()): Long? {
        val target = file(context)
        if (!target.isFile || target.length() <= 0L) return null
        val modified = target.lastModified()
        if (modified <= 0L) return null
        return (nowMs - modified).coerceAtLeast(0L)
    }

    fun decode(context: Context): Bitmap? {
        val target = file(context)
        if (!target.isFile || target.length() <= 0L) return null
        return try {
            BitmapFactory.decodeFile(target.absolutePath)
        } catch (_: Exception) {
            null
        }
    }

    fun write(context: Context, bitmap: Bitmap): Boolean {
        val destW = bitmap.width.coerceAtMost(HostColdStartPolicy.MAX_EDGE_PX)
        val destH =
            if (bitmap.width <= 0) {
                bitmap.height
            } else {
                (bitmap.height.toLong() * destW / bitmap.width).toInt().coerceAtLeast(1)
            }
        val scaled =
            if (destW == bitmap.width && destH == bitmap.height) {
                bitmap
            } else {
                Bitmap.createScaledBitmap(bitmap, destW, destH, true)
            }
        val target = file(context)
        val tmp = File(context.filesDir, "$FILE_NAME.tmp")
        return try {
            FileOutputStream(tmp).use { out ->
                if (!scaled.compress(Bitmap.CompressFormat.JPEG, HostColdStartPolicy.JPEG_QUALITY, out)) {
                    return false
                }
            }
            if (target.exists() && !target.delete()) return false
            if (!tmp.renameTo(target)) return false
            // Age gate uses mtime; touch after rename so cold-start freshness is honest.
            target.setLastModified(System.currentTimeMillis())
            true
        } catch (_: Exception) {
            tmp.delete()
            false
        } finally {
            if (scaled !== bitmap) scaled.recycle()
        }
    }
}
