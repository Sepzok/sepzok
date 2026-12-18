package app.sepzok.runtime.ocr

/** Generated from the OCR engine plugin. Do not edit. */
internal object OcrPackManifestGenerated {
    const val PINNED = "v3.4.0"

    val ENTRIES: List<OcrPackManifest.Entry> = listOf(
        OcrPackManifest.Entry(
            id = "ocr-ondevice-zh",
            minAvailMb = 200L,
            files = listOf(
                OcrPackManifest.FileEntry(
                    path = "ch_PP-OCRv4_det_infer.onnx",
                    role = "det",
                    sha256 = "d2a7720d45a54257208b1e13e36a8479894cb74155a5efe29462512d42f49da9",
                    sizeBytes = 4_745_517L,
                    sourcePath = "onnx/PP-OCRv4/det/ch_PP-OCRv4_det_infer.onnx",
                ),
                OcrPackManifest.FileEntry(
                    path = "ch_PP-OCRv4_rec_infer.onnx",
                    role = "rec",
                    sha256 = "48fc40f24f6d2a207a2b1091d3437eb3cc3eb6b676dc3ef9c37384005483683b",
                    sizeBytes = 10_857_958L,
                    sourcePath = "onnx/PP-OCRv4/rec/ch_PP-OCRv4_rec_infer.onnx",
                ),
                OcrPackManifest.FileEntry(
                    path = "ch_ppocr_mobile_v2.0_cls_infer.onnx",
                    role = "cls",
                    sha256 = "e47acedf663230f8863ff1ab0e64dd2d82b838fceb5957146dab185a89d6215c",
                    sizeBytes = 585_532L,
                    sourcePath = "onnx/PP-OCRv4/cls/ch_ppocr_mobile_v2.0_cls_infer.onnx",
                ),
                OcrPackManifest.FileEntry(
                    path = "ppocr_keys_v1.txt",
                    role = "keys",
                    sha256 = "28b2362ad4ab2dc38769aa72feb535e3a9ddb3fd2a7585a05920e6393b1dc7f7",
                    sizeBytes = 26_249L,
                    sourcePath = "paddle/PP-OCRv4/rec/ch_PP-OCRv4_rec_infer/ppocr_keys_v1.txt",
                ),
            ),
        ),
    )
}
