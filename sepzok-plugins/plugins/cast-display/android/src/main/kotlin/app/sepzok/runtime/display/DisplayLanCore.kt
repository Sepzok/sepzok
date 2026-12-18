package app.sepzok.runtime.display

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import app.sepzok.runtime.lan.LanCore
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import org.json.JSONObject

/**
 * Phone-hosted HTTP for 投到大屏 on the same Wi-Fi.
 * Contract matches cloud /v1/display routes; package bytes stay on LAN.
 */
class DisplayLanCore(private val context: Context) {
    private val lock = Any()
    private val executor = Executors.newCachedThreadPool()
    private val running = AtomicBoolean(false)

    private var lanServer: ServerSocket? = null
    private var loopServer: ServerSocket? = null
    private var lanIp: String? = null
    private var port: Int = 0
    private var landingHtml = FALLBACK_LANDING
    private var guestHtml = FALLBACK_GUEST
    private var claimHtml = FALLBACK_CLAIM
    private var room: DisplayRoom? = null
    private var desk: DisplayLanAuth.Desk? = null

    fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body =
                if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" -> ok(JSONObject().put("available", detectAvailable()))
                "start" -> ok(start(body))
                "status" -> ok(status())
                "http" -> httpProxy(body)
                "takeIncoming" -> ok(takeIncomingFile())
                "stop" -> {
                    stop()
                    ok(JSONObject().put("ok", true))
                }
                else -> err(400, "未知大屏方法：$method")
            }
        } catch (e: DisplayHttpException) {
            err(e.status, e.message ?: "大屏失败")
        } catch (e: Throwable) {
            Log.e(TAG, "displayLanRpc failed", e)
            err(500, e.message ?: "同一 Wi-Fi 大屏异常")
        }
    }

    fun shutdown() {
        stop()
    }

    private fun detectAvailable(): Boolean {
        return LanCore.detectLanIpv4() != null
    }

    private fun start(body: JSONObject): JSONObject {
        val ip =
            LanCore.detectLanIpv4()
                ?: throw DisplayHttpException(503, "no_wifi", "现在没有同一 Wi-Fi，这条路不可用")
        synchronized(lock) {
            if (running.get()) stopLocked()
            if (body.has("landingHtml")) landingHtml = body.optString("landingHtml", landingHtml)
            if (body.has("guestHtml")) guestHtml = body.optString("guestHtml", guestHtml)
            if (body.has("claimHtml")) claimHtml = body.optString("claimHtml", claimHtml)
            room = null
            desk = null
            val p = DISPLAY_LAN_PORT
            val lan =
                try {
                    ServerSocket(p, 50, InetAddress.getByName(ip))
                } catch (_: java.net.BindException) {
                    throw DisplayHttpException(503, "port_busy", "这台手机的投屏端口正被占用，请稍后再试")
                }
            val loop =
                try {
                    ServerSocket(p, 50, InetAddress.getByName("127.0.0.1"))
                } catch (_: java.net.BindException) {
                    try {
                        lan.close()
                    } catch (_: Throwable) {
                    }
                    throw DisplayHttpException(503, "port_busy", "这台手机的投屏端口正被占用，请稍后再试")
                }
            lanServer = lan
            loopServer = loop
            lanIp = ip
            port = p
            val created = DisplayRooms.createBlank()
            room = created
            desk = DisplayLanAuth.Desk(DisplayRooms.randomDeskCode())
            running.set(true)
            accept(lan)
            accept(loop)
            return JSONObject()
                .put("lanUrl", "http://$ip:$p/display")
                .put("loopbackUrl", "http://127.0.0.1:$p")
                .put("port", p)
        }
    }

    private fun httpProxy(body: JSONObject): String {
        if (!running.get()) {
            return err(503, "同一 Wi-Fi 大屏尚未打开")
        }
        val method = body.optString("method", "GET").uppercase()
        val path = body.optString("path")
        if (path.isEmpty()) return err(400, "缺少 path")
        val headers = linkedMapOf<String, String>()
        val headerObj = body.optJSONObject("headers")
        if (headerObj != null) {
            val keys = headerObj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                headers[key.lowercase()] = headerObj.optString(key)
            }
        }
        val query = linkedMapOf<String, String>()
        val qIndex = path.indexOf('?')
        val pathname = if (qIndex >= 0) path.substring(0, qIndex) else path
        if (qIndex >= 0) {
            for (pair in path.substring(qIndex + 1).split("&")) {
                val eq = pair.indexOf('=')
                if (eq < 0) continue
                query[decode(pair.substring(0, eq))] = decode(pair.substring(eq + 1))
            }
        }
        val req =
            HttpReq(
                method,
                pathname,
                query,
                headers,
                body.optString("body"),
            )
        return try {
            val raw = String(dispatch(req), StandardCharsets.UTF_8)
            val split = raw.indexOf("\r\n\r\n")
            val head = if (split < 0) raw else raw.substring(0, split)
            val payload = if (split < 0) "" else raw.substring(split + 4)
            val status =
                head.lineSequence().firstOrNull()
                    ?.split(" ")
                    ?.getOrNull(1)
                    ?.toIntOrNull()
                    ?: 500
            val parsed =
                if (payload.isBlank()) JSONObject()
                else
                    try {
                        JSONObject(payload)
                    } catch (_: Exception) {
                        JSONObject().put("message", payload)
                    }
            JSONObject()
                .put("ok", status in 200..299)
                .put("status", status)
                .put("body", parsed)
                .toString()
        } catch (e: DisplayHttpException) {
            err(e.status, e.message ?: "失败")
        }
    }

    private fun status(): JSONObject {
        synchronized(lock) {
            val current = room
            val currentDesk = desk
            if (current != null) DisplayRooms.expireStale(current)
            val claimed = currentDesk?.session != null
            val out =
                JSONObject()
                    .put("available", detectAvailable())
                    .put("listening", running.get())
                    .put("lanUrl", lanIp?.let { "http://$it:$port/display" })
                    .put("loopbackUrl", if (port > 0) "http://127.0.0.1:$port" else JSONObject.NULL)
                    .put("port", port)
                    .put("claimNonce", current?.claimNonce)
                    .put("phase", current?.let { DisplayRooms.phase(it) } ?: "idle")
            if (current != null && claimed) out.put("roomCode", current.code)
            if (
                currentDesk != null &&
                    !claimed &&
                    currentDesk.failures < DisplayLanAuth.DESK_FAIL_LIMIT
            ) {
                out.put("deskCode", currentDesk.code)
            }
            return out
        }
    }

    private fun stop() {
        synchronized(lock) { stopLocked() }
    }

    private fun stopLocked() {
        running.set(false)
        try {
            lanServer?.close()
        } catch (_: Exception) {
        }
        try {
            loopServer?.close()
        } catch (_: Exception) {
        }
        lanServer = null
        loopServer = null
        lanIp = null
        port = 0
        room = null
        desk = null
    }

    private fun accept(server: ServerSocket) {
        executor.execute {
            while (running.get() && !server.isClosed) {
                try {
                    val socket = server.accept()
                    executor.execute { handle(socket) }
                } catch (_: Exception) {
                    if (!running.get()) return@execute
                }
            }
        }
    }

    private fun handle(socket: Socket) {
        try {
            socket.soTimeout = 15_000
            val input = BufferedInputStream(socket.getInputStream())
            val req = readRequest(input) ?: return
            val res = dispatch(req)
            val out = BufferedOutputStream(socket.getOutputStream())
            out.write(res)
            out.flush()
        } catch (e: Exception) {
            Log.w(TAG, "display http", e)
        } finally {
            try {
                socket.close()
            } catch (_: Exception) {
            }
        }
    }

    private data class HttpReq(
        val method: String,
        val path: String,
        val query: Map<String, String>,
        val headers: Map<String, String>,
        val body: String,
    )

    private fun readRequest(input: BufferedInputStream): HttpReq? {
        val headerBytes = ByteArrayOutputStream()
        var prev = -1
        while (true) {
            val b = input.read()
            if (b < 0) return null
            headerBytes.write(b)
            if (prev == '\r'.code && b == '\n'.code) {
                val arr = headerBytes.toByteArray()
                if (arr.size >= 4 &&
                    arr[arr.size - 4] == '\r'.code.toByte() &&
                    arr[arr.size - 3] == '\n'.code.toByte() &&
                    arr[arr.size - 2] == '\r'.code.toByte() &&
                    arr[arr.size - 1] == '\n'.code.toByte()
                ) {
                    break
                }
            }
            prev = b
            if (headerBytes.size() > 64 * 1024) return null
        }
        val headerText = String(headerBytes.toByteArray(), StandardCharsets.US_ASCII)
        val lines = headerText.split("\r\n")
        if (lines.isEmpty()) return null
        val parts = lines[0].split(" ")
        if (parts.size < 2) return null
        val method = parts[0].uppercase()
        val rawPath = parts[1]
        val qIndex = rawPath.indexOf('?')
        val path = if (qIndex >= 0) rawPath.substring(0, qIndex) else rawPath
        val query = linkedMapOf<String, String>()
        if (qIndex >= 0) {
            for (pair in rawPath.substring(qIndex + 1).split("&")) {
                val eq = pair.indexOf('=')
                if (eq < 0) continue
                query[decode(pair.substring(0, eq))] = decode(pair.substring(eq + 1))
            }
        }
        val headers = linkedMapOf<String, String>()
        for (i in 1 until lines.size) {
            val line = lines[i]
            val colon = line.indexOf(':')
            if (colon < 0) continue
            headers[line.substring(0, colon).trim().lowercase()] = line.substring(colon + 1).trim()
        }
        val length = headers["content-length"]?.toIntOrNull() ?: 0
        val bodyBytes = ByteArray(length.coerceAtMost(PACKAGE_READ_CAP))
        var read = 0
        while (read < bodyBytes.size) {
            val n = input.read(bodyBytes, read, bodyBytes.size - read)
            if (n < 0) break
            read += n
        }
        val body = String(bodyBytes, 0, read, StandardCharsets.UTF_8)
        return HttpReq(method, path, query, headers, body)
    }

    private fun decode(value: String): String {
        return URLDecoder.decode(value, "UTF-8")
    }

    private fun dispatch(req: HttpReq): ByteArray {
        if (req.method == "OPTIONS") {
            return httpBytes(204, "text/plain; charset=utf-8", ByteArray(0))
        }
        return try {
            when {
                req.method == "GET" && req.path == "/ready" ->
                    json(JSONObject().put("ok", true).put("listening", running.get()))
                req.method == "GET" && (req.path == "/" || req.path == "/display" || req.path == "/v1/display") ->
                    html(landingHtml)
                req.method == "POST" && req.path == "/v1/display/rooms" ->
                    jsonErr(403, "forbidden", "建房只在手机上开始")
                req.method == "POST" && req.path == "/v1/display/desk" -> claimDesk(req)
                req.path.startsWith("/v1/display/r/") -> roomRoute(req)
                req.path.startsWith("/v1/display/request/") -> requestRoute(req)
                req.path.startsWith("/v1/display/claim/") -> claimRoute(req)
                else -> jsonErr(404, "not_found", "没有这个大屏")
            }
        } catch (e: DisplayHttpException) {
            jsonErr(e.status, e.code, e.message ?: "失败")
        }
    }

    private fun roomRoute(req: HttpReq): ByteArray {
        val rest = req.path.removePrefix("/v1/display/r/")
        val slash = rest.indexOf('/')
        val code = if (slash < 0) rest else rest.substring(0, slash)
        val tail = if (slash < 0) "" else rest.substring(slash)
        val room = loadRoom(code)
        return when {
            req.method == "GET" && tail.isEmpty() -> html(fillGuest(room))
            req.method == "GET" && tail == "/state" -> {
                val owner = ownerOf(req, room)
                json(DisplayRooms.publicState(room, owner == room.ownerToken))
            }
            req.method == "GET" && tail == "/qr.svg" -> {
                if (ownerOf(req, room) != room.ownerToken) {
                    throw DisplayHttpException(403, "forbidden", "只有这台大屏能看二维码")
                }
                if (DisplayRooms.phase(room) == "occupied") {
                    throw DisplayHttpException(404, "occupied", "投屏进行中")
                }
                httpBytes(
                    200,
                    "image/svg+xml; charset=utf-8",
                    DisplayLanAuth.qrSvg(room.claimNonce).toByteArray(StandardCharsets.UTF_8),
                )
            }
            req.method == "POST" && tail == "/request" -> {
                val created = synchronized(lock) { DisplayRooms.applyCreateRequest(room) }
                json(
                    JSONObject()
                        .put("ok", true)
                        .put("requestId", created.requestId)
                        .put("matchCode", created.matchCode),
                )
            }
            req.method == "POST" && tail == "/approve" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyApprove(room, ownerOf(req, room), body.optString("requestId"))
                }
                json(JSONObject().put("ok", true).put("status", "occupied"))
            }
            req.method == "POST" && tail == "/deny" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyDeny(room, ownerOf(req, room), body.optString("requestId"))
                }
                json(JSONObject().put("ok", true))
            }
            req.method == "PUT" && tail == "/package" -> {
                val body = jsonBody(req.body)
                val text =
                    if (body.has("packageText")) body.optString("packageText") else body.toString()
                synchronized(lock) {
                    DisplayRooms.applyPutPackage(room, claimOf(req), text, body.optString("appName"))
                }
                json(JSONObject().put("ok", true).put("appName", room.appName))
            }
            req.method == "POST" && tail == "/package/begin" -> {
                val body = jsonBody(req.body)
                val uploadId =
                    synchronized(lock) {
                        DisplayRooms.applyBeginPackage(
                            room,
                            claimOf(req),
                            body.optInt("bytes"),
                        )
                    }
                json(
                    JSONObject()
                        .put("ok", true)
                        .put("uploadId", uploadId)
                        .put("chunkSize", DisplayRooms.PACKAGE_CHUNK_CHARS),
                )
            }
            req.method == "POST" && tail == "/package/chunk" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyPutChunk(
                        room,
                        claimOf(req),
                        body.optString("uploadId"),
                        body.optInt("index"),
                        body.optInt("total"),
                        body.optString("data"),
                    )
                }
                json(JSONObject().put("ok", true))
            }
            req.method == "POST" && tail == "/package/commit" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyCommitPackage(
                        room,
                        claimOf(req),
                        body.optString("uploadId"),
                        body.optString("appName"),
                    )
                }
                json(JSONObject().put("ok", true).put("appName", room.appName))
            }
            req.method == "GET" && tail == "/package" -> {
                val ticket = req.query["ticket"].orEmpty()
                val owner = ownerOf(req, room)
                val ok = (ticket.isNotEmpty() && ticket == room.packageTicket) || owner == room.ownerToken
                if (!ok) throw DisplayHttpException(403, "forbidden", "不能拉取这个应用")
                val pack = room.packageText ?: throw DisplayHttpException(404, "not_found", "还没有应用包")
                json(
                    JSONObject()
                        .put("ok", true)
                        .put("packageText", pack)
                        .put("appName", room.appName),
                )
            }
            req.method == "POST" && tail == "/heartbeat" -> {
                synchronized(lock) { DisplayRooms.applyHeartbeat(room, claimOf(req)) }
                json(JSONObject().put("ok", true))
            }
            req.method == "POST" && tail == "/release" -> {
                synchronized(lock) { DisplayRooms.applyRelease(room, claimOf(req)) }
                json(
                    JSONObject()
                        .put("ok", true)
                        .put("code", room.code)
                        .put("claimNonce", room.claimNonce),
                )
            }
            req.method == "POST" && tail == "/xfer/begin" -> {
                val body = jsonBody(req.body)
                val uploadId =
                    synchronized(lock) {
                        DisplayRooms.applyBeginXfer(
                            room,
                            claimOf(req),
                            ownerOf(req, room),
                            body.optString("kind"),
                            body.optString("direction"),
                            body.optString("name"),
                            body.optString("appId"),
                            body.optJSONArray("files") ?: org.json.JSONArray(),
                        )
                    }
                json(JSONObject().put("ok", true).put("uploadId", uploadId))
            }
            req.method == "POST" && tail == "/xfer/chunk" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyPutXferChunk(
                        room,
                        claimOf(req),
                        ownerOf(req, room),
                        body.optString("uploadId"),
                        body.optString("path"),
                        body.optInt("index"),
                        body.optInt("total"),
                        body.optString("data"),
                    )
                }
                json(JSONObject().put("ok", true))
            }
            req.method == "POST" && tail == "/xfer/commit" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyCommitXfer(
                        room,
                        claimOf(req),
                        ownerOf(req, room),
                        body.optString("uploadId"),
                    )
                }
                json(JSONObject().put("ok", true))
            }
            req.method == "GET" && tail == "/xfer/file" -> {
                val uploadId = req.query["uploadId"].orEmpty()
                val path = req.query["path"].orEmpty()
                val ticket = req.query["ticket"].orEmpty()
                val xfer = room.xfer
                val ok =
                    (ticket.isNotEmpty() && xfer != null && ticket == xfer.ticket) ||
                        ownerOf(req, room) == room.ownerToken ||
                        claimOf(req) == room.occupierClaimToken
                if (!ok) throw DisplayHttpException(403, "forbidden", "不能拉取这份文件")
                val data = DisplayRooms.readXferFile(room, uploadId, path)
                json(JSONObject().put("ok", true).put("data", data))
            }
            req.method == "POST" && tail == "/xfer/ack" -> {
                val body = jsonBody(req.body)
                synchronized(lock) {
                    DisplayRooms.applyAckXfer(
                        room,
                        claimOf(req),
                        ownerOf(req, room),
                        body.optString("uploadId"),
                    )
                }
                json(JSONObject().put("ok", true))
            }
            else -> jsonErr(404, "not_found", "没有这个大屏")
        }
    }

    private fun requestRoute(req: HttpReq): ByteArray {
        if (req.method != "GET") return jsonErr(405, "bad_request", "方法不对")
        val id = req.path.removePrefix("/v1/display/request/")
        val found =
            synchronized(lock) {
                val current = room ?: return@synchronized null
                DisplayRooms.expireStale(current)
                current.requests.find { it.requestId == id }
            } ?: throw DisplayHttpException(404, "not_found", "没有这条申请")
        return json(DisplayRooms.publicRequest(found))
    }

    private fun claimRoute(req: HttpReq): ByteArray {
        val code = req.path.removePrefix("/v1/display/claim/")
        val current = loadRoom(code)
        val occupied = DisplayRooms.phase(current) == "occupied"
        val html =
            claimHtml
                .replace("__CODE__", current.code)
                .replace("用随造打开", if (occupied) "已经有人在用" else "用随造打开")
        return html(html)
    }

    private fun takeIncomingFile(): JSONObject {
        data class Incoming(val raw: String, val encoding: String, val fileName: String, val uploadId: String, val claim: String)
        val incoming =
            synchronized(lock) {
                val current = room ?: return JSONObject().put("kind", JSONObject.NULL)
                DisplayRooms.expireStale(current)
                val xfer = current.xfer ?: return JSONObject().put("kind", JSONObject.NULL)
                if (xfer.kind != "file" || xfer.direction != "to-phone" || xfer.status != "ready") {
                    return JSONObject().put("kind", JSONObject.NULL)
                }
                val path = xfer.files.keys.firstOrNull() ?: return JSONObject().put("kind", JSONObject.NULL)
                val slot = xfer.files[path] ?: return JSONObject().put("kind", JSONObject.NULL)
                Incoming(
                    raw = DisplayRooms.readXferFile(current, xfer.uploadId, path),
                    encoding = slot.encoding,
                    fileName = path.substringAfterLast('/').ifBlank { xfer.name.ifBlank { "file" } },
                    uploadId = xfer.uploadId,
                    claim = current.occupierClaimToken.orEmpty(),
                )
            }
        val bytes =
            if (incoming.encoding == "base64") {
                Base64.decode(incoming.raw, Base64.DEFAULT)
            } else {
                incoming.raw.toByteArray(StandardCharsets.UTF_8)
            }
        val saved = writePublicFile(incoming.fileName, bytes)
        synchronized(lock) {
            val current = room
            if (current != null) {
                try {
                    DisplayRooms.applyAckXfer(current, incoming.claim, "", incoming.uploadId)
                } catch (_: DisplayHttpException) {
                }
            }
        }
        return JSONObject()
            .put("kind", "file")
            .put("fileName", saved.first)
            .put("where", saved.second)
    }

    private fun writePublicFile(fileName: String, bytes: ByteArray): Pair<String, String> {
        val safe = fileName.replace(Regex("[\\\\/:*?\"<>|]"), "_").ifBlank { "file" }
        val mime = mimeFor(safe)
        val where = if (mime.startsWith("image/")) "pictures" else "downloads"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues()
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, safe)
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime)
            values.put(MediaStore.MediaColumns.IS_PENDING, 1)
            val collection =
                if (mime.startsWith("image/")) {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_PICTURES + "/随造",
                    )
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                } else {
                    values.put(
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + "/随造",
                    )
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI
                }
            val uri =
                context.contentResolver.insert(collection, values)
                    ?: throw DisplayHttpException(500, "save_failed", "存不到这台手机")
            try {
                context.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                    ?: throw DisplayHttpException(500, "save_failed", "存不到这台手机")
                val done = ContentValues()
                done.put(MediaStore.MediaColumns.IS_PENDING, 0)
                context.contentResolver.update(uri, done, null, null)
            } catch (e: Throwable) {
                try {
                    context.contentResolver.delete(uri, null, null)
                } catch (_: Throwable) {
                }
                throw e
            }
            return Pair(safe, where)
        }
        val dir = File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "随造")
        if (!dir.exists() && !dir.mkdirs()) {
            throw DisplayHttpException(500, "save_failed", "存不到这台手机")
        }
        val file = File(dir, safe)
        FileOutputStream(file).use { it.write(bytes) }
        return Pair(safe, "downloads")
    }

    private fun mimeFor(name: String): String {
        val lower = name.lowercase()
        return when {
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".gif") -> "image/gif"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".heic") -> "image/heic"
            lower.endsWith(".pdf") -> "application/pdf"
            lower.endsWith(".txt") || lower.endsWith(".md") -> "text/plain"
            else -> "application/octet-stream"
        }
    }

    private fun claimDesk(req: HttpReq): ByteArray {
        val body = jsonBody(req.body)
        val result =
            synchronized(lock) {
                val current = room ?: throw DisplayHttpException(404, "not_found", "没有这个大屏")
                val currentDesk = desk ?: throw DisplayHttpException(404, "not_found", "没有这个大屏")
                DisplayLanAuth.claim(
                    currentDesk,
                    body.optString("deskCode"),
                    current.code,
                    DisplayRooms.randomToken(24),
                )
            }
        return when (result) {
            is DisplayLanAuth.ClaimResult.Ok -> {
                val payload =
                    JSONObject()
                        .put("ok", true)
                        .put("code", result.roomCode)
                        .toString()
                        .toByteArray(StandardCharsets.UTF_8)
                httpBytes(200, "application/json; charset=utf-8", payload, result.setCookieHeader)
            }
            is DisplayLanAuth.ClaimResult.Reject -> jsonErr(result.status, result.error, result.message)
        }
    }

    private fun loadRoom(codeRaw: String): DisplayRoom {
        val code = codeRaw.lowercase()
        if (!DisplayRooms.isCode(code)) {
            throw DisplayHttpException(404, "not_found", "没有这个大屏")
        }
        synchronized(lock) {
            val current = room ?: throw DisplayHttpException(404, "not_found", "没有这个大屏")
            DisplayRooms.expireStale(current)
            if (current.code != code && current.claimNonce != code) {
                throw DisplayHttpException(404, "not_found", "没有这个大屏")
            }
            return current
        }
    }

    private fun fillGuest(current: DisplayRoom): String {
        val ip = lanIp ?: "127.0.0.1"
        val claim = "http://$ip:$port/display"
        return guestHtml
            .replace("__CODE__", current.code)
            .replace("__CLAIM_URL__", claim)
    }

    private fun ownerOf(req: HttpReq, room: DisplayRoom): String {
        val session = synchronized(lock) { desk?.session }
        return DisplayLanAuth.presentedOwner(
            req.headers[DisplayLanAuth.OWNER_HEADER].orEmpty(),
            req.headers["cookie"],
            session,
            room.ownerToken,
        )
    }

    private fun claimOf(req: HttpReq): String {
        return req.headers[DisplayLanAuth.CLAIM_HEADER].orEmpty().trim()
    }

    private fun jsonBody(raw: String): JSONObject {
        if (raw.isBlank()) return JSONObject()
        return try {
            JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
    }

    private fun html(text: String): ByteArray {
        return httpBytes(200, "text/html; charset=utf-8", text.toByteArray(StandardCharsets.UTF_8))
    }

    private fun json(obj: JSONObject): ByteArray {
        return httpBytes(
            200,
            "application/json; charset=utf-8",
            obj.toString().toByteArray(StandardCharsets.UTF_8),
        )
    }

    private fun jsonErr(status: Int, code: String, message: String): ByteArray {
        val body =
            JSONObject()
                .put("ok", false)
                .put("error", code)
                .put("message", message)
                .toString()
                .toByteArray(StandardCharsets.UTF_8)
        return httpBytes(status, "application/json; charset=utf-8", body)
    }

    private fun httpBytes(
        status: Int,
        contentType: String,
        body: ByteArray,
        extraHeaders: String = "",
    ): ByteArray {
        val reason =
            when (status) {
                200 -> "OK"
                204 -> "No Content"
                400 -> "Bad Request"
                403 -> "Forbidden"
                404 -> "Not Found"
                409 -> "Conflict"
                410 -> "Gone"
                413 -> "Payload Too Large"
                else -> "Error"
            }
        val head =
            buildString {
                append("HTTP/1.1 $status $reason\r\n")
                append("Content-Type: $contentType\r\n")
                append("Content-Length: ${body.size}\r\n")
                append("Connection: close\r\n")
                append("Cache-Control: no-store\r\n")
                if (extraHeaders.isNotEmpty()) append(extraHeaders)
                append("\r\n")
            }.toByteArray(StandardCharsets.US_ASCII)
        return head + body
    }

    private fun ok(body: JSONObject): String {
        return JSONObject().put("ok", true).put("status", 200).put("body", body).toString()
    }

    private fun err(status: Int, message: String): String {
        return JSONObject()
            .put("ok", false)
            .put("status", status)
            .put("body", JSONObject().put("error", message))
            .toString()
    }

    companion object {
        private const val TAG = "DisplayLan"
        const val DISPLAY_LAN_PORT = 8765
        private const val PACKAGE_READ_CAP = 4 * 1024 * 1024 + 64 * 1024
        private const val FALLBACK_LANDING =
            "<!doctype html><html><body><p>投到大屏</p></body></html>"
        private const val FALLBACK_GUEST =
            "<!doctype html><html><body><h1>投到大屏</h1><p>__CLAIM_URL__</p><p>__CODE__</p></body></html>"
        private const val FALLBACK_CLAIM =
            "<!doctype html><html><body><p>用随造打开 __CODE__</p></body></html>"
    }
}
