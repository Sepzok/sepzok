package app.sepzok.runtime.image

class ImageOnDeviceException(
    val status: Int,
    message: String,
    val code: String? = null,
    val detail: String? = null,
) : Exception(message)
