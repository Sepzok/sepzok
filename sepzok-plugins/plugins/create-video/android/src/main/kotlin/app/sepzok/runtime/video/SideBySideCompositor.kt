package app.sepzok.runtime.video

import androidx.media3.common.OverlaySettings
import androidx.media3.common.VideoCompositorSettings
import androidx.media3.common.util.Size
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.StaticOverlaySettings

@UnstableApi
class SideBySideCompositor(
    private val plan: VideoEditLayout.SideBySidePlan,
) : VideoCompositorSettings {
    override fun getOutputSize(inputSizes: List<Size>): Size {
        return Size(plan.outputWidth, plan.outputHeight)
    }

    override fun getOverlaySettings(inputId: Int, presentationTimeUs: Long): OverlaySettings {
        val place = if (inputId == 0) plan.leftOverlay else plan.rightOverlay
        return StaticOverlaySettings.Builder()
            .setScale(place.scaleX, place.scaleY)
            .setOverlayFrameAnchor(0f, 0f)
            .setBackgroundFrameAnchor(place.backgroundAnchorX, place.backgroundAnchorY)
            .build()
    }
}
