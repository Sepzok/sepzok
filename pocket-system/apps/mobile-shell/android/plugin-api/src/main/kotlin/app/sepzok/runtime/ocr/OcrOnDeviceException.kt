package app.sepzok.runtime.ocr

class OcrOnDeviceException(
    val status: Int,
    message: String,
    val code: String? = null,
    val detail: String? = null,
) : Exception(message)
