package app.sepzok.runtime

import android.app.Activity
import android.graphics.drawable.ColorDrawable
import android.webkit.WebView

/** Window + WebView fill behind transparent system bars. */
object HostWindowFill {
    private val HEX = ('0'..'9') + ('a'..'f') + ('A'..'F')
    fun parseThemeColor(raw: String): Int? {
        val trimmed = raw.trim()
        if (!trimmed.startsWith("#")) return null
        val hex = trimmed.removePrefix("#")
        val expanded =
            when (hex.length) {
                3 ->
                    buildString {
                        for (c in hex) {
                            append(c)
                            append(c)
                        }
                    }
                6, 8 -> hex.take(6)
                else -> return null
            }
        if (expanded.any { it !in HEX }) return null
        return try {
            (0xFF000000L or expanded.toLong(16)).toInt()
        } catch (_: NumberFormatException) {
            null
        }
    }

    fun apply(activity: Activity, webView: WebView?, color: Int) {
        activity.window.setBackgroundDrawable(ColorDrawable(color))
        webView?.setBackgroundColor(color)
    }
}
