package app.sepzok.runtime.ocr

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** DB text-box decode: threshold + connected components + unclip. */
object OcrDbPostprocess {
    data class Box(
        val x1: Int,
        val y1: Int,
        val x2: Int,
        val y2: Int,
        val score: Float,
    )

    fun boxes(
        map: FloatArray,
        mapW: Int,
        mapH: Int,
        srcW: Int,
        srcH: Int,
        thresh: Float = 0.3f,
        boxThresh: Float = 0.5f,
        unclipRatio: Float = 1.5f,
        minSide: Int = 3,
    ): List<Box> {
        if (mapW <= 0 || mapH <= 0 || map.size < mapW * mapH) return emptyList()
        val labels = IntArray(mapW * mapH)
        val out = mutableListOf<Box>()
        var next = 1
        for (y in 0 until mapH) {
            for (x in 0 until mapW) {
                val i = y * mapW + x
                if (map[i] < thresh || labels[i] != 0) continue
                val comp = flood(labels, map, mapW, mapH, x, y, next, thresh)
                next += 1
                if (comp.count < minSide * minSide) continue
                val score = comp.sum / comp.count
                if (score < boxThresh) continue
                val w = (comp.maxX - comp.minX + 1).toFloat()
                val h = (comp.maxY - comp.minY + 1).toFloat()
                val cx = (comp.minX + comp.maxX) / 2f
                val cy = (comp.minY + comp.maxY) / 2f
                val uw = w * unclipRatio
                val uh = h * unclipRatio
                val sx = srcW.toFloat() / mapW
                val sy = srcH.toFloat() / mapH
                val x1 = ((cx - uw / 2f) * sx).roundToInt().coerceIn(0, srcW - 1)
                val y1 = ((cy - uh / 2f) * sy).roundToInt().coerceIn(0, srcH - 1)
                val x2 = ((cx + uw / 2f) * sx).roundToInt().coerceIn(x1 + 1, srcW)
                val y2 = ((cy + uh / 2f) * sy).roundToInt().coerceIn(y1 + 1, srcH)
                if (x2 - x1 < minSide || y2 - y1 < minSide) continue
                out.add(Box(x1, y1, x2, y2, score))
            }
        }
        return out.sortedBy { it.y1 * srcW + it.x1 }
    }

    private data class Comp(
        var minX: Int,
        var minY: Int,
        var maxX: Int,
        var maxY: Int,
        var count: Int,
        var sum: Float,
    )

    private fun flood(
        labels: IntArray,
        map: FloatArray,
        w: Int,
        h: Int,
        sx: Int,
        sy: Int,
        label: Int,
        thresh: Float,
    ): Comp {
        val stackX = IntArray(w * h)
        val stackY = IntArray(w * h)
        var top = 0
        stackX[0] = sx
        stackY[0] = sy
        labels[sy * w + sx] = label
        val comp = Comp(sx, sy, sx, sy, 0, 0f)
        while (top >= 0) {
            val x = stackX[top]
            val y = stackY[top]
            top -= 1
            val i = y * w + x
            comp.count += 1
            comp.sum += map[i]
            comp.minX = min(comp.minX, x)
            comp.minY = min(comp.minY, y)
            comp.maxX = max(comp.maxX, x)
            comp.maxY = max(comp.maxY, y)
            fun tryPush(nx: Int, ny: Int) {
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) return
                val j = ny * w + nx
                if (labels[j] != 0 || map[j] < thresh) return
                labels[j] = label
                top += 1
                stackX[top] = nx
                stackY[top] = ny
            }
            tryPush(x + 1, y)
            tryPush(x - 1, y)
            tryPush(x, y + 1)
            tryPush(x, y - 1)
        }
        return comp
    }
}
