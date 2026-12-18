package app.sepzok.runtime.lan

import okhttp3.Request
import java.net.InetSocketAddress
import java.net.ServerSocket

/**
 * Light-app room sockets accept only the installed host origins.
 * OkHttp and the iOS URLSession client do not send a browser Origin unless we set one.
 * iOS must send [IOS_HOST]. A missing or lookalike Origin is rejected.
 */
object LanSocketOrigin {
    const val ANDROID_HOST = "https://appassets.androidplatform.net"
    const val IOS_HOST = "https://appassets.sepzok.runtime"

    fun accepts(origin: String?): Boolean {
        val value = origin?.trim().orEmpty()
        return value == ANDROID_HOST || value == IOS_HOST
    }

    fun headerValue(headers: String): String? {
        val line =
            headers.lineSequence().firstOrNull { it.startsWith("Origin:", ignoreCase = true) }
                ?: return null
        return line.substringAfter(':').trim()
    }

    fun guestRequest(url: String): Request =
        Request.Builder().url(url).header("Origin", ANDROID_HOST).build()
}

object LanSocketBind {
    /** Bind one address. Port 0 picks a free port. Does not listen on every interface. */
    fun open(host: String): ServerSocket {
        val socket = ServerSocket()
        socket.reuseAddress = true
        socket.bind(InetSocketAddress(host, 0))
        return socket
    }
}
