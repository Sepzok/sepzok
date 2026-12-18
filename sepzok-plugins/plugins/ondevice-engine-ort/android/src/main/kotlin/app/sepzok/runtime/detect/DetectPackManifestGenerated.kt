package app.sepzok.runtime.detect

/** Generated from the detect engine plugin. Do not edit. */
internal object DetectPackManifestGenerated {
    const val ZOO_TAG = "4.10.0"

    val ENTRIES: List<DetectPackManifest.Entry> = listOf(
        DetectPackManifest.Entry(
            id = "detect-ondevice-face",
            kind = "face",
            minAvailMb = 80L,
            files = listOf(
                DetectPackManifest.FileEntry(
                    path = "face_detection_yunet_2023mar.onnx",
                    sha256 = "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
                    sizeBytes = 232_589L,
                    modelDir = "face_detection_yunet",
                ),
            ),
        ),
        DetectPackManifest.Entry(
            id = "detect-ondevice-object",
            kind = "object",
            minAvailMb = 80L,
            files = listOf(
                DetectPackManifest.FileEntry(
                    path = "object_detection_nanodet_2022nov.onnx",
                    sha256 = "4b82da9944b88577175ee23a459dce2e26e6e4be573def65b1055dc2d9720186",
                    sizeBytes = 3_800_954L,
                    modelDir = "object_detection_nanodet",
                ),
            ),
        ),
    )
}
