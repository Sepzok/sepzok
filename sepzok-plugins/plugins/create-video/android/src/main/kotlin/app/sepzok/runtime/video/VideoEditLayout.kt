package app.sepzok.runtime.video

/**
 * Crop + hstack planning for [VideoEditCore].
 * Media3 Crop uses NDC [-1, 1]. Left half keeps x in [-1, 0]; right half [0, 1].
 * After crop, both sides scale to a shared height; output width is the sum.
 */
object VideoEditLayout {
    data class CropNdC(
        val left: Float,
        val right: Float,
        val bottom: Float,
        val top: Float,
    )

    data class OverlayPlace(
        val scaleX: Float,
        val scaleY: Float,
        val backgroundAnchorX: Float,
        val backgroundAnchorY: Float,
    )

    data class SideBySidePlan(
        val leftCrop: CropNdC,
        val rightCrop: CropNdC,
        val commonHeight: Int,
        val leftOutWidth: Int,
        val rightOutWidth: Int,
        val outputWidth: Int,
        val outputHeight: Int,
        val durationUs: Long,
        val leftOverlay: OverlayPlace,
        val rightOverlay: OverlayPlace,
        val audioFrom: String,
        val graph: ExportGraph,
    )

    data class ExportGraph(
        val leftEffects: List<String>,
        val rightEffects: List<String>,
        val compositor: String,
    )

    val LEFT_HALF = CropNdC(left = -1f, right = 0f, bottom = -1f, top = 1f)
    val RIGHT_HALF = CropNdC(left = 0f, right = 1f, bottom = -1f, top = 1f)

    fun sideBySide(
        leftWidth: Int,
        leftHeight: Int,
        leftDurationUs: Long,
        rightWidth: Int,
        rightHeight: Int,
        rightDurationUs: Long,
        leftHasAudio: Boolean,
    ): SideBySidePlan {
        require(leftWidth > 0 && leftHeight > 0) { "left video size" }
        require(rightWidth > 0 && rightHeight > 0) { "right video size" }
        val commonHeight = minOf(leftHeight, rightHeight).coerceAtLeast(2)
        val leftOutWidth = evenRounded((leftWidth / 2.0) * (commonHeight.toDouble() / leftHeight))
        val rightOutWidth = evenRounded((rightWidth / 2.0) * (commonHeight.toDouble() / rightHeight))
        val outputWidth = (leftOutWidth + rightOutWidth).coerceAtLeast(2)
        val durationUs = minOf(leftDurationUs, rightDurationUs).coerceAtLeast(1L)
        val leftScaleX = leftOutWidth.toFloat() / outputWidth.toFloat()
        val rightScaleX = rightOutWidth.toFloat() / outputWidth.toFloat()
        return SideBySidePlan(
            leftCrop = LEFT_HALF,
            rightCrop = RIGHT_HALF,
            commonHeight = commonHeight,
            leftOutWidth = leftOutWidth,
            rightOutWidth = rightOutWidth,
            outputWidth = outputWidth,
            outputHeight = commonHeight,
            durationUs = durationUs,
            leftOverlay = OverlayPlace(
                scaleX = leftScaleX,
                scaleY = 1f,
                backgroundAnchorX = -1f + leftScaleX,
                backgroundAnchorY = 0f,
            ),
            rightOverlay = OverlayPlace(
                scaleX = rightScaleX,
                scaleY = 1f,
                backgroundAnchorX = 1f - rightScaleX,
                backgroundAnchorY = 0f,
            ),
            audioFrom = if (leftHasAudio) "left" else "none",
            graph = ExportGraph(
                leftEffects = listOf(
                    "Crop(${LEFT_HALF.left},${LEFT_HALF.right},${LEFT_HALF.bottom},${LEFT_HALF.top})",
                    "Presentation.height=$commonHeight",
                ),
                rightEffects = listOf(
                    "Crop(${RIGHT_HALF.left},${RIGHT_HALF.right},${RIGHT_HALF.bottom},${RIGHT_HALF.top})",
                    "Presentation.height=$commonHeight",
                ),
                compositor = "multiple-input",
            ),
        )
    }

    data class OutputMeta(
        val width: Int,
        val height: Int,
        val durationMs: Long,
    )

    data class ClipMeta(
        val width: Int,
        val height: Int,
        val durationUs: Long,
        val hasAudio: Boolean,
    )

    fun outputMeta(
        op: String,
        clips: List<ClipMeta>,
        startMs: Long?,
        endMs: Long?,
    ): OutputMeta {
        require(clips.isNotEmpty()) { "clips" }
        return when (op) {
            "sideBySide" -> {
                require(clips.size >= 2) { "sideBySide clips" }
                val plan = sideBySide(
                    clips[0].width,
                    clips[0].height,
                    clips[0].durationUs,
                    clips[1].width,
                    clips[1].height,
                    clips[1].durationUs,
                    clips[0].hasAudio,
                )
                OutputMeta(plan.outputWidth, plan.outputHeight, plan.durationUs / 1000L)
            }
            "trim" -> {
                val start = startMs ?: 0L
                val end = endMs ?: (clips[0].durationUs / 1000L)
                OutputMeta(
                    clips[0].width,
                    clips[0].height,
                    (end - start).coerceAtLeast(0L),
                )
            }
            "concat" -> {
                require(clips.size >= 2) { "concat clips" }
                OutputMeta(
                    clips[0].width,
                    clips[0].height,
                    (clips[0].durationUs + clips[1].durationUs) / 1000L,
                )
            }
            else -> throw IllegalArgumentException(op)
        }
    }

    fun displaySize(width: Int, height: Int, rotationDegrees: Int): Pair<Int, Int> {
        val quarter = ((rotationDegrees % 360) + 360) % 360
        return if (quarter == 90 || quarter == 270) height to width else width to height
    }

    private fun evenRounded(value: Double): Int {
        val n = kotlin.math.round(value).toInt().coerceAtLeast(2)
        return if (n % 2 == 0) n else n + 1
    }
}
