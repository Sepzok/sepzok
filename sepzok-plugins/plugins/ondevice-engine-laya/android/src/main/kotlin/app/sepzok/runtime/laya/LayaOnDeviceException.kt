package app.sepzok.runtime.laya

class LayaOnDeviceException(
    val status: Int,
    message: String,
    val code: String? = null,
    val detail: String? = null,
) : Exception(message)
