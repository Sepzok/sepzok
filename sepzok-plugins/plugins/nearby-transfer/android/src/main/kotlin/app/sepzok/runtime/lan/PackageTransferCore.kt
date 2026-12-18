package app.sepzok.runtime.lan

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.util.Log
import androidx.core.content.FileProvider
import app.sepzok.plugin.OnDeviceHttp
import okhttp3.OkHttpClient
import okhttp3.Request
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
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.OutputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.ArrayDeque
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * 1:1 LAN transfer of a light-app package or arbitrary files between Sepzok APKs.
 * Presence uses NSD `_sepzok-xfer._tcp`; file bytes use WebSocket binary frames.
 */
class PackageTransferCore(
    private val context: Context,
    private val onEvent: (JSONObject) -> Unit,
) {
    private val lock = Any()
    private val rng = SecureRandom()
    private val executor = Executors.newCachedThreadPool()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val httpClient =
        OkHttpClient.Builder()
            .addInterceptor(OnDeviceHttp.interceptor ?: throw IllegalStateException("网络审计未接入"))
            .connectTimeout(8, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()

    private var session: TransferSession? = null
    private var presence: Presence? = null
    private val resolveQueue = ArrayDeque<NsdServiceInfo>()
    private var resolveBusy = false
    private val pickingFiles = AtomicBoolean(false)

    /** Injected by [app.sepzok.runtime.MainActivity] to open the system picker. */
    var pickFilesLauncher: ((source: String, onDone: (List<Uri>) -> Unit) -> Unit)? = null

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
                "startSend" -> ok(startSend(body))
                "startSendFiles" -> ok(startSendFiles(body))
                "startPick" -> ok(startPick(body))
                "pickApp" -> ok(pickApp(body))
                "fulfillPick" -> ok(fulfillPick(body))
                "joinReceive" -> ok(joinReceive(body))
                "startPresence" -> ok(startPresence(body))
                "stopPresence" -> {
                    stopPresenceInternal()
                    ok(JSONObject().put("ok", true))
                }
                "listPeers" -> ok(listPeers())
                "pickFiles" -> ok(pickFiles(body))
                "offerToPeer" -> ok(offerToPeer(body))
                "respondOffer" -> ok(respondOffer(body))
                "getStatus" -> ok(getStatus())
                "cancel" -> {
                    cancel("cancelled")
                    ok(JSONObject().put("ok", true))
                }
                else -> err(400, "未知传包方法：$method")
            }
        } catch (e: TransferException) {
            err(e.status, e.message ?: "局域网传包失败")
        } catch (e: Throwable) {
            Log.e(TAG, "packageTransferRpc failed", e)
            err(500, "局域网传包异常，请稍后再试")
        }
    }

    fun shutdown() {
        cancel("host_shutdown")
        stopPresenceInternal()
    }

    private fun startSend(body: JSONObject): JSONObject {
        val fileName = body.optString("fileName", "app.sepzok.json").trim().ifEmpty {
            "app.sepzok.json"
        }
        val packageText = body.optString("packageText", "")
        if (packageText.isEmpty()) throw TransferException(400, "缺少 packageText")
        val bytes = packageText.toByteArray(StandardCharsets.UTF_8)
        if (bytes.size > MAX_PACKAGE_BYTES) {
            throw TransferException(413, "应用包超过 ${MAX_PACKAGE_BYTES / 1024 / 1024}MB 上限")
        }
        val sha256 = sha256Hex(bytes)
        val items =
            JSONArray().put(
                JSONObject()
                    .put("fileName", fileName)
                    .put("mime", "application/json")
                    .put("size", bytes.size.toLong()),
            )
        return beginSendSession(
            kind = KIND_POCKET_APP,
            fileName = fileName,
            totalBytes = bytes.size.toLong(),
            sha256 = sha256,
            packageBytes = bytes,
            sendItems = emptyList(),
            itemsJson = items,
        )
    }

    private fun startPick(body: JSONObject): JSONObject {
        val arr = body.optJSONArray("apps") ?: throw TransferException(400, "缺少 apps")
        if (arr.length() == 0) throw TransferException(400, "没有可选取的应用")
        if (arr.length() > MAX_PICK_APPS) {
            throw TransferException(400, "一次最多列出 $MAX_PICK_APPS 个应用")
        }
        val apps = JSONArray()
        for (i in 0 until arr.length()) {
            val row = arr.optJSONObject(i) ?: continue
            val id = row.optString("id").trim()
            val name = row.optString("name", id).trim()
            if (id.isEmpty() || name.isEmpty()) continue
            val item = JSONObject().put("id", id).put("name", name)
            val version = row.optString("version").trim()
            if (version.isNotEmpty()) item.put("version", version)
            apps.put(item)
        }
        if (apps.length() == 0) throw TransferException(400, "没有可选取的应用")
        return beginSendSession(
            kind = KIND_PICK,
            fileName = "pick.json",
            totalBytes = 0,
            sha256 = "",
            packageBytes = null,
            sendItems = emptyList(),
            itemsJson = JSONArray(),
            catalogApps = apps,
        )
    }

    private fun pickApp(body: JSONObject): JSONObject {
        val id = body.optString("id").trim()
        if (id.isEmpty()) throw TransferException(400, "缺少应用 ID")
        val ws: WebSocket
        synchronized(lock) {
            val sess = session ?: throw TransferException(409, "没有传包会话")
            if (sess.role != Role.RECEIVER || sess.kind != KIND_PICK) {
                throw TransferException(409, "当前不是选取会话")
            }
            if (!catalogHasId(sess.catalogApps, id)) {
                throw TransferException(404, "不在对方的应用名单里")
            }
            ws = sess.clientSocket ?: throw TransferException(409, "尚未连接对方")
        }
        ws.send(JSONObject().put("type", "pick").put("id", id).toString())
        return JSONObject().put("ok", true).put("id", id)
    }

    private fun fulfillPick(body: JSONObject): JSONObject {
        val packageText = body.optString("packageText", "")
        if (packageText.isEmpty()) throw TransferException(400, "缺少 packageText")
        val bytes = packageText.toByteArray(StandardCharsets.UTF_8)
        if (bytes.size > MAX_PACKAGE_BYTES) {
            throw TransferException(413, "应用包超过 ${MAX_PACKAGE_BYTES / 1024 / 1024}MB 上限")
        }
        val fileName = body.optString("fileName", "app.sepzok.json").trim().ifEmpty {
            "app.sepzok.json"
        }
        synchronized(lock) {
            val sess = session ?: throw TransferException(409, "没有传包会话")
            if (sess.kind != KIND_PICK || sess.role != Role.SENDER) {
                throw TransferException(409, "当前不是选取会话")
            }
            sess.fileName = fileName
            sess.totalBytes = bytes.size.toLong()
            sess.sha256 = sha256Hex(bytes)
            sess.packageBytes = bytes
            sess.fulfillLatch.countDown()
        }
        return JSONObject().put("ok", true)
    }

    private fun startSendFiles(body: JSONObject): JSONObject {
        val arr = body.optJSONArray("items") ?: throw TransferException(400, "缺少 items")
        if (arr.length() == 0) throw TransferException(400, "items 为空")
        val sendItems = ArrayList<SendItem>(arr.length())
        val itemsJson = JSONArray()
        var total = 0L
        for (i in 0 until arr.length()) {
            val it = arr.optJSONObject(i) ?: throw TransferException(400, "items[$i] 无效")
            val uriStr = it.optString("uri").trim()
            if (uriStr.isEmpty()) throw TransferException(400, "items[$i] 缺少 uri")
            val uri = Uri.parse(uriStr)
            val fileName = sanitizeFileName(it.optString("fileName").ifEmpty { "file" })
            val mime = it.optString("mime").trim().ifEmpty { "application/octet-stream" }
            var size = it.optLong("size", -1L)
            if (size < 0) size = queryUriSize(uri)
            if (size <= 0L) throw TransferException(400, "无效的文件大小：$fileName")
            if (size > MAX_FILE_BYTES) {
                throw TransferException(413, "单个文件超过上限")
            }
            total += size
            if (total > MAX_FILE_BYTES) {
                throw TransferException(413, "文件总大小超过上限")
            }
            sendItems.add(SendItem(uri, fileName, mime, size))
            itemsJson.put(
                JSONObject()
                    .put("fileName", fileName)
                    .put("mime", mime)
                    .put("size", size),
            )
        }
        val firstName = sendItems.first().fileName
        return beginSendSession(
            kind = KIND_FILE,
            fileName = firstName,
            totalBytes = total,
            sha256 = "",
            packageBytes = null,
            sendItems = sendItems,
            itemsJson = itemsJson,
        )
    }

    private fun beginSendSession(
        kind: String,
        fileName: String,
        totalBytes: Long,
        sha256: String,
        packageBytes: ByteArray?,
        sendItems: List<SendItem>,
        itemsJson: JSONArray,
        catalogApps: JSONArray = JSONArray(),
    ): JSONObject {
        val lanIp =
            LanCore.detectLanIpv4()
                ?: throw TransferException(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")

        synchronized(lock) {
            if (session != null) throw TransferException(409, "已有传包会话，请先取消")
            val transferId = randomId(10)
            val token = randomId(16)
            val server = ServerSocket(0)
            val port = server.localPort
            val joinPayload =
                JSONObject()
                    .put("v", 1)
                    .put("host", lanIp)
                    .put("port", port)
                    .put("transferId", transferId)
                    .put("token", token)
                    .put("fileName", fileName)
                    .put("totalBytes", totalBytes)
                    .put("sha256", sha256)
                    .put("kind", kind)
                    .put("items", itemsJson)
            val joinText = encodeJoinText(joinPayload)
            val sess =
                TransferSession(
                    role = Role.SENDER,
                    transferId = transferId,
                    token = token,
                    fileName = fileName,
                    totalBytes = totalBytes,
                    sha256 = sha256,
                    kind = kind,
                    packageBytes = packageBytes,
                    sendItems = sendItems,
                    joinPayload = joinPayload,
                    joinText = joinText,
                    serverSocket = server,
                    state = "waiting_peer",
                    catalogApps = catalogApps,
                    fulfillLatch = CountDownLatch(1),
                )
            session = sess
            executor.execute { acceptAndSend(sess) }
            return JSONObject()
                .put("transferId", transferId)
                .put("joinText", joinText)
                .put("joinPayload", joinPayload)
                .put("fileName", fileName)
                .put("totalBytes", totalBytes)
                .put("sha256", sha256)
                .put("kind", kind)
        }
    }

    private fun pickFiles(body: JSONObject): JSONObject {
        val source = body.optString("source", "").trim()
        if (source != "album" && source != "files") {
            throw TransferException(400, "source 须为 album 或 files")
        }
        val launcher = pickFilesLauncher ?: throw TransferException(500, "文件选择器未就绪")
        if (!pickingFiles.compareAndSet(false, true)) {
            throw TransferException(409, "正在选择文件")
        }
        try {
            val latch = CountDownLatch(1)
            val box = arrayOfNulls<List<Uri>>(1)
            mainHandler.post {
                try {
                    launcher(source) { uris ->
                        box[0] = uris
                        latch.countDown()
                    }
                } catch (e: Throwable) {
                    Log.e(TAG, "pickFiles launch failed", e)
                    box[0] = emptyList()
                    latch.countDown()
                }
            }
            if (!latch.await(5, TimeUnit.MINUTES)) {
                throw TransferException(504, "选择文件超时")
            }
            val uris = box[0] ?: emptyList()
            val items = JSONArray()
            for (uri in uris) {
                items.put(describeUri(uri))
            }
            return JSONObject().put("items", items)
        } finally {
            pickingFiles.set(false)
        }
    }

    private fun startPresence(body: JSONObject): JSONObject {
        val lanIp =
            LanCore.detectLanIpv4()
                ?: throw TransferException(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")
        val requested = body.optString("deviceName", "").trim()
        val deviceName = requested.ifEmpty { defaultDeviceName() }

        synchronized(lock) {
            val existing = presence
            if (existing != null && !existing.closed.get()) {
                return JSONObject()
                    .put("ok", true)
                    .put("deviceName", existing.deviceName)
                    .put("host", lanIp)
                    .put("port", existing.controlPort)
            }
            val server = ServerSocket(0)
            val port = server.localPort
            val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
            val serviceName = nsdServiceName(deviceName)
            val p =
                Presence(
                    deviceName = deviceName,
                    serviceName = serviceName,
                    controlServer = server,
                    controlPort = port,
                    nsdManager = nsdManager,
                )
            presence = p
            executor.execute { acceptControlLoop(p) }
            registerAndBrowse(p, serviceName, deviceName, port)
            return JSONObject()
                .put("ok", true)
                .put("deviceName", deviceName)
                .put("host", lanIp)
                .put("port", port)
        }
    }

    private fun listPeers(): JSONObject {
        val arr = JSONArray()
        synchronized(lock) {
            val p = presence ?: return JSONObject().put("peers", arr)
            for (peer in p.peers.values) {
                arr.put(peer.toJson())
            }
        }
        return JSONObject().put("peers", arr)
    }

    private fun offerToPeer(body: JSONObject): JSONObject {
        val peerId = body.optString("peerId", "").trim()
        if (peerId.isEmpty()) throw TransferException(400, "缺少 peerId")
        val peer: PeerInfo
        val sess: TransferSession
        val senderName: String
        synchronized(lock) {
            peer = presence?.peers?.get(peerId)
                ?: throw TransferException(404, "附近设备已离开")
            sess = session ?: throw TransferException(409, "请先选择要发送的内容")
            if (sess.role != Role.SENDER) {
                throw TransferException(409, "当前不是发送会话")
            }
            senderName = presence?.deviceName ?: defaultDeviceName()
        }
        val offerHost = sess.joinPayload.optString("host").trim()
        if (offerHost.isEmpty()) {
            throw TransferException(503, "无法获取局域网 IPv4，请确认已连接 Wi‑Fi")
        }
        val offer =
            JSONObject()
                .put("type", "offer")
                .put("transferId", sess.transferId)
                .put("token", sess.token)
                .put("host", offerHost)
                .put("port", sess.joinPayload.optInt("port"))
                .put("senderName", senderName)
                .put("kind", sess.kind)
                .put("items", sess.joinPayload.optJSONArray("items") ?: JSONArray())
                .put("joinText", sess.joinText)
        val socket = Socket()
        try {
            socket.connect(InetSocketAddress(peer.host, peer.port), 8_000)
            writeJsonLine(socket, offer)
            try {
                socket.shutdownOutput()
            } catch (_: Exception) {
            }
            val reply = readJsonLine(socket, 180_000)
            if (reply.optString("transferId") != sess.transferId) {
                throw TransferException(502, "对方回复的 transferId 不匹配")
            }
            when (reply.optString("type")) {
                "accept" -> return JSONObject().put("accepted", true)
                "reject" -> {
                    emitFail("对方拒绝")
                    return JSONObject().put("accepted", false)
                }
                else -> throw TransferException(502, "无法识别对方回复")
            }
        } catch (e: TransferException) {
            throw e
        } catch (e: Throwable) {
            Log.e(TAG, "offerToPeer failed", e)
            throw TransferException(502, e.message ?: "无法连接对方设备")
        } finally {
            socket.closeQuietly()
        }
    }

    private fun respondOffer(body: JSONObject): JSONObject {
        val transferId = body.optString("transferId", "").trim()
        if (transferId.isEmpty()) throw TransferException(400, "缺少 transferId")
        val accept = body.optBoolean("accept", false)
        val pending =
            synchronized(lock) {
                presence?.pendingOffers?.remove(transferId)
            } ?: throw TransferException(404, "没有待确认的来电")
        val busy = synchronized(lock) { session != null }
        if (accept && busy) {
            try {
                writeJsonLine(
                    pending.socket,
                    JSONObject().put("type", "reject").put("transferId", transferId),
                )
            } catch (_: Throwable) {
                /* still 409 */
            }
            pending.socket.closeQuietly()
            throw TransferException(409, "已有传包会话，请先取消")
        }
        try {
            writeJsonLine(
                pending.socket,
                JSONObject()
                    .put("type", if (accept) "accept" else "reject")
                    .put("transferId", transferId),
            )
        } catch (e: Throwable) {
            pending.socket.closeQuietly()
            throw TransferException(502, e.message ?: "无法回复对方")
        }
        pending.socket.closeQuietly()
        if (!accept) {
            return JSONObject().put("ok", true).put("accepted", false)
        }
        val joinText = pending.offer.optString("joinText", "")
        return joinReceive(JSONObject().put("joinText", joinText)).put("accepted", true)
    }

    private fun joinReceive(body: JSONObject): JSONObject {
        val joinText = body.optString("joinText", "").trim()
        val payload =
            body.optJSONObject("joinPayload")
                ?: if (joinText.isNotEmpty()) {
                    parseJoinText(joinText)
                } else {
                    throw TransferException(400, "需要 joinText 或 joinPayload")
                }
        if (payload.optInt("v") != 1) throw TransferException(400, "不支持的 joinPayload 版本")
        val host = payload.optString("host").trim()
        val port = payload.optInt("port")
        val transferId = payload.optString("transferId").trim()
        val token = payload.optString("token").trim()
        val fileName = sanitizeFileName(payload.optString("fileName", "app.sepzok.json"))
        val kind =
            normalizeTransferKind(
                payload.optString("kind", KIND_POCKET_APP).ifEmpty { KIND_POCKET_APP },
            )
        val totalBytes = payload.optLong("totalBytes")
        val sha256 = payload.optString("sha256", "")
        if (host.isEmpty() || port <= 0 || transferId.isEmpty() || token.isEmpty()) {
            throw TransferException(400, "joinPayload 字段不完整")
        }
        val maxBytes = if (kind == KIND_FILE) MAX_FILE_BYTES else MAX_PACKAGE_BYTES.toLong()
        if (kind == KIND_PICK) {
            if (totalBytes < 0L || totalBytes > MAX_PACKAGE_BYTES) {
                throw TransferException(400, "无效的 totalBytes")
            }
        } else if (totalBytes <= 0L || totalBytes > maxBytes) {
            throw TransferException(400, "无效的 totalBytes")
        }

        synchronized(lock) {
            if (session != null) throw TransferException(409, "已有传包会话，请先取消")
        }

        val welcomeLatch = CountDownLatch(1)
        val catalogLatch = CountDownLatch(1)
        val catalogBox = arrayOfNulls<JSONArray>(1)
        val errorBox = arrayOfNulls<String>(1)
        val url = "ws://$host:$port/"
        val request = Request.Builder().url(url).build()
        val sink =
            ReceiveSink(
                kind = kind,
                fileName = fileName,
                totalBytes = totalBytes,
                sha256 = sha256,
            )
        if (kind == KIND_PICK || (isAppPackageKind(kind) && totalBytes <= MAX_PACKAGE_BYTES)) {
            val seed = if (totalBytes > 0L && totalBytes <= MAX_PACKAGE_BYTES) totalBytes.toInt() else 0
            sink.packageAccum = ByteArrayOutputStream(seed)
        }

        val listener =
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    val hello =
                        JSONObject()
                            .put("type", "hello")
                            .put("transferId", transferId)
                            .put("token", token)
                    webSocket.send(hello.toString())
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    handleReceiveText(
                        webSocket,
                        text,
                        sink,
                        payload,
                        welcomeLatch,
                        catalogLatch,
                        catalogBox,
                    )
                }

                override fun onMessage(webSocket: WebSocket, bytes: ByteString) {
                    handleReceiveBinary(webSocket, bytes, sink)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    errorBox[0] = humanizeTransferError(t.message)
                    welcomeLatch.countDown()
                    if (sink.finished.compareAndSet(false, true)) {
                        sink.abandon()
                        clearSession()
                        emitFail(errorBox[0]!!)
                    }
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    if (sink.finished.compareAndSet(false, true)) {
                        sink.abandon()
                        clearSession()
                        emitFail("连接已关闭")
                    }
                }
            }

        val ws = httpClient.newWebSocket(request, listener)
        val ok = welcomeLatch.await(12, TimeUnit.SECONDS)
        if (!ok) {
            ws.cancel()
            sink.abandon()
            clearSession()
            throw TransferException(504, "加入传包会话超时")
        }
        val err = errorBox[0]
        if (err != null) {
            ws.cancel()
            sink.abandon()
            clearSession()
            throw TransferException(502, err)
        }
        var catalogApps = JSONArray()
        if (kind == KIND_PICK) {
            val catalogOk = catalogLatch.await(10, TimeUnit.SECONDS)
            if (!catalogOk) {
                ws.cancel()
                sink.abandon()
                clearSession()
                throw TransferException(504, "等待对方应用名单超时")
            }
            synchronized(lock) {
                catalogApps = catalogBox[0] ?: session?.catalogApps ?: JSONArray()
            }
        }
        return JSONObject()
            .put("ok", true)
            .put("transferId", transferId)
            .put("fileName", fileName)
            .put("totalBytes", totalBytes)
            .put("sha256", sha256)
            .put("kind", kind)
            .put("apps", catalogApps)
            .put("state", if (kind == KIND_PICK) "picking" else "receiving")
    }

    private fun handleReceiveText(
        webSocket: WebSocket,
        text: String,
        sink: ReceiveSink,
        payload: JSONObject,
        welcomeLatch: CountDownLatch,
        catalogLatch: CountDownLatch,
        catalogBox: Array<JSONArray?>,
    ) {
        val msg =
            try {
                JSONObject(text)
            } catch (_: Exception) {
                return
            }
        when (msg.optString("type")) {
            "welcome" -> {
                synchronized(lock) {
                    if (session == null) {
                        session =
                            TransferSession(
                                role = Role.RECEIVER,
                                transferId = payload.optString("transferId"),
                                token = payload.optString("token"),
                                fileName = sink.fileName,
                                totalBytes = sink.totalBytes,
                                sha256 = sink.sha256,
                                kind = sink.kind,
                                packageBytes = null,
                                sendItems = emptyList(),
                                joinPayload = payload,
                                joinText = encodeJoinText(payload),
                                clientSocket = webSocket,
                                state = if (sink.kind == KIND_PICK) "picking" else "receiving",
                            )
                    }
                }
                welcomeLatch.countDown()
            }
            "catalog" -> {
                if (sink.kind != KIND_PICK) return
                val apps = msg.optJSONArray("apps") ?: JSONArray()
                catalogBox[0] = apps
                synchronized(lock) {
                    session?.catalogApps = apps
                    if (session?.kind == KIND_PICK) session?.state = "picking"
                }
                emit(
                    JSONObject()
                        .put("event", "catalog")
                        .put("payload", JSONObject().put("apps", apps)),
                )
                catalogLatch.countDown()
            }
            "file" -> {
                if (sink.finished.get()) return
                val name = sanitizeFileName(msg.optString("fileName", sink.fileName))
                val mime = msg.optString("mime", "application/octet-stream")
                val expected = msg.optLong("totalBytes", -1L)
                if (sink.kind == KIND_PICK || isAppPackageKind(sink.kind)) {
                    if (expected <= 0L || expected > MAX_PACKAGE_BYTES) {
                        finishReceiveError(webSocket, sink, "无效的文件长度")
                        return
                    }
                    try {
                        sink.totalBytes = expected
                        sink.fileName = name
                        val digest = msg.optString("sha256", "").trim()
                        if (digest.isNotEmpty()) sink.sha256 = digest
                        sink.openPackageMemory(name, expected)
                    } catch (e: Throwable) {
                        Log.e(TAG, "open package sink failed", e)
                        finishReceiveError(webSocket, sink, e.message ?: "无法接收应用包")
                    }
                    return
                }
                if (expected < 0L || expected > MAX_FILE_BYTES) {
                    finishReceiveError(webSocket, sink, "无效的文件长度")
                    return
                }
                try {
                    sink.openFile(name, mime, expected)
                } catch (e: Throwable) {
                    Log.e(TAG, "open receive sink failed", e)
                    finishReceiveError(webSocket, sink, e.message ?: "无法保存文件")
                }
            }
            "fileDone" -> {
                if (sink.finished.get()) return
                try {
                    sink.closeFile()
                } catch (e: Throwable) {
                    finishReceiveError(webSocket, sink, e.message ?: "文件收尾失败")
                }
            }
            "chunk" -> {
                handleLegacyChunk(webSocket, msg, sink)
            }
            "done" -> {
                completeReceive(webSocket, sink)
            }
            "error" -> {
                finishReceiveError(
                    webSocket,
                    sink,
                    msg.optString("message", "发送方报错"),
                )
            }
        }
    }

    private fun handleReceiveBinary(webSocket: WebSocket, bytes: ByteString, sink: ReceiveSink) {
        if (sink.finished.get()) return
        if (sink.legacyAssembled != null) {
            finishReceiveError(webSocket, sink, "分块协议不接受二进制帧")
            return
        }
        val out = sink.currentOut
        if (out == null) {
            finishReceiveError(webSocket, sink, "未开始的文件数据")
            return
        }
        val raw = bytes.toByteArray()
        try {
            out.write(raw)
            sink.onBytes(raw)
            emitProgress(sink.written, sink.totalBytes, "receiver")
        } catch (e: Throwable) {
            finishReceiveError(webSocket, sink, e.message ?: "写入文件失败")
        }
    }

    private fun handleLegacyChunk(webSocket: WebSocket, msg: JSONObject, sink: ReceiveSink) {
        if (sink.finished.get()) return
        if (sink.currentOut != null) {
            finishReceiveError(webSocket, sink, "已开始二进制传输，无法混用旧分块")
            return
        }
        if (sink.legacyAssembled == null) {
            sink.legacyAssembled = ByteArrayOutputStream()
        }
        val seq = msg.optInt("seq", -1)
        if (seq != sink.expectedSeq) {
            finishReceiveError(webSocket, sink, "分块序号错误（期望 ${sink.expectedSeq}，收到 $seq）")
            return
        }
        val b64 = msg.optString("data", "")
        val chunk =
            try {
                Base64.decode(b64, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            } catch (_: Exception) {
                finishReceiveError(webSocket, sink, "分块解码失败")
                return
            }
        sink.legacyAssembled!!.write(chunk)
        sink.expectedSeq++
        emitProgress(sink.legacyAssembled!!.size().toLong(), sink.totalBytes, "receiver")
        webSocket.send(JSONObject().put("type", "ack").put("seq", seq).toString())
    }

    private fun completeReceive(webSocket: WebSocket, sink: ReceiveSink) {
        if (!sink.finished.compareAndSet(false, true)) return
        try {
            if (sink.legacyAssembled != null) {
                completeLegacyReceive(webSocket, sink)
                return
            }
            if (sink.currentOut != null) {
                sink.closeFile()
            }
            if (sink.written != sink.totalBytes) {
                sink.abandon()
                clearSession()
                emitFail("长度不符（期望 ${sink.totalBytes}，实际 ${sink.written}）")
                webSocket.cancel()
                return
            }
            val asPackage = isAppPackageKind(sink.kind) || sink.kind == KIND_PICK
            val packageText =
                if (asPackage && sink.packageAccum != null) {
                    val bytes = sink.packageAccum!!.toByteArray()
                    if (sink.sha256.isNotEmpty() && sha256Hex(bytes) != sink.sha256) {
                        sink.abandon()
                        clearSession()
                        emitFail("内容摘要校验失败")
                        webSocket.cancel()
                        return
                    }
                    String(bytes, StandardCharsets.UTF_8)
                } else {
                    null
                }
            val firstSaved = sink.saved.firstOrNull()
            clearSession()
            val payload =
                JSONObject()
                    .put("fileName", firstSaved?.first ?: sink.fileName)
                    .put("totalBytes", sink.totalBytes)
                    .put("sha256", sink.sha256)
                    .put("role", "receiver")
                    .put(
                        "kind",
                        if (sink.kind == KIND_PICK || isAppPackageKind(sink.kind)) {
                            KIND_POCKET_APP
                        } else {
                            sink.kind
                        },
                    )
            if (packageText != null) payload.put("packageText", packageText)
            if (firstSaved != null) payload.put("savedUri", firstSaved.second.toString())
            if (sink.saved.isNotEmpty()) {
                val uris = JSONArray()
                for (pair in sink.saved) uris.put(pair.second.toString())
                payload.put("savedUris", uris)
            }
            emit(JSONObject().put("event", "transferComplete").put("payload", payload))
        } catch (e: Throwable) {
            sink.abandon()
            clearSession()
            emitFail(e.message ?: "收包失败")
            webSocket.cancel()
        }
    }

    private fun completeLegacyReceive(webSocket: WebSocket, sink: ReceiveSink) {
        val bytes = sink.legacyAssembled!!.toByteArray()
        if (bytes.size.toLong() != sink.totalBytes) {
            clearSession()
            emitFail("长度不符（期望 ${sink.totalBytes}，实际 ${bytes.size}）")
            webSocket.cancel()
            return
        }
        if (sink.sha256.isNotEmpty() && sha256Hex(bytes) != sink.sha256) {
            clearSession()
            emitFail("内容摘要校验失败")
            webSocket.cancel()
            return
        }
        val packageText = String(bytes, StandardCharsets.UTF_8)
        clearSession()
        emit(
            JSONObject()
                .put("event", "transferComplete")
                .put(
                    "payload",
                    JSONObject()
                        .put("fileName", sink.fileName)
                        .put("packageText", packageText)
                        .put("totalBytes", sink.totalBytes)
                        .put("sha256", sink.sha256)
                        .put("role", "receiver")
                        .put("kind", KIND_POCKET_APP),
                ),
        )
    }

    private fun finishReceiveError(webSocket: WebSocket, sink: ReceiveSink, message: String) {
        if (!sink.finished.compareAndSet(false, true)) return
        sink.abandon()
        clearSession()
        emitFail(message)
        webSocket.cancel()
    }

    private fun acceptAndSend(sess: TransferSession) {
        try {
            val server = sess.serverSocket ?: return
            // Nearby offer/confirm can take longer than a QR wait; cancel() closes this socket.
            server.soTimeout = 0
            val socket = server.accept()
            val ws = WsConnection.handshake(socket) ?: run {
                socket.closeQuietly()
                failSession(sess, "WebSocket 握手失败")
                return
            }
            val helloText = ws.readTextFrame(15_000) ?: run {
                failSession(sess, "未收到 hello")
                return
            }
            val hello = JSONObject(helloText)
            if (hello.optString("type") != "hello" ||
                hello.optString("transferId") != sess.transferId ||
                hello.optString("token") != sess.token
            ) {
                ws.sendText(
                    JSONObject().put("type", "error").put("message", "鉴权失败").toString(),
                )
                failSession(sess, "接收方鉴权失败")
                return
            }
            ws.sendText(JSONObject().put("type", "welcome").put("transferId", sess.transferId).toString())
            synchronized(lock) {
                if (session === sess) sess.state = "sending"
            }
            emit(
                JSONObject()
                    .put("event", "peerJoined")
                    .put("payload", JSONObject().put("transferId", sess.transferId)),
            )

            var sent = 0L
            if (sess.kind == KIND_PICK) {
                synchronized(lock) {
                    if (session === sess) sess.state = "waiting_pick"
                }
                ws.sendText(
                    JSONObject()
                        .put("type", "catalog")
                        .put("apps", sess.catalogApps)
                        .toString(),
                )
                val pickText = ws.readTextFrame(300_000) ?: run {
                    failSession(sess, "未收到选取")
                    return
                }
                val pick = JSONObject(pickText)
                if (pick.optString("type") != "pick") {
                    failSession(sess, "未收到选取")
                    return
                }
                val pickedId = pick.optString("id").trim()
                if (pickedId.isEmpty() || !catalogHasId(sess.catalogApps, pickedId)) {
                    failSession(sess, "选取的应用不在名单中")
                    return
                }
                synchronized(lock) {
                    if (session === sess) {
                        sess.pickedId = pickedId
                        sess.state = "waiting_fulfill"
                    }
                }
                emit(
                    JSONObject()
                        .put("event", "appPicked")
                        .put("payload", JSONObject().put("id", pickedId)),
                )
                val fulfilled = sess.fulfillLatch.await(180, TimeUnit.SECONDS)
                if (!fulfilled || sess.closed.get()) {
                    failSession(sess, "等待选取的应用超时")
                    return
                }
                val bytes = sess.packageBytes ?: run {
                    failSession(sess, "缺少应用包")
                    return
                }
                sendMemoryFile(ws, sess, sess.fileName, "application/json", bytes)
                sent = bytes.size.toLong()
                emitProgress(sent, sess.totalBytes, "sender")
            } else if (sess.packageBytes != null) {
                sendMemoryFile(ws, sess, sess.fileName, "application/json", sess.packageBytes!!)
                sent = sess.packageBytes!!.size.toLong()
                emitProgress(sent, sess.totalBytes, "sender")
            } else {
                for (item in sess.sendItems) {
                    if (sess.closed.get()) return
                    sent += sendUriFile(ws, sess, item, sent)
                }
            }
            if (sent != sess.totalBytes) {
                failSession(sess, "发送长度不符（期望 ${sess.totalBytes}，实际 $sent）")
                return
            }
            ws.sendText(JSONObject().put("type", "done").toString())
            emit(
                JSONObject()
                    .put("event", "transferComplete")
                    .put(
                        "payload",
                        JSONObject()
                            .put("fileName", sess.fileName)
                            .put("totalBytes", sess.totalBytes)
                            .put("sha256", sess.sha256)
                            .put("role", "sender")
                            .put("kind", sess.kind),
                    ),
            )
            synchronized(lock) {
                if (session === sess) {
                    sess.closeAll()
                    session = null
                }
            }
        } catch (e: Throwable) {
            Log.e(TAG, "acceptAndSend failed", e)
            failSession(sess, e.message ?: "发送失败")
        }
    }

    private fun sendMemoryFile(
        ws: WsConnection,
        sess: TransferSession,
        fileName: String,
        mime: String,
        data: ByteArray,
    ) {
        ws.sendText(
            JSONObject()
                .put("type", "file")
                .put("fileName", fileName)
                .put("totalBytes", data.size.toLong())
                .put("sha256", sess.sha256)
                .put("mime", mime)
                .toString(),
        )
        var offset = 0
        while (offset < data.size) {
            if (sess.closed.get()) throw TransferException(499, "已取消")
            val end = minOf(offset + CHUNK_BINARY_BYTES, data.size)
            ws.sendBinary(data.copyOfRange(offset, end))
            offset = end
            emitProgress(offset.toLong(), sess.totalBytes, "sender")
        }
        ws.sendText(JSONObject().put("type", "fileDone").toString())
    }

    private fun sendUriFile(
        ws: WsConnection,
        sess: TransferSession,
        item: SendItem,
        alreadySent: Long,
    ): Long {
        ws.sendText(
            JSONObject()
                .put("type", "file")
                .put("fileName", item.fileName)
                .put("totalBytes", item.size)
                .put("mime", item.mime)
                .toString(),
        )
        val input =
            context.contentResolver.openInputStream(item.uri)
                ?: throw TransferException(500, "无法打开文件：${item.fileName}")
        var sent = 0L
        input.use { stream ->
            val buf = ByteArray(CHUNK_BINARY_BYTES)
            while (sent < item.size) {
                if (sess.closed.get()) throw TransferException(499, "已取消")
                val toRead = minOf(buf.size.toLong(), item.size - sent).toInt()
                val n = stream.read(buf, 0, toRead)
                if (n < 0) break
                if (n == 0) continue
                ws.sendBinary(if (n == buf.size) buf.copyOf() else buf.copyOf(n))
                sent += n.toLong()
                emitProgress(alreadySent + sent, sess.totalBytes, "sender")
            }
        }
        if (sent != item.size) {
            throw TransferException(409, "文件长度变化：${item.fileName}")
        }
        ws.sendText(JSONObject().put("type", "fileDone").toString())
        return sent
    }

    private fun getStatus(): JSONObject {
        synchronized(lock) {
            val sess = session
            val p = presence
            val peers = JSONArray()
            if (p != null) {
                for (peer in p.peers.values) peers.put(peer.toJson())
            }
            val body =
                JSONObject()
                    .put("active", sess != null)
                    .put("presence", p != null && !p.closed.get())
                    .put("peers", peers)
            if (p != null) {
                body.put("deviceName", p.deviceName).put("controlPort", p.controlPort)
            }
            if (sess != null) {
                body
                    .put("transferId", sess.transferId)
                    .put("role", if (sess.role == Role.SENDER) "sender" else "receiver")
                    .put("state", sess.state)
                    .put("fileName", sess.fileName)
                    .put("totalBytes", sess.totalBytes)
                    .put("joinText", sess.joinText)
                    .put("kind", sess.kind)
                if (sess.pickedId.isNotEmpty()) body.put("pickedId", sess.pickedId)
                if (sess.catalogApps.length() > 0) body.put("apps", sess.catalogApps)
            }
            return body
        }
    }

    private fun cancel(reason: String) {
        val sess =
            synchronized(lock) {
                val s = session
                session = null
                s
            }
        sess?.closeAll()
        if (sess != null) {
            emit(
                JSONObject()
                    .put("event", "transferCancelled")
                    .put("payload", JSONObject().put("reason", reason)),
            )
        }
    }

    private fun clearSession() {
        synchronized(lock) {
            session?.closeAll()
            session = null
        }
    }

    private fun failSession(sess: TransferSession, message: String) {
        synchronized(lock) {
            if (session === sess) {
                sess.closeAll()
                session = null
            }
        }
        emitFail(message)
    }

    private fun emitFail(message: String) {
        emit(
            JSONObject()
                .put("event", "transferFailed")
                .put("payload", JSONObject().put("message", humanizeTransferError(message))),
        )
    }

    private fun humanizeTransferError(raw: String?): String {
        val msg = raw?.trim().orEmpty()
        if (msg.isEmpty()) return "连接传包会话失败"
        if (msg.contains("unexpected end of stream", ignoreCase = true) ||
            msg.contains("Connection reset", ignoreCase = true) ||
            msg.contains("Software caused connection abort", ignoreCase = true)
        ) {
            return "连接中断，请让对方重新发起互传后再试"
        }
        return msg
    }

    private fun emitProgress(bytes: Long, total: Long, role: String) {
        emit(
            JSONObject()
                .put("event", "transferProgress")
                .put(
                    "payload",
                    JSONObject()
                        .put("bytes", bytes)
                        .put("totalBytes", total)
                        .put("role", role),
                ),
        )
    }

    private fun emit(event: JSONObject) {
        try {
            onEvent(event)
        } catch (e: Throwable) {
            Log.e(TAG, "onEvent failed", e)
        }
    }

    private fun registerAndBrowse(
        p: Presence,
        serviceName: String,
        deviceName: String,
        port: Int,
    ) {
        for (type in NSD_SERVICE_TYPES) {
            val info = NsdServiceInfo()
            info.serviceName = serviceName
            info.serviceType = type
            info.port = port
            try {
                info.setAttribute("name", deviceName.take(80))
                info.setAttribute("proto", PROTO_TXT)
            } catch (e: Throwable) {
                Log.w(TAG, "NSD TXT setAttribute failed", e)
            }
            val reg =
                object : NsdManager.RegistrationListener {
                    override fun onServiceRegistered(serviceInfo: NsdServiceInfo) {
                        synchronized(lock) {
                            if (presence === p && type == NSD_SERVICE_TYPES.first()) {
                                p.serviceName = serviceInfo.serviceName
                            }
                        }
                    }

                    override fun onRegistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                        Log.e(TAG, "NSD register failed $errorCode type=$type")
                    }

                    override fun onServiceUnregistered(serviceInfo: NsdServiceInfo) = Unit

                    override fun onUnregistrationFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                        Log.w(TAG, "NSD unregister failed $errorCode")
                    }
                }
            val disc =
                object : NsdManager.DiscoveryListener {
                    override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                        Log.e(TAG, "NSD discover start failed $errorCode type=$serviceType")
                    }

                    override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
                        Log.w(TAG, "NSD discover stop failed $errorCode")
                    }

                    override fun onDiscoveryStarted(serviceType: String) = Unit

                    override fun onDiscoveryStopped(serviceType: String) = Unit

                    override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                        val mine =
                            synchronized(lock) {
                                presence === p && serviceInfo.serviceName == p.serviceName
                            }
                        if (mine) return
                        enqueueResolve(serviceInfo)
                    }

                    override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                        val lost =
                            synchronized(lock) {
                                if (presence !== p) return
                                p.peers.remove(serviceInfo.serviceName)
                            }
                        if (lost != null) {
                            emit(
                                JSONObject()
                                    .put("event", "peerLost")
                                    .put("payload", lost.toJson()),
                            )
                        }
                    }
                }
            p.registrationListeners.add(reg)
            p.discoveryListeners.add(disc)
            try {
                p.nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, reg)
            } catch (e: Throwable) {
                Log.e(TAG, "NSD register threw type=$type", e)
            }
            try {
                p.nsdManager.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, disc)
            } catch (e: Throwable) {
                Log.e(TAG, "NSD discover threw type=$type", e)
            }
        }
    }

    private fun enqueueResolve(info: NsdServiceInfo) {
        synchronized(lock) {
            resolveQueue.addLast(info)
            startNextResolveLocked()
        }
    }

    private fun startNextResolveLocked() {
        if (resolveBusy) return
        val p = presence ?: return
        val next = resolveQueue.pollFirst() ?: return
        resolveBusy = true
        val listener =
            object : NsdManager.ResolveListener {
                override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                    Log.w(TAG, "NSD resolve failed $errorCode")
                    synchronized(lock) {
                        resolveBusy = false
                        startNextResolveLocked()
                    }
                }

                override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                    addResolvedPeer(serviceInfo)
                    synchronized(lock) {
                        resolveBusy = false
                        startNextResolveLocked()
                    }
                }
            }
        try {
            p.nsdManager.resolveService(next, listener)
        } catch (e: Throwable) {
            Log.e(TAG, "NSD resolve threw", e)
            resolveBusy = false
            startNextResolveLocked()
        }
    }

    private fun addResolvedPeer(info: NsdServiceInfo) {
        val hostAddr = info.host ?: return
        val host =
            if (hostAddr is Inet4Address) {
                hostAddr.hostAddress
            } else {
                hostAddr.hostAddress
            } ?: return
        val port = info.port
        if (port <= 0) return
        val nameBytes = info.attributes["name"]
        val name =
            if (nameBytes != null && nameBytes.isNotEmpty()) {
                String(nameBytes, StandardCharsets.UTF_8)
            } else {
                info.serviceName
            }
        val peer: PeerInfo?
        synchronized(lock) {
            val p = presence ?: return
            if (info.serviceName == p.serviceName) return
            val lanIp = LanCore.detectLanIpv4()
            if (lanIp != null && host == lanIp && port == p.controlPort) return
            val existing = p.peers[info.serviceName]
            if (existing != null && existing.host == host && existing.port == port && existing.name == name) {
                return
            }
            val created = PeerInfo(info.serviceName, name, host, port)
            p.peers[info.serviceName] = created
            peer = created
        }
        if (peer != null) {
            emit(
                JSONObject()
                    .put("event", "peerFound")
                    .put("payload", peer.toJson()),
            )
        }
    }

    private fun acceptControlLoop(p: Presence) {
        val server = p.controlServer
        while (!p.closed.get()) {
            val socket =
                try {
                    server.accept()
                } catch (_: Throwable) {
                    break
                }
            executor.execute { handleControlConnection(p, socket) }
        }
    }

    private fun handleControlConnection(p: Presence, socket: Socket) {
        try {
            val obj = readJsonLine(socket, 20_000)
            if (obj.optString("type") != "offer") {
                socket.closeQuietly()
                return
            }
            val transferId = obj.optString("transferId").trim()
            if (transferId.isEmpty()) {
                socket.closeQuietly()
                return
            }
            val joinText = obj.optString("joinText", "")
            val joinPayload =
                try {
                    if (joinText.startsWith(JOIN_PREFIX)) {
                        parseJoinText(joinText)
                    } else {
                        reconstructJoinPayload(obj)
                    }
                } catch (_: Exception) {
                    reconstructJoinPayload(obj)
                }
            val pending = PendingOffer(transferId, socket, obj)
            val replaced =
                synchronized(lock) {
                    if (presence !== p || p.closed.get()) {
                        socket.closeQuietly()
                        return
                    }
                    p.pendingOffers.put(transferId, pending)
                }
            replaced?.socket?.closeQuietly()
            emit(
                JSONObject()
                    .put("event", "incomingOffer")
                    .put(
                        "payload",
                        JSONObject()
                            .put("transferId", transferId)
                            .put("senderName", obj.optString("senderName"))
                            .put("kind", obj.optString("kind", KIND_FILE))
                            .put("items", obj.optJSONArray("items") ?: JSONArray())
                            .put("joinText", joinText)
                            .put("joinPayload", joinPayload),
                    ),
            )
        } catch (e: Throwable) {
            Log.e(TAG, "control offer failed", e)
            socket.closeQuietly()
        }
    }

    private fun reconstructJoinPayload(offer: JSONObject): JSONObject {
        val items = offer.optJSONArray("items") ?: JSONArray()
        var total = 0L
        var fileName = "file"
        if (items.length() > 0) {
            val first = items.optJSONObject(0)
            if (first != null) fileName = first.optString("fileName", fileName)
            for (i in 0 until items.length()) {
                total += items.optJSONObject(i)?.optLong("size") ?: 0L
            }
        }
        return JSONObject()
            .put("v", 1)
            .put("host", offer.optString("host"))
            .put("port", offer.optInt("port"))
            .put("transferId", offer.optString("transferId"))
            .put("token", offer.optString("token"))
            .put("fileName", fileName)
            .put("totalBytes", total)
            .put("kind", offer.optString("kind", KIND_FILE))
            .put("items", items)
    }

    private fun stopPresenceInternal() {
        val snapshot: List<PeerInfo>
        val p =
            synchronized(lock) {
                val cur = presence
                presence = null
                resolveQueue.clear()
                resolveBusy = false
                snapshot = cur?.peers?.values?.toList() ?: emptyList()
                cur
            } ?: return
        p.closed.set(true)
        for (disc in p.discoveryListeners) {
            try {
                p.nsdManager.stopServiceDiscovery(disc)
            } catch (_: Exception) {
            }
        }
        for (reg in p.registrationListeners) {
            try {
                p.nsdManager.unregisterService(reg)
            } catch (_: Exception) {
            }
        }
        p.controlServer.closeQuietly()
        for (offer in p.pendingOffers.values) {
            offer.socket.closeQuietly()
        }
        p.pendingOffers.clear()
        for (peer in snapshot) {
            emit(
                JSONObject()
                    .put("event", "peerLost")
                    .put("payload", peer.toJson()),
            )
        }
    }

    private fun describeUri(uri: Uri): JSONObject {
        var fileName = uri.lastPathSegment?.substringAfterLast('/') ?: "file"
        var size = -1L
        context.contentResolver
            .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
            ?.use { c ->
                if (c.moveToFirst()) {
                    val nameIdx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeIdx = c.getColumnIndex(OpenableColumns.SIZE)
                    if (nameIdx >= 0 && !c.isNull(nameIdx)) {
                        fileName = c.getString(nameIdx) ?: fileName
                    }
                    if (sizeIdx >= 0 && !c.isNull(sizeIdx)) {
                        size = c.getLong(sizeIdx)
                    }
                }
            }
        if (size < 0L) size = queryUriSize(uri)
        val mime = context.contentResolver.getType(uri) ?: "application/octet-stream"
        return JSONObject()
            .put("uri", uri.toString())
            .put("fileName", sanitizeFileName(fileName))
            .put("mime", mime)
            .put("size", size)
    }

    private fun queryUriSize(uri: Uri): Long {
        return try {
            context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
        } catch (_: Exception) {
            -1L
        }
    }

    private fun defaultDeviceName(): String {
        val fromSettings =
            try {
                Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)
                    ?.trim()
                    ?.ifEmpty { null }
            } catch (_: Exception) {
                null
            }
        return fromSettings ?: Build.MODEL.ifBlank { "Sepzok" }
    }

    private fun nsdServiceName(deviceName: String): String {
        val slug =
            deviceName.replace(Regex("[^A-Za-z0-9]+"), "-").trim('-').take(24).ifEmpty { "Sepzok" }
        return "pkx-$slug-${randomId(3)}"
    }

    private fun writeJsonLine(socket: Socket, obj: JSONObject) {
        val bytes = (obj.toString() + "\n").toByteArray(StandardCharsets.UTF_8)
        synchronized(socket) {
            socket.getOutputStream().write(bytes)
            socket.getOutputStream().flush()
        }
    }

    private fun readJsonLine(socket: Socket, timeoutMs: Int): JSONObject {
        socket.soTimeout = timeoutMs
        val input = socket.getInputStream()
        val buf = ByteArrayOutputStream()
        while (true) {
            val b = input.read()
            if (b < 0) {
                if (buf.size() == 0) throw TransferException(502, "控制连接已关闭")
                break
            }
            if (b == '\n'.code) break
            if (b == '\r'.code) continue
            buf.write(b)
            if (buf.size() > 256 * 1024) throw TransferException(413, "控制消息过大")
        }
        if (buf.size() == 0) throw TransferException(400, "空的控制消息")
        return try {
            JSONObject(String(buf.toByteArray(), StandardCharsets.UTF_8))
        } catch (_: Exception) {
            throw TransferException(400, "控制消息不是 JSON")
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

    private enum class Role { SENDER, RECEIVER }

    private class SendItem(
        val uri: Uri,
        val fileName: String,
        val mime: String,
        val size: Long,
    )

    private class PeerInfo(
        val peerId: String,
        val name: String,
        val host: String,
        val port: Int,
    ) {
        fun toJson(): JSONObject =
            JSONObject()
                .put("peerId", peerId)
                .put("name", name)
                .put("host", host)
                .put("port", port)
    }

    private class PendingOffer(
        val transferId: String,
        val socket: Socket,
        @Suppress("unused") val offer: JSONObject,
    )

    private class Presence(
        val deviceName: String,
        var serviceName: String,
        val controlServer: ServerSocket,
        val controlPort: Int,
        val nsdManager: NsdManager,
        val peers: LinkedHashMap<String, PeerInfo> = LinkedHashMap(),
        val pendingOffers: LinkedHashMap<String, PendingOffer> = LinkedHashMap(),
        val closed: AtomicBoolean = AtomicBoolean(false),
        val discoveryListeners: ArrayList<NsdManager.DiscoveryListener> = ArrayList(),
        val registrationListeners: ArrayList<NsdManager.RegistrationListener> = ArrayList(),
    )

    private inner class ReceiveSink(
        val kind: String,
        var fileName: String,
        var totalBytes: Long,
        var sha256: String,
    ) {
        var written: Long = 0
        var currentOut: OutputStream? = null
        var currentUri: Uri? = null
        var currentFile: File? = null
        var currentExpected: Long = 0
        var currentWritten: Long = 0
        var currentName: String = ""
        val saved = ArrayList<Pair<String, Uri>>()
        var packageAccum: ByteArrayOutputStream? = null
        var legacyAssembled: ByteArrayOutputStream? = null
        var expectedSeq = 0
        val finished = AtomicBoolean(false)

        fun openFile(name: String, mime: String, expected: Long) {
            if (currentOut != null) throw TransferException(409, "上一个文件尚未结束")
            val created = createPublicSink(name, mime)
            currentOut = created.second
            currentUri = created.first
            currentFile = created.third
            currentExpected = expected
            currentWritten = 0
            currentName = name
        }

        fun onBytes(raw: ByteArray) {
            currentWritten += raw.size.toLong()
            written += raw.size.toLong()
            if (currentExpected > 0 && currentWritten > currentExpected) {
                throw TransferException(413, "文件超出声明长度")
            }
            if (totalBytes > 0 && written > totalBytes) {
                throw TransferException(413, "传输超出声明总长度")
            }
            if (packageAccum != null && currentOut !== packageAccum) {
                packageAccum?.write(raw)
            }
        }

        fun openPackageMemory(name: String, expected: Long) {
            if (currentOut != null) throw TransferException(409, "上一个文件尚未结束")
            val accum = packageAccum ?: ByteArrayOutputStream().also { packageAccum = it }
            currentOut = accum
            currentUri = null
            currentFile = null
            currentExpected = expected
            currentWritten = 0
            currentName = name
        }

        fun closeFile() {
            val out = currentOut ?: throw TransferException(400, "没有进行中的文件")
            out.flush()
            val memory = out === packageAccum
            if (!memory) out.close()
            if (currentWritten != currentExpected) {
                abandonCurrent()
                throw TransferException(400, "文件长度不符（期望 $currentExpected，实际 $currentWritten）")
            }
            if (!memory) {
                val uri = currentUri
                if (uri != null) {
                    publishSink(uri)
                    saved.add(currentName to uri)
                }
            }
            currentOut = null
            currentUri = null
            currentFile = null
        }

        fun abandon() {
            try {
                currentOut?.close()
            } catch (_: Exception) {
            }
            abandonCurrent()
            currentOut = null
            for (pair in saved) {
                try {
                    context.contentResolver.delete(pair.second, null, null)
                } catch (_: Exception) {
                }
            }
            saved.clear()
        }

        private fun abandonCurrent() {
            val uri = currentUri
            val file = currentFile
            currentUri = null
            currentFile = null
            if (uri != null) {
                try {
                    context.contentResolver.delete(uri, null, null)
                } catch (_: Exception) {
                }
            }
            if (file != null) {
                try {
                    file.delete()
                } catch (_: Exception) {
                }
            }
        }
    }

    private fun createPublicSink(fileName: String, mime: String): Triple<Uri, OutputStream, File?> {
        val safeName = sanitizeFileName(fileName)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues()
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName)
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime)
            values.put(MediaStore.MediaColumns.IS_PENDING, 1)
            val collection: Uri
            when {
                mime.startsWith("image/") -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/随造",
                    )
                    collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                }
                mime.startsWith("video/") -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_MOVIES + "/随造",
                    )
                    collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                }
                else -> {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + "/随造",
                    )
                    collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI
                }
            }
            val uri =
                context.contentResolver.insert(collection, values)
                    ?: throw TransferException(500, "无法创建保存位置")
            val out =
                context.contentResolver.openOutputStream(uri)
                    ?: run {
                        try {
                            context.contentResolver.delete(uri, null, null)
                        } catch (_: Exception) {
                        }
                        throw TransferException(500, "无法写入保存位置")
                    }
            return Triple(uri, out, null)
        }
        // FileProvider in this app only maps cache/share (no new XML in this lane).
        val dir = File(context.cacheDir, "share")
        if (!dir.exists() && !dir.mkdirs()) {
            throw TransferException(500, "无法创建保存目录")
        }
        val file = File(dir, uniqueLocalName(dir, safeName))
        val out = FileOutputStream(file)
        val uri =
            FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        return Triple(uri, out, file)
    }

    private fun publishSink(uri: Uri) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && uri.authority?.contains("media") == true) {
            val values = ContentValues()
            values.put(MediaStore.MediaColumns.IS_PENDING, 0)
            context.contentResolver.update(uri, values, null, null)
        }
    }

    private fun uniqueLocalName(dir: File, fileName: String): String {
        val dot = fileName.lastIndexOf('.')
        val stem = if (dot > 0) fileName.substring(0, dot) else fileName
        val ext = if (dot > 0) fileName.substring(dot) else ""
        var candidate = fileName
        var i = 1
        while (File(dir, candidate).exists()) {
            candidate = "$stem-$i$ext"
            i++
        }
        return candidate
    }

    private class TransferSession(
        val role: Role,
        val transferId: String,
        val token: String,
        var fileName: String,
        var totalBytes: Long,
        var sha256: String,
        val kind: String,
        var packageBytes: ByteArray?,
        val sendItems: List<SendItem>,
        val joinPayload: JSONObject,
        val joinText: String,
        val serverSocket: ServerSocket? = null,
        var clientSocket: WebSocket? = null,
        var state: String,
        val closed: AtomicBoolean = AtomicBoolean(false),
        var catalogApps: JSONArray = JSONArray(),
        val fulfillLatch: CountDownLatch = CountDownLatch(0),
        var pickedId: String = "",
    ) {
        fun closeAll() {
            if (!closed.compareAndSet(false, true)) return
            fulfillLatch.countDown()
            serverSocket?.closeQuietly()
            clientSocket?.cancel()
        }
    }

    private class TransferException(val status: Int, message: String) : Exception(message)

    companion object {
        private const val TAG = "PocketPkgTransfer"
        private const val MAX_PACKAGE_BYTES = 4 * 1024 * 1024
        private const val MAX_FILE_BYTES = 2_000_000_000L
        private const val CHUNK_BINARY_BYTES = 64 * 1024 - 1
        private const val MAX_FRAME_BYTES = 64 * 1024
        private const val JOIN_PREFIX = "sepzok-transfer:v1:"
        private val NSD_SERVICE_TYPES =
            listOf("_sepzok-xfer._tcp.")
        private const val PROTO_TXT = "2"
        private const val KIND_FILE = "file"
        /** Wire kind shared with desktop / browser nearby host (TransferKind). */
        private const val KIND_POCKET_APP = "pocket-app"
        /** Older APKs still advertise this join kind; accept and normalize. */
        private const val KIND_POCKET_APP_LEGACY = "sepzok-app"
        private const val KIND_PICK = "pick"
        private const val MAX_PICK_APPS = 80
        private const val WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

        fun normalizeTransferKind(kind: String): String {
            val raw = kind.trim()
            return if (raw == KIND_POCKET_APP_LEGACY) KIND_POCKET_APP else raw
        }

        fun isAppPackageKind(kind: String): Boolean {
            val k = normalizeTransferKind(kind)
            return k == KIND_POCKET_APP
        }

        fun encodeJoinText(payload: JSONObject): String {
            val json = payload.toString().toByteArray(StandardCharsets.UTF_8)
            val b64 =
                Base64.encodeToString(json, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
            return "$JOIN_PREFIX$b64"
        }

        fun parseJoinText(joinText: String): JSONObject {
            val raw = joinText.trim()
            if (!raw.startsWith(JOIN_PREFIX)) {
                throw TransferException(400, "无效的传包加入信息")
            }
            val prefix = JOIN_PREFIX
            val b64 = raw.removePrefix(prefix)
            val bytes =
                try {
                    Base64.decode(b64, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
                } catch (_: Exception) {
                    throw TransferException(400, "joinText 解码失败")
                }
            return try {
                JSONObject(String(bytes, StandardCharsets.UTF_8))
            } catch (_: Exception) {
                throw TransferException(400, "joinText JSON 无效")
            }
        }

        fun catalogHasId(apps: JSONArray, id: String): Boolean {
            for (i in 0 until apps.length()) {
                if (apps.optJSONObject(i)?.optString("id") == id) return true
            }
            return false
        }

        fun sha256Hex(bytes: ByteArray): String {
            val dig = MessageDigest.getInstance("SHA-256").digest(bytes)
            return dig.joinToString("") { "%02x".format(it) }
        }

        fun sanitizeFileName(name: String): String {
            val base = name.substringAfterLast('/').substringAfterLast('\\').trim()
            val cleaned = base.replace(Regex("[\\x00-\\x1f]"), "_")
            return cleaned.ifEmpty { "file" }.take(120)
        }
    }

    private class WsConnection(
        private val socket: Socket,
        private val input: DataInputStream,
        private val output: BufferedOutputStream,
    ) {
        fun sendText(text: String) {
            sendFrame(0x81, text.toByteArray(StandardCharsets.UTF_8))
        }

        fun sendBinary(payload: ByteArray) {
            sendFrame(0x82, payload)
        }

        private fun sendFrame(opcode: Int, payload: ByteArray) {
            val len = payload.size
            if (len > MAX_FRAME_BYTES) throw IOException("frame too large")
            val header =
                when {
                    len < 126 -> byteArrayOf(opcode.toByte(), len.toByte())
                    len <= 0xFFFF -> {
                        byteArrayOf(
                            opcode.toByte(),
                            126,
                            ((len shr 8) and 0xff).toByte(),
                            (len and 0xff).toByte(),
                        )
                    }
                    else -> {
                        val hdr = ByteArray(10)
                        hdr[0] = opcode.toByte()
                        hdr[1] = 127
                        var n = len.toLong()
                        for (i in 9 downTo 2) {
                            hdr[i] = (n and 0xff).toByte()
                            n = n shr 8
                        }
                        hdr
                    }
                }
            synchronized(output) {
                output.write(header)
                output.write(payload)
                output.flush()
            }
        }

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
                if (payloadLen > MAX_FRAME_BYTES + 1024) throw IOException("payload too large")
                val mask = if (masked) ByteArray(4).also { input.readFully(it) } else null
                val payload = ByteArray(payloadLen.toInt())
                input.readFully(payload)
                if (mask != null) {
                    for (i in payload.indices) {
                        payload[i] = (payload[i].toInt() xor mask[i % 4].toInt()).toByte()
                    }
                }
                when (opcode) {
                    0x1 -> return String(payload, StandardCharsets.UTF_8)
                    0x8 -> return null
                    0x9 -> {
                        val hdr = byteArrayOf(0x8a.toByte(), payload.size.toByte())
                        synchronized(output) {
                            output.write(hdr)
                            output.write(payload)
                            output.flush()
                        }
                    }
                    else -> Unit
                }
            }
        }

        companion object {
            fun handshake(socket: Socket): WsConnection? {
                val rawIn = BufferedInputStream(socket.getInputStream())
                val out = BufferedOutputStream(socket.getOutputStream())
                val headerBytes = ByteArrayOutputStream()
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
                }
                val headers = headerBytes.toString(StandardCharsets.US_ASCII.name())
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
