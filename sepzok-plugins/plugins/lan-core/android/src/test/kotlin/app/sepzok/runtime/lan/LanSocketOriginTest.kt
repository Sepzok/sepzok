package app.sepzok.runtime.lan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets

class LanSocketOriginTest {
    @Test
    fun acceptsOnlyTheInstalledHostOrigins() {
        assertTrue(LanSocketOrigin.accepts(LanSocketOrigin.ANDROID_HOST))
        assertTrue(LanSocketOrigin.accepts(LanSocketOrigin.IOS_HOST))
        assertFalse(LanSocketOrigin.accepts(null))
        assertFalse(LanSocketOrigin.accepts(""))
        assertFalse(LanSocketOrigin.accepts("https://evil.example"))
        assertFalse(LanSocketOrigin.accepts("https://appassets.androidplatform.net.evil"))
        assertFalse(LanSocketOrigin.accepts("http://appassets.androidplatform.net"))
    }

    @Test
    fun androidGuestSendsTheAndroidOrigin() {
        val request = LanSocketOrigin.guestRequest("ws://192.168.1.8:9/")
        assertEquals(LanSocketOrigin.ANDROID_HOST, request.header("Origin"))
    }

    @Test
    fun bindListensOnTheRequestedAddress() {
        val socket = LanSocketBind.open("127.0.0.1")
        try {
            assertEquals("127.0.0.1", socket.inetAddress.hostAddress)
            assertFalse(socket.inetAddress.isAnyLocalAddress)
            assertTrue(socket.localPort > 0)
        } finally {
            socket.close()
        }
    }

    @Test
    fun handshakeRejectsAMissingOrLookalikeOrigin() {
        assertTrue(statusLine(null).contains("403"))
        assertTrue(statusLine("https://appassets.androidplatform.net.evil").contains("403"))
        assertTrue(statusLine(LanSocketOrigin.ANDROID_HOST).contains("101"))
        assertTrue(statusLine(LanSocketOrigin.IOS_HOST).contains("101"))
    }

    private fun statusLine(origin: String?): String {
        val server = LanSocketBind.open("127.0.0.1")
        server.soTimeout = 2000
        val client = Socket()
        try {
            client.connect(InetSocketAddress("127.0.0.1", server.localPort), 2000)
            client.soTimeout = 2000
            val accepted = server.accept()
            val worker =
                Thread {
                    LanCore.WsConnection.handshake(accepted)
                }
            worker.start()
            val originLine = if (origin == null) "" else "Origin: $origin\r\n"
            val request =
                "GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n$originLine" +
                    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n"
            client.getOutputStream().write(request.toByteArray(StandardCharsets.US_ASCII))
            client.getOutputStream().flush()
            val line =
                BufferedReader(InputStreamReader(client.getInputStream(), StandardCharsets.US_ASCII))
                    .readLine()
                    .orEmpty()
            worker.join(2000)
            accepted.close()
            return line
        } finally {
            client.close()
            server.close()
        }
    }
}
