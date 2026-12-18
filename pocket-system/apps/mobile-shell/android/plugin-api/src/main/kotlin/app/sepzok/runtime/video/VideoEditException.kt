package app.sepzok.runtime.video

class VideoEditException(
    val status: Int,
    message: String,
    val code: String,
    val detail: String? = null,
) : Exception(message)
