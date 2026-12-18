package app.sepzok.plugin

/** The motion plugin clears the sensor listener when the page activity goes away. */
object MotionRelease {
    var release: (() -> Unit)? = null

    fun resetForTests() {
        release = null
    }
}
