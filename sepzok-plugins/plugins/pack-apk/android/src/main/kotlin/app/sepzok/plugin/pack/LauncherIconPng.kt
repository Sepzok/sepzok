package app.sepzok.plugin.pack

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import java.io.ByteArrayOutputStream

object LauncherIconPng {
    fun isLauncherPng(fileName: String): Boolean {
        return fileName == "ic_launcher.png" ||
            fileName == "ic_launcher_round.png" ||
            fileName == "ic_launcher_foreground.png"
    }

    fun sizeForZipPath(nameOnZip: String): Int? {
        val file = nameOnZip.substringAfterLast('/')
        if (!isLauncherPng(file)) return null
        return when {
            nameOnZip.contains("mipmap-mdpi") -> 48
            nameOnZip.contains("mipmap-hdpi") -> 72
            nameOnZip.contains("mipmap-xhdpi") &&
                !nameOnZip.contains("xxhdpi") &&
                !nameOnZip.contains("xxxhdpi") -> 96
            nameOnZip.contains("mipmap-xxhdpi") && !nameOnZip.contains("xxxhdpi") -> 144
            nameOnZip.contains("mipmap-xxxhdpi") -> 192
            else -> 96
        }
    }

    fun sizeForEntry(
        nameOnZip: String,
        existingPng: ByteArray,
        arscPaths: Set<String>,
    ): Int? {
        sizeForZipPath(nameOnZip)?.let { return it }
        if (nameOnZip !in arscPaths) return null
        return pngPixelSize(existingPng)
    }

    fun pngPixelSize(png: ByteArray): Int? {
        if (png.size < 24) return null
        if (
            png[0] != 0x89.toByte() ||
            png[1] != 'P'.code.toByte() ||
            png[2] != 'N'.code.toByte() ||
            png[3] != 'G'.code.toByte()
        ) {
            return null
        }
        val width =
            ((png[16].toInt() and 0xff) shl 24) or
                ((png[17].toInt() and 0xff) shl 16) or
                ((png[18].toInt() and 0xff) shl 8) or
                (png[19].toInt() and 0xff)
        val height =
            ((png[20].toInt() and 0xff) shl 24) or
                ((png[21].toInt() and 0xff) shl 16) or
                ((png[22].toInt() and 0xff) shl 8) or
                (png[23].toInt() and 0xff)
        if (width <= 0 || width != height || width > 1024) return null
        return width
    }

    fun scalePng(png: ByteArray, size: Int): ByteArray? {
        val decoded = BitmapFactory.decodeByteArray(png, 0, png.size) ?: return null
        val scaled =
            if (decoded.width == size && decoded.height == size) {
                decoded
            } else {
                Bitmap.createScaledBitmap(decoded, size, size, true)
            }
        val out = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.PNG, 100, out)
        if (scaled !== decoded) scaled.recycle()
        decoded.recycle()
        return out.toByteArray()
    }

    fun encode(
        size: Int,
        name: String,
        backgroundHex: String,
        colorHex: String,
    ): ByteArray {
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val bg = parseHex(backgroundHex, 0xFF2F6F4E.toInt())
        val fg = parseHex(colorHex, 0xFFFFFFFF.toInt())
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        paint.color = bg
        val inset = size * 0.06f
        val radius = size * 0.22f
        canvas.drawRoundRect(
            RectF(inset, inset, size - inset, size - inset),
            radius,
            radius,
            paint,
        )
        val glyph = firstGlyph(name)
        paint.color = fg
        paint.textAlign = Paint.Align.CENTER
        paint.textSize = size * 0.42f
        val y = size / 2f - (paint.descent() + paint.ascent()) / 2f
        canvas.drawText(glyph, size / 2f, y, paint)
        val out = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        bitmap.recycle()
        return out.toByteArray()
    }

    fun firstGlyph(name: String): String {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) return "应"
        return trimmed.substring(0, trimmed.offsetByCodePoints(0, 1))
    }

    fun parseHex(raw: String, fallback: Int): Int {
        val hex = raw.trim().removePrefix("#")
        if (hex.length != 6 && hex.length != 8) return fallback
        return try {
            val value = hex.toLong(16)
            if (hex.length == 6) (0xFF000000 or value).toInt() else value.toInt()
        } catch (_: NumberFormatException) {
            fallback
        }
    }
}
