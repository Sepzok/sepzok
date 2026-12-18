package app.sepzok.runtime.speech

class SpeechOnDeviceException(
    val status: Int,
    message: String,
    val code: String? = null,
    val detail: String? = null,
) : Exception(message)
