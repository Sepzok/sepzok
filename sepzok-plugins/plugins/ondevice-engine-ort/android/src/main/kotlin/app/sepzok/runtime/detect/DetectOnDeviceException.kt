package app.sepzok.runtime.detect

class DetectOnDeviceException(
    val status: Int,
    message: String,
    val code: String? = null,
    val detail: String? = null,
) : Exception(message)
