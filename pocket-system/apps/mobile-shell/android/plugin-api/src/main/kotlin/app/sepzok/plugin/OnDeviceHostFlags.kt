package app.sepzok.plugin

import okhttp3.Interceptor

/**
 * Values the application sets during startup.
 * Pack code reads them when a download or share import runs, after startup.
 */
object OnDeviceHostFlags {
    @Volatile var player: Boolean = false
    @Volatile var debug: Boolean = false
    @Volatile var hostCertSha256: String = ""
    @Volatile var profileId: String = ""
}

object OnDeviceHttp {
    @Volatile var interceptor: Interceptor? = null
}
