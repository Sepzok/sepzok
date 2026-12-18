package app.sepzok.runtime.lan

import android.content.Context
import android.util.Base64
import android.util.Log
import app.sepzok.plugin.OnDeviceHttp
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.IOException
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** One IPv4 row for unit tests / [LanCore.pickLanIpv4] (package-level for JVM visibility). */
data class LanCandidate(
    val name: String,
    val host: String,
    val up: Boolean = true,
    val loopback: Boolean = false,
    val pointToPoint: Boolean = false,
)

/**
 * Host-relayed LAN room: one device listens (WebSocket), peers join with joinPayload.
 * Events are pushed to the SPA via [onEvent].
 */
class LanCore(
    @Suppress("UNUSED_PARAMETER") context: Context,
    private val onEvent: (JSONObject) -> Unit,
) {
    private val lock = Any()
    private val rng = SecureRandom()
    private val executor = Executors.newCachedThreadPool()
    private val httpClient =
        OkHttpClient.Builder()
            .addInterceptor(OnDeviceHttp.interceptor ?: throw IllegalStateException("网络审计未接入"))
            .connectTimeout(8, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .writeTimeout(8, TimeUnit.SECONDS)
            .build()

    private var session: Session? = null

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) {
                    JSONObject()
                } else {
                    JSONObject(bodyJson)
                }
            when (method) {
                "available" -> ok(JSONObject().put("available", true))
                "createRoom" -> ok(createRoom(body))
                "joinRoom" -> ok(joinRoom(body))
                "getRoom" -> ok(JSONObject().put("room", getRoom(body) ?: JSONObject.NULL))
                "send" -> {
                    send(body)
                    ok(JSONObject().put("ok", true))
                }
                "leave" -> {
                    leave(body.optString("appId"))
                    ok(JSONObject().put("ok", true))
                }
                "closeRoom" -> {
                    closeRoom(body.optString("appId"))
                    ok(JSONObject().put("ok", true))
                }
                else -> err(400, "未知局域网方法：$method")
            }
        } catch (e: LanException) {
            err(e.status, e.message ?: "局域网联机失败")
        } catch (e: Throwable) {
            Log.e(TAG, "lanRpc failed", e)
            err(500, "局域网联机异常，请稍后再试")
        }
    }

    fun shutdown() {
        synchronized(lock) {
            session?.closeAll("host_shutdown")
            session = null
        }
    }

    private fun createRoom(body: JSONObject): JSONObject {
        val appId = body.optString("appId").trim()
        if (appId.isEmpty()) throw LanException(400, "缺少 appId")
        var maxPeers = body.optInt("maxPeers", DEFAULT_MAX_PEERS)
        if (maxPeers < 2 || maxPeers > HARD_MAX_PEERS) {
            throw LanException(400, "maxPeers 须为 2–$HARD_MAX_PEERS")
        }
        val lanIp =
            detectLanIpv4()
                ?: throw LanException(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")

        synchronized(lock) {
            if (session != null) {
                throw LanException(409, "已在房间中，请先 leave")
            }
            val roomId = randomId(8)
            val roomCode = roomId.take(6).uppercase()
            val token = randomId(16)
            val hostPeerId = "h-" + randomId(6)
            val server =
                try {
                    LanSocketBind.open(lanIp)
                } catch (_: Exception) {
                    throw LanException(503, "无法在局域网地址上监听")
                }
            val port = server.localPort
            val joinPayload =
                JSONObject()
                    .put("v", 1)
                    .put("host", lanIp)
                    .put("port", port)
                    .put("roomId", roomId)
                    .put("appId", appId)
                    .put("token", token)
            val joinText = encodeJoinText(joinPayload)
            val sess =
                Session(
                    role = Role.HOST,
                    appId = appId,
                    roomId = roomId,
                    roomCode = roomCode,
                    token = token,
                    selfPeerId = hostPeerId,
                    maxPeers = maxPeers,
                    joinPayload = joinPayload,
                    joinText = joinText,
                    serverSocket = server,
                )
            sess.peers[hostPeerId] = Peer(hostPeerId, Role.HOST, null, null)
            session = sess
            executor.execute { acceptLoop(sess) }
            return roomResult(sess)
        }
    }

    private fun joinRoom(body: JSONObject): JSONObject {
        val appId = body.optString("appId").trim()
        if (appId.isEmpty()) throw LanException(400, "缺少 appId")
        val payload =
            body.optJSONObject("joinPayload")
                ?: throw LanException(400, "缺少 joinPayload")
        if (payload.optInt("v") != 1) throw LanException(400, "不支持的 joinPayload 版本")
        val host = payload.optString("host").trim()
        val port = payload.optInt("port")
        val roomId = payload.optString("roomId").trim()
        val payloadAppId = payload.optString("appId").trim()
        val token = payload.optString("token").trim()
        if (host.isEmpty() || port <= 0 || roomId.isEmpty() || token.isEmpty()) {
            throw LanException(400, "joinPayload 字段不完整")
        }
        if (payloadAppId != appId) {
            throw LanException(403, "只能加入同一轻应用创建的房间（appId 不匹配）")
        }

        synchronized(lock) {
            if (session != null) throw LanException(409, "已在房间中，请先 leave")
        }

        val latch = CountDownLatch(1)
        val errorBox = arrayOfNulls<String>(1)
        val welcomeBox = arrayOfNulls<JSONObject>(1)
        val selfPeerBox = arrayOfNulls<String>(1)

        val url = "ws://$host:$port/"
        val request = LanSocketOrigin.guestRequest(url)
        val listener =
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    val hello =
                        JSONObject()
                            .put("type", "hello")
                            .put("appId", appId)
                            .put("roomId", roomId)
                            .put("token", token)
                    webSocket.send(hello.toString())
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    handleGuestMessage(
                        webSocket,
                        text,
                        latch,
                        errorBox,
                        welcomeBox,
                        selfPeerBox,
                    )
                }

                override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
                    onMessage(webSocket, bytes.utf8())
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    errorBox[0] = t.message ?: "连接房间失败"
                    latch.countDown()
                }

                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    webSocket.close(code, reason)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    val appId =
                        synchronized(lock) {
                            val sess = session
                            if (sess?.clientSocket === webSocket) {
                                session = null
                                sess.appId
                            } else {
                                null
                            }
                        }
                    if (appId != null) {
                        emit(
                            JSONObject()
                                .put("event", "roomClosed")
                                .put("appId", appId)
                                .put("payload", JSONObject().put("reason", reason)),
                        )
                    }
                }
            }

        val ws = httpClient.newWebSocket(request, listener)
        val ok = latch.await(12, TimeUnit.SECONDS)
        if (!ok) {
            ws.cancel()
            throw LanException(504, "加入房间超时")
        }
        val errMsg = errorBox[0]
        if (errMsg != null) {
            ws.cancel()
            throw LanException(502, errMsg)
        }
        val welcome = welcomeBox[0] ?: throw LanException(502, "未收到 welcome")
        val selfPeerId = selfPeerBox[0] ?: welcome.optString("peerId")
        val peersArr = welcome.optJSONArray("peers") ?: JSONArray()
        val roomCode = roomId.take(6).uppercase()

        synchronized(lock) {
            val sess =
                Session(
                    role = Role.GUEST,
                    appId = appId,
                    roomId = roomId,
                    roomCode = roomCode,
                    token = token,
                    selfPeerId = selfPeerId,
                    maxPeers = HARD_MAX_PEERS,
                    joinPayload = payload,
                    joinText = encodeJoinText(payload),
                    clientSocket = ws,
                )
            for (i in 0 until peersArr.length()) {
                val p = peersArr.optJSONObject(i) ?: continue
                val id = p.optString("peerId")
                val role = if (p.optString("role") == "host") Role.HOST else Role.GUEST
                if (id.isNotEmpty()) sess.peers[id] = Peer(id, role, null, null)
            }
            session = sess
            return roomResult(sess)
        }
    }

    private fun handleGuestMessage(
        webSocket: WebSocket,
        text: String,
        latch: CountDownLatch,
        errorBox: Array<String?>,
        welcomeBox: Array<JSONObject?>,
        selfPeerBox: Array<String?>,
    ) {
        val msg =
            try {
                JSONObject(text)
            } catch (_: Exception) {
                return
            }
        when (msg.optString("type")) {
            "welcome" -> {
                welcomeBox[0] = msg
                selfPeerBox[0] = msg.optString("peerId")
                latch.countDown()
            }
            "error" -> {
                errorBox[0] = msg.optString("message", "房间拒绝连接")
                latch.countDown()
            }
            "peerJoined" -> {
                val peer = msg.optJSONObject("peer") ?: return
                val id = peer.optString("peerId")
                if (id.isEmpty()) return
                synchronized(lock) {
                    session?.peers?.put(id, Peer(id, Role.GUEST, null, null))
                }
                emit(JSONObject().put("event", "peerJoined").put("payload", peer))
            }
            "peerLeft" -> {
                val id = msg.optString("peerId")
                synchronized(lock) { session?.peers?.remove(id) }
                emit(
                    JSONObject()
                        .put("event", "peerLeft")
                        .put("payload", JSONObject().put("peerId", id)),
                )
            }
            "message" -> {
                emit(
                    JSONObject()
                        .put("event", "message")
                        .put(
                            "payload",
                            JSONObject()
                                .put("from", msg.optString("from"))
                                .put("to", msg.optString("to"))
                                .put("data", msg.opt("data")),
                        ),
                )
            }
            "roomClosed" -> {
                val appId =
                    synchronized(lock) {
                        val sess = session
                        if (sess?.clientSocket === webSocket) {
                            session = null
                            sess.appId
                        } else {
                            sess?.appId
                        }
                    }
                emit(
                    JSONObject()
                        .put("event", "roomClosed")
                        .put("appId", appId ?: JSONObject.NULL)
                        .put("payload", JSONObject().put("reason", msg.optString("reason", "closed"))),
                )
            }
            else -> Unit
        }
    }

    private fun getRoom(body: JSONObject): JSONObject? {
        val appId = body.optString("appId").trim()
        synchronized(lock) {
            val sess = session ?: return null
            if (appId.isNotEmpty() && sess.appId != appId) return null
            return roomInfo(sess)
        }
    }

    private fun send(body: JSONObject) {
        val appId = body.optString("appId").trim()
        val to = body.optString("to").trim()
        val dataJson = body.optString("dataJson")
        if (to.isEmpty()) throw LanException(400, "缺少 to")
        if (dataJson.toByteArray(StandardCharsets.UTF_8).size > MAX_MESSAGE_BYTES) {
            throw LanException(413, "单条消息超过 ${MAX_MESSAGE_BYTES} 字节上限")
        }
        val data =
            try {
                org.json.JSONTokener(dataJson).nextValue()
            } catch (_: Exception) {
                throw LanException(400, "dataJson 不是合法 JSON")
            }

        synchronized(lock) {
            val sess = session ?: throw LanException(404, "不在房间中")
            if (sess.appId != appId) throw LanException(403, "appId 不匹配")
            val wire =
                JSONObject()
                    .put("type", "message")
                    .put("from", sess.selfPeerId)
                    .put("to", to)
                    .put("data", data)
            when (sess.role) {
                Role.HOST -> relayFromHost(sess, sess.selfPeerId, to, data, wire)
                Role.GUEST -> {
                    val ws = sess.clientSocket ?: throw LanException(503, "未连接房间")
                    if (!ws.send(wire.toString())) {
                        throw LanException(502, "发送失败")
                    }
                }
            }
        }
    }

    private fun leave(appId: String) {
        synchronized(lock) {
            val sess = session ?: return
            if (appId.isNotEmpty() && sess.appId != appId) return
            when (sess.role) {
                Role.HOST -> closeRoomLocked(sess, "host_left")
                Role.GUEST -> {
                    sess.clientSocket?.close(1000, "leave")
                    session = null
                }
            }
        }
    }

    private fun closeRoom(appId: String) {
        synchronized(lock) {
            val sess = session ?: return
            if (appId.isNotEmpty() && sess.appId != appId) {
                throw LanException(403, "appId 不匹配")
            }
            if (sess.role != Role.HOST) {
                throw LanException(403, "仅房主可 closeRoom")
            }
            closeRoomLocked(sess, "host_closed")
        }
    }

    private fun closeRoomLocked(sess: Session, reason: String) {
        val closed =
            JSONObject()
                .put("type", "roomClosed")
                .put("reason", reason)
        for (peer in sess.peers.values) {
            peer.wsConn?.sendText(closed.toString())
            peer.wsConn?.close()
        }
        sess.serverSocket?.closeQuietly()
        sess.clientSocket?.close(1000, reason)
        val appId = sess.appId
        session = null
        emit(
            JSONObject()
                .put("event", "roomClosed")
                .put("appId", appId)
                .put("payload", JSONObject().put("reason", reason)),
        )
    }

    private fun acceptLoop(sess: Session) {
        val server = sess.serverSocket ?: return
        try {
            while (!server.isClosed && session === sess) {
                val socket =
                    try {
                        server.accept()
                    } catch (_: IOException) {
                        break
                    }
                executor.execute { handleHostClient(sess, socket) }
            }
        } catch (e: Throwable) {
            Log.e(TAG, "acceptLoop failed", e)
        } finally {
            server.closeQuietly()
        }
    }

    private fun handleHostClient(sess: Session, socket: Socket) {
        var conn: WsConnection? = null
        try {
            conn = WsConnection.handshake(socket) ?: run {
                socket.closeQuietly()
                return
            }
            // Wait for hello
            val first = conn.readTextFrame(15_000) ?: throw IOException("no hello")
            val hello = JSONObject(first)
            if (hello.optString("type") != "hello") throw IOException("expected hello")
            if (hello.optString("appId") != sess.appId) {
                conn.sendText(
                    JSONObject().put("type", "error").put("message", "appId 不匹配").toString(),
                )
                conn.close()
                return
            }
            if (hello.optString("roomId") != sess.roomId || hello.optString("token") != sess.token) {
                conn.sendText(
                    JSONObject().put("type", "error").put("message", "房间令牌无效").toString(),
                )
                conn.close()
                return
            }

            val peerId: String
            synchronized(lock) {
                if (session !== sess) {
                    conn.sendText(
                        JSONObject().put("type", "error").put("message", "房间已关闭").toString(),
                    )
                    conn.close()
                    return
                }
                if (sess.peers.size >= sess.maxPeers) {
                    conn.sendText(
                        JSONObject().put("type", "error").put("message", "房间已满").toString(),
                    )
                    conn.close()
                    return
                }
                peerId = "g-" + randomId(6)
                sess.peers[peerId] = Peer(peerId, Role.GUEST, conn, null)
            }

            val peersJson = JSONArray()
            synchronized(lock) {
                for (p in sess.peers.values) {
                    peersJson.put(
                        JSONObject().put("peerId", p.peerId).put("role", p.role.wire),
                    )
                }
            }
            conn.sendText(
                JSONObject()
                    .put("type", "welcome")
                    .put("peerId", peerId)
                    .put("peers", peersJson)
                    .toString(),
            )

            val joinedPeer =
                JSONObject().put("peerId", peerId).put("role", Role.GUEST.wire)
            broadcast(sess, JSONObject().put("type", "peerJoined").put("peer", joinedPeer), exclude = peerId)
            emit(JSONObject().put("event", "peerJoined").put("payload", joinedPeer))

            while (true) {
                val text = conn.readTextFrame(0) ?: break
                val msg =
                    try {
                        JSONObject(text)
                    } catch (_: Exception) {
                        continue
                    }
                if (msg.optString("type") != "message") continue
                val dataJson = msg.opt("data")
                val encoded = dataJson?.toString() ?: "null"
                if (encoded.toByteArray(StandardCharsets.UTF_8).size > MAX_MESSAGE_BYTES) {
                    continue
                }
                val to = msg.optString("to", "*")
                val wire =
                    JSONObject()
                        .put("type", "message")
                        .put("from", peerId)
                        .put("to", to)
                        .put("data", dataJson)
                val alive =
                    synchronized(lock) {
                        if (session !== sess) {
                            false
                        } else {
                            relayFromHost(sess, peerId, to, dataJson, wire)
                            true
                        }
                    }
                if (!alive) break
            }
        } catch (e: Throwable) {
            Log.d(TAG, "host client ended: ${e.message}")
        } finally {
            val closedPeerId =
                synchronized(lock) {
                    val id =
                        sess.peers.entries
                            .firstOrNull { it.value.wsConn === conn }
                            ?.key
                    if (id != null) {
                        sess.peers.remove(id)
                    }
                    id
                }
            conn?.close()
            socket.closeQuietly()
            if (closedPeerId != null && session === sess) {
                broadcast(
                    sess,
                    JSONObject().put("type", "peerLeft").put("peerId", closedPeerId),
                    exclude = closedPeerId,
                )
                emit(
                    JSONObject()
                        .put("event", "peerLeft")
                        .put("payload", JSONObject().put("peerId", closedPeerId)),
                )
            }
        }
    }

    private fun relayFromHost(
        sess: Session,
        from: String,
        to: String,
        data: Any?,
        wire: JSONObject,
    ) {
        // Deliver to local host app when addressed (do not echo sender's own broadcast).
        val deliverLocal =
            (to == sess.selfPeerId) || (to == "*" && from != sess.selfPeerId)
        if (deliverLocal) {
            emit(
                JSONObject()
                    .put("event", "message")
                    .put(
                        "payload",
                        JSONObject()
                            .put("from", from)
                            .put("to", to)
                            .put("data", data),
                    ),
            )
        }
        for (peer in sess.peers.values) {
            if (peer.role == Role.HOST) continue
            if (to != "*" && peer.peerId != to) continue
            if (peer.peerId == from) continue
            peer.wsConn?.sendText(wire.toString())
        }
    }

    private fun broadcast(sess: Session, msg: JSONObject, exclude: String?) {
        val text = msg.toString()
        for (peer in sess.peers.values) {
            if (peer.peerId == exclude) continue
            peer.wsConn?.sendText(text)
        }
    }

    private fun roomResult(sess: Session): JSONObject {
        return JSONObject()
            .put("roomId", sess.roomId)
            .put("roomCode", sess.roomCode)
            .put("joinPayload", sess.joinPayload)
            .put("joinText", sess.joinText)
            .put("peerId", sess.selfPeerId)
            .put("peers", peersArray(sess))
    }

    private fun roomInfo(sess: Session): JSONObject {
        return JSONObject()
            .put("roomId", sess.roomId)
            .put("roomCode", sess.roomCode)
            .put("role", sess.role.wire)
            .put("peerId", sess.selfPeerId)
            .put("peers", peersArray(sess))
    }

    private fun peersArray(sess: Session): JSONArray {
        val arr = JSONArray()
        for (p in sess.peers.values) {
            arr.put(JSONObject().put("peerId", p.peerId).put("role", p.role.wire))
        }
        return arr
    }

    private fun emit(event: JSONObject) {
        try {
            val appId = synchronized(lock) { session?.appId }
            if (appId != null && !event.has("appId")) {
                event.put("appId", appId)
            }
            onEvent(event)
        } catch (e: Throwable) {
            Log.e(TAG, "onEvent failed", e)
        }
    }

    private fun ok(body: JSONObject): String =
        JSONObject().put("ok", true).put("status", 200).put("body", body).toString()

    private fun err(status: Int, message: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()

    private fun randomId(bytes: Int): String {
        val buf = ByteArray(bytes)
        rng.nextBytes(buf)
        return buf.joinToString("") { "%02x".format(it) }
    }

    private enum class Role(val wire: String) {
        HOST("host"),
        GUEST("guest"),
    }

    private data class Peer(
        val peerId: String,
        val role: Role,
        val wsConn: WsConnection?,
        val clientWs: WebSocket?,
    )

    private class Session(
        val role: Role,
        val appId: String,
        val roomId: String,
        val roomCode: String,
        val token: String,
        val selfPeerId: String,
        val maxPeers: Int,
        val joinPayload: JSONObject,
        val joinText: String,
        val serverSocket: ServerSocket? = null,
        var clientSocket: WebSocket? = null,
        val peers: ConcurrentHashMap<String, Peer> = ConcurrentHashMap(),
        val closed: AtomicBoolean = AtomicBoolean(false),
    ) {
        fun closeAll(reason: String) {
            if (!closed.compareAndSet(false, true)) return
            serverSocket?.closeQuietly()
            clientSocket?.cancel()
            for (p in peers.values) {
                p.wsConn?.close()
            }
            peers.clear()
        }
    }

    private class LanException(val status: Int, message: String) : Exception(message)

    companion object {
        private const val TAG = "PocketLan"
        private const val DEFAULT_MAX_PEERS = 8
        private const val HARD_MAX_PEERS = 16
        private const val MAX_MESSAGE_BYTES = 64 * 1024
        private const val WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

        /**
         * Prefer Wi‑Fi / Ethernet RFC1918; skip VPN PTP and 198.18 CGNAT
         * (same contract as Mac [LanAddress]).
         */
        fun pickLanIpv4(from: List<LanCandidate>): String? {
            val usable =
                from.filter { c ->
                    c.up &&
                        !c.loopback &&
                        !c.pointToPoint &&
                        isAdvertisable(c.host)
                }
            if (usable.isEmpty()) return null
            return usable
                .sortedWith(
                    compareByDescending<LanCandidate> { score(it) }
                        .thenBy { it.name },
                )
                .first()
                .host
        }

        fun isCurrentLocalHost(host: String): Boolean {
            val h = host.trim()
            if (h.isEmpty()) return false
            if (h == "127.0.0.1") return true
            return listLanCandidates().any { c ->
                c.up &&
                    !c.loopback &&
                    !c.pointToPoint &&
                    c.host == h &&
                    isAdvertisable(c.host)
            }
        }

        fun detectLanIpv4(): String? {
            return try {
                pickLanIpv4(listLanCandidates())
            } catch (e: Throwable) {
                Log.w(TAG, "detectLanIpv4 failed", e)
                null
            }
        }

        private fun isAdvertisable(host: String): Boolean {
            if (host.startsWith("169.254.")) return false
            if (host == "127.0.0.1") return false
            if (host.startsWith("198.18.") || host.startsWith("198.19.")) return false
            return true
        }

        private fun score(c: LanCandidate): Int {
            var s = 0
            val n = c.name.lowercase()
            if (n.startsWith("wlan") ||
                n.startsWith("eth") ||
                n.startsWith("en") ||
                n.startsWith("ap")
            ) {
                s += 100
            }
            if (isRfc1918(c.host)) s += 50
            return s
        }

        private fun isRfc1918(host: String): Boolean {
            if (host.startsWith("10.")) return true
            if (host.startsWith("192.168.")) return true
            if (host.startsWith("172.")) {
                val parts = host.split('.')
                if (parts.size < 2) return false
                val second = parts[1].toIntOrNull() ?: return false
                return second in 16..31
            }
            return false
        }

        private fun listLanCandidates(): List<LanCandidate> {
            val out = ArrayList<LanCandidate>()
            val interfaces = Collections.list(NetworkInterface.getNetworkInterfaces())
            for (intf in interfaces) {
                val addrs = Collections.list(intf.inetAddresses)
                for (addr in addrs) {
                    if (addr !is Inet4Address) continue
                    val host = addr.hostAddress?.trim().orEmpty()
                    if (host.isEmpty()) continue
                    out.add(
                        LanCandidate(
                            name = intf.name ?: "",
                            host = host,
                            up = intf.isUp,
                            loopback = intf.isLoopback || addr.isLoopbackAddress,
                            pointToPoint = intf.isPointToPoint,
                        ),
                    )
                }
            }
            return out
        }

        fun encodeJoinText(payload: JSONObject): String {
            val json = payload.toString().toByteArray(StandardCharsets.UTF_8)
            val b64 =
                Base64.encodeToString(json, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            return "sepzap-lan:v1:$b64"
        }
    }

    /** Minimal RFC6455 server connection (text frames only). */
    internal class WsConnection(
        private val socket: Socket,
        private val input: DataInputStream,
        private val output: BufferedOutputStream,
    ) {
        fun sendText(text: String) {
            val payload = text.toByteArray(StandardCharsets.UTF_8)
            val len = payload.size
            val header =
                when {
                    len < 126 -> byteArrayOf(0x81.toByte(), len.toByte())
                    len <= 0xFFFF -> {
                        byteArrayOf(
                            0x81.toByte(),
                            126,
                            ((len shr 8) and 0xff).toByte(),
                            (len and 0xff).toByte(),
                        )
                    }
                    else -> throw IOException("frame too large")
                }
            synchronized(output) {
                output.write(header)
                output.write(payload)
                output.flush()
            }
        }

        /** @param timeoutMs 0 = blocking */
        fun readTextFrame(timeoutMs: Int): String? {
            if (timeoutMs > 0) socket.soTimeout = timeoutMs else socket.soTimeout = 0
            while (true) {
                val b0 = input.read()
                if (b0 < 0) return null
                val b1 = input.read()
                if (b1 < 0) return null
                val opcode = b0 and 0x0f
                val masked = (b1 and 0x80) != 0
                var payloadLen = (b1 and 0x7f).toLong()
                when (payloadLen) {
                    126L -> {
                        payloadLen = ((input.read() and 0xff) shl 8 or (input.read() and 0xff)).toLong()
                    }
                    127L -> {
                        val buf = ByteArray(8)
                        input.readFully(buf)
                        payloadLen = ByteBuffer.wrap(buf).long
                    }
                }
                if (payloadLen > MAX_MESSAGE_BYTES + 1024) throw IOException("payload too large")
                val mask = if (masked) ByteArray(4).also { input.readFully(it) } else null
                val payload = ByteArray(payloadLen.toInt())
                input.readFully(payload)
                if (mask != null) {
                    for (i in payload.indices) payload[i] = (payload[i].toInt() xor mask[i % 4].toInt()).toByte()
                }
                when (opcode) {
                    0x1 -> return String(payload, StandardCharsets.UTF_8)
                    0x8 -> return null
                    0x9 -> {
                        // pong
                        val hdr = byteArrayOf(0x8a.toByte(), payload.size.toByte())
                        synchronized(output) {
                            output.write(hdr)
                            output.write(payload)
                            output.flush()
                        }
                    }
                    0xA -> Unit
                    else -> Unit
                }
            }
        }

        fun close() {
            try {
                sendClose()
            } catch (_: Exception) {
            }
            socket.closeQuietly()
        }

        private fun sendClose() {
            synchronized(output) {
                output.write(byteArrayOf(0x88.toByte(), 0x00))
                output.flush()
            }
        }

        companion object {
            fun handshake(socket: Socket): WsConnection? {
                val rawIn = BufferedInputStream(socket.getInputStream())
                val out = BufferedOutputStream(socket.getOutputStream())
                val headerBytes = ByteArrayOutputStream()
                // Read until CRLFCRLF
                var prev = 0
                var state = 0
                while (state < 4) {
                    val b = rawIn.read()
                    if (b < 0) return null
                    headerBytes.write(b)
                    when {
                        state == 0 && b == '\r'.code -> state = 1
                        state == 1 && b == '\n'.code -> state = 2
                        state == 2 && b == '\r'.code -> state = 3
                        state == 3 && b == '\n'.code -> state = 4
                        else -> state = if (b == '\r'.code) 1 else 0
                    }
                    if (headerBytes.size() > 8192) return null
                    prev = b
                }
                void(prev)
                val headers = headerBytes.toString(StandardCharsets.US_ASCII.name())
                if (!LanSocketOrigin.accepts(LanSocketOrigin.headerValue(headers))) {
                    val denied =
                        "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                    out.write(denied.toByteArray(StandardCharsets.US_ASCII))
                    out.flush()
                    return null
                }
                val keyLine =
                    headers.lineSequence().firstOrNull {
                        it.startsWith("Sec-WebSocket-Key:", ignoreCase = true)
                    } ?: return null
                val key = keyLine.substringAfter(':').trim()
                val accept =
                    Base64.encodeToString(
                        MessageDigest.getInstance("SHA-1")
                            .digest((key + WS_GUID).toByteArray(StandardCharsets.US_ASCII)),
                        Base64.NO_WRAP,
                    )
                val resp =
                    "HTTP/1.1 101 Switching Protocols\r\n" +
                        "Upgrade: websocket\r\n" +
                        "Connection: Upgrade\r\n" +
                        "Sec-WebSocket-Accept: $accept\r\n\r\n"
                out.write(resp.toByteArray(StandardCharsets.US_ASCII))
                out.flush()
                return WsConnection(socket, DataInputStream(rawIn), out)
            }

            private fun void(v: Int) {
                if (v < 0) return
            }
        }
    }
}

private fun Socket.closeQuietly() {
    try {
        close()
    } catch (_: Exception) {
    }
}

private fun ServerSocket.closeQuietly() {
    try {
        close()
    } catch (_: Exception) {
    }
}
