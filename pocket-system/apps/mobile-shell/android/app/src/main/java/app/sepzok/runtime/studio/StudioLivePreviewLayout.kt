package app.sepzok.runtime.studio

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.round
import org.json.JSONObject

data class OverlayLayoutPx(
    val left: Int,
    val top: Int,
    val width: Int,
    val height: Int,
    val initialScalePercent: Int,
    val cornerRadiusPx: Int,
)

/** Chrome CSS → window px. Do not multiply by DisplayMetrics.density. */
object StudioLivePreviewLayout {
    /**
     * Width and height scales must stay this close.
     * A larger split is the IME: the view got shorter while CSS width did not.
     * Mapping height with that shorter scale squashes the phone.
     */
    private const val SCALE_SPLIT = 0.04

    fun verticalScale(scaleX: Double, scaleY: Double): Double {
        val hi = max(scaleX, scaleY)
        if (!(hi > 0.0)) return scaleY
        return if (abs(scaleX - scaleY) / hi > SCALE_SPLIT) scaleX else scaleY
    }

    fun overlayLayoutPx(
        visualLeft: Double,
        visualTop: Double,
        visualWidth: Double,
        visualHeight: Double,
        viewportWidth: Double,
        viewportHeight: Double,
        chromeLeftPx: Int,
        chromeTopPx: Int,
        chromeWidthPx: Int,
        chromeHeightPx: Int,
        cssWidth: Double,
        cssHeight: Double,
        bezel: Boolean = false,
    ): OverlayLayoutPx? {
        if (
            !visualLeft.isFinite() ||
            !visualTop.isFinite() ||
            !visualWidth.isFinite() ||
            !visualHeight.isFinite() ||
            !viewportWidth.isFinite() ||
            !viewportHeight.isFinite() ||
            !cssWidth.isFinite() ||
            !cssHeight.isFinite()
        ) {
            return null
        }
        if (visualWidth < 2 || visualHeight < 2) return null
        if (viewportWidth < 2 || viewportHeight < 2) return null
        if (chromeWidthPx <= 0 || chromeHeightPx <= 0) return null
        if (cssWidth < 2 || cssHeight < 2) return null
        val sx = chromeWidthPx / viewportWidth
        val sy = chromeHeightPx / viewportHeight
        // IME shrinks the view height without the CSS width. One scale keeps the phone aspect.
        val scaleY = verticalScale(sx, sy)
        val glassW = round(visualWidth * sx).toInt()
        val glassH = round(visualHeight * scaleY).toInt()
        if (glassW <= 0 || glassH <= 0) return null
        val scale = round(visualWidth / cssWidth * 100.0).toInt().coerceIn(1, 100)
        val chromeCss = if (bezel) StudioLivePreviewFrame.BEZEL_CHROME_PX else 0
        val cssBoxW = cssWidth + chromeCss * 2
        val cssBoxH = cssHeight + chromeCss * 2
        val width = round(visualWidth * sx * cssBoxW / cssWidth).toInt()
        val height = round(visualHeight * scaleY * cssBoxH / cssHeight).toInt()
        if (width <= 0 || height <= 0) return null
        val glassLeft = chromeLeftPx + round(visualLeft * sx).toInt()
        val glassTop = chromeTopPx + round(visualTop * scaleY).toInt()
        val corner =
            if (bezel) {
                round(
                    (StudioLivePreviewFrame.BEZEL_RADIUS_PX + chromeCss) * width / cssBoxW,
                ).toInt().coerceAtLeast(0)
            } else {
                0
            }
        return OverlayLayoutPx(
            left = glassLeft - (width - glassW) / 2,
            top = glassTop - (height - glassH) / 2,
            width = width,
            height = height,
            initialScalePercent = scale,
            cornerRadiusPx = corner,
        )
    }

    fun shouldLoadDocument(
        loadedAppId: String,
        loadedEntry: String,
        nextAppId: String,
        nextEntry: String,
    ): Boolean = loadedAppId != nextAppId || loadedEntry != nextEntry

    fun mergeShowBody(last: JSONObject?, next: JSONObject): JSONObject {
        if (last == null) return next
        val merged = JSONObject(last.toString())
        val keys = next.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            merged.put(key, next.get(key))
        }
        return merged
    }
}
