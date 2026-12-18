package app.sepzok.runtime.display

import java.security.SecureRandom
import java.util.Base64
import org.json.JSONArray
import org.json.JSONObject

class DisplayHttpException(
    val status: Int,
    val code: String,
    message: String,
) : Exception(message)

data class DisplayRequest(
    val requestId: String,
    val matchCode: String,
    val createdAt: Long,
    val expiresAt: Long,
    var status: String,
    var claimToken: String?,
)

data class PackageUpload(
    val uploadId: String,
    var total: Int,
    val chunks: MutableList<String?>,
    val createdAt: Long,
)

data class DisplayRoom(
    val roomId: String,
    val code: String,
    var claimNonce: String,
    val ownerToken: String,
    var packageTicket: String,
    var occupierClaimToken: String?,
    var packageText: String?,
    var appName: String,
    var lastHeartbeatAt: Long,
    val createdAt: Long,
    var updatedAt: Long,
    val requests: MutableList<DisplayRequest>,
    var packageUpload: PackageUpload? = null,
    var xfer: DisplayXfer? = null,
)

data class DisplayXferFile(
    var total: Int,
    val chunks: MutableList<String?>,
    val bytes: Int,
    val encoding: String = "utf8",
)

data class DisplayXfer(
    val uploadId: String,
    val kind: String,
    val direction: String,
    val name: String,
    val appId: String,
    var status: String,
    val ticket: String,
    val files: MutableMap<String, DisplayXferFile>,
    var createdAt: Long,
)

object DisplayRooms {
    const val REQUEST_TTL_MS = 30_000L
    const val SESSION_TTL_MS = 15L * 60_000L
    const val PACKAGE_MAX_BYTES = 32 * 1024 * 1024
    const val PACKAGE_CHUNK_CHARS = 16_000
    const val PACKAGE_MAX_CHUNKS = 4096
    const val PACKAGE_UPLOAD_TTL_MS = 120_000L
    const val XFER_CHUNK_CHARS = 16_000
    const val XFER_MAX_BYTES = 256 * 1024 * 1024
    private val rng = SecureRandom()
    private val CODE_RE = Regex("^[a-z0-9]{8}$")

    fun isCode(value: String): Boolean = CODE_RE.matches(value)

    fun randomToken(bytes: Int = 24): String {
        val buf = ByteArray(bytes)
        rng.nextBytes(buf)
        // java.util.Base64 so JVM unit tests do not need Android Base64 stubs.
        return Base64.getUrlEncoder().withoutPadding().encodeToString(buf)
    }

    fun randomDeskCode(): String {
        val n = rng.nextInt(100_000_000)
        return n.toString().padStart(8, '0')
    }

    fun randomCode(): String {
        val buf = ByteArray(5)
        rng.nextBytes(buf)
        return buf.joinToString("") { b -> "%02x".format(b) }.take(8)
    }

    fun createBlank(): DisplayRoom {
        val now = System.currentTimeMillis()
        return DisplayRoom(
            roomId = "d_${randomToken(10)}",
            code = randomCode(),
            claimNonce = randomCode(),
            ownerToken = randomToken(32),
            packageTicket = randomToken(16),
            occupierClaimToken = null,
            packageText = null,
            appName = "",
            lastHeartbeatAt = 0,
            createdAt = now,
            updatedAt = now,
            requests = mutableListOf(),
        )
    }

    fun expireStale(room: DisplayRoom, now: Long = System.currentTimeMillis()) {
        for (row in room.requests) {
            if (row.status == "pending" && row.expiresAt <= now) {
                row.status = "expired"
                row.claimToken = null
            }
        }
        val token = room.occupierClaimToken
        if (
            !token.isNullOrEmpty() &&
            room.lastHeartbeatAt > 0 &&
            now - room.lastHeartbeatAt > SESSION_TTL_MS
        ) {
            room.occupierClaimToken = null
            room.packageText = null
            room.appName = ""
            room.lastHeartbeatAt = 0
            room.packageUpload = null
            room.xfer = null
        }
        val upload = room.packageUpload
        if (upload != null && now - upload.createdAt > PACKAGE_UPLOAD_TTL_MS) {
            room.packageUpload = null
        }
    }

    fun phase(room: DisplayRoom, now: Long = System.currentTimeMillis()): String {
        expireStale(room, now)
        if (!room.occupierClaimToken.isNullOrEmpty()) return "occupied"
        if (room.requests.any { it.status == "pending" && it.expiresAt > now }) return "pending"
        return "waiting"
    }

    fun nextMatchCode(room: DisplayRoom, now: Long = System.currentTimeMillis()): String {
        val used =
            room.requests
                .filter { it.status == "pending" && it.expiresAt > now }
                .map { it.matchCode }
                .toSet()
        repeat(80) {
            val n = rng.nextInt(10000)
            val code = n.toString().padStart(4, '0')
            if (!used.contains(code)) return code
        }
        throw DisplayHttpException(503, "match_exhausted", "待确认太多，请稍后再试")
    }

    fun publicState(room: DisplayRoom, includeOwner: Boolean): JSONObject {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        val phase = phase(room, now)
        val pending = JSONArray()
        for (row in room.requests) {
            if (row.status == "pending" && row.expiresAt > now) {
                val item = JSONObject().put("matchCode", row.matchCode)
                if (includeOwner) item.put("requestId", row.requestId)
                pending.put(item)
            }
        }
        val out =
            JSONObject()
                .put("ok", true)
                .put("status", phase)
                .put("code", room.code)
                .put("pending", pending)
        if (phase == "occupied") {
            out.put("appName", room.appName)
            out.put("hasPackage", !room.packageText.isNullOrEmpty())
            if (includeOwner) out.put("packageTicket", room.packageTicket)
            val xfer = room.xfer
            if (xfer != null) {
                val files = JSONArray()
                var totalBytes = 0
                var receivedBytes = 0
                for ((path, slot) in xfer.files) {
                    files.put(
                        JSONObject()
                            .put("path", path)
                            .put("bytes", slot.bytes)
                            .put("encoding", slot.encoding),
                    )
                    totalBytes += slot.bytes
                    if (xfer.status == "ready") {
                        receivedBytes += slot.bytes
                    } else if (slot.total > 0) {
                        val done = slot.chunks.count { it != null }
                        receivedBytes += ((slot.bytes.toLong() * done) / slot.total).toInt()
                    }
                }
                out.put(
                    "xfer",
                    JSONObject()
                        .put("uploadId", xfer.uploadId)
                        .put("kind", xfer.kind)
                        .put("direction", xfer.direction)
                        .put("name", xfer.name)
                        .put("appId", xfer.appId)
                        .put("status", xfer.status)
                        .put("files", files)
                        .put("ticket", xfer.ticket)
                        .put("receivedBytes", receivedBytes)
                        .put("totalBytes", totalBytes),
                )
            }
        } else if (includeOwner) {
            out.put("claimNonce", room.claimNonce)
        }
        return out
    }

    fun publicRequest(row: DisplayRequest): JSONObject {
        val now = System.currentTimeMillis()
        var status = row.status
        if (status == "pending" && row.expiresAt <= now) status = "expired"
        val out =
            JSONObject()
                .put("ok", true)
                .put("requestId", row.requestId)
                .put("matchCode", row.matchCode)
                .put("status", status)
        if (status == "approved" && !row.claimToken.isNullOrEmpty()) {
            out.put("claimToken", row.claimToken)
        }
        return out
    }

    fun applyCreateRequest(room: DisplayRoom): DisplayRequest {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (!room.occupierClaimToken.isNullOrEmpty()) {
            throw DisplayHttpException(409, "occupied", "已经有人在用")
        }
        val req =
            DisplayRequest(
                requestId = "q_${randomToken(12)}",
                matchCode = nextMatchCode(room, now),
                createdAt = now,
                expiresAt = now + REQUEST_TTL_MS,
                status = "pending",
                claimToken = null,
            )
        room.requests.add(req)
        room.updatedAt = now
        return req
    }

    fun applyApprove(room: DisplayRoom, ownerToken: String, requestId: String): String {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (ownerToken.isEmpty() || ownerToken != room.ownerToken) {
            throw DisplayHttpException(403, "owner_required", "只有这台大屏可以允许投屏")
        }
        if (!room.occupierClaimToken.isNullOrEmpty()) {
            throw DisplayHttpException(409, "occupied", "已经有人在用")
        }
        val target = room.requests.find { it.requestId == requestId }
            ?: throw DisplayHttpException(404, "not_found", "没有这条申请")
        if (target.status != "pending" || target.expiresAt <= now) {
            throw DisplayHttpException(410, "expired", "这条申请已过期")
        }
        val claim = randomToken(32)
        for (row in room.requests) {
            if (row.requestId == requestId) {
                row.status = "approved"
                row.claimToken = claim
            } else if (row.status == "pending") {
                row.status = "denied"
                row.claimToken = null
            }
        }
        room.occupierClaimToken = claim
        room.packageText = null
        room.appName = ""
        room.lastHeartbeatAt = now
        room.packageUpload = null
        room.updatedAt = now
        return claim
    }

    fun applyDeny(room: DisplayRoom, ownerToken: String, requestId: String) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (ownerToken.isEmpty() || ownerToken != room.ownerToken) {
            throw DisplayHttpException(403, "owner_required", "只有这台大屏可以允许投屏")
        }
        val target = room.requests.find { it.requestId == requestId }
            ?: throw DisplayHttpException(404, "not_found", "没有这条申请")
        target.status = "denied"
        target.claimToken = null
        room.updatedAt = now
    }

    fun applyPutPackage(room: DisplayRoom, claimToken: String, packageText: String, appName: String) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        val bytes = packageText.toByteArray(Charsets.UTF_8)
        if (bytes.size > PACKAGE_MAX_BYTES) {
            throw DisplayHttpException(413, "package_too_large", "应用包太大，换一个不超过 32MB 的")
        }
        if (packageText.isEmpty()) {
            throw DisplayHttpException(400, "bad_request", "缺少应用包")
        }
        val parsed =
            try {
                JSONObject(packageText)
            } catch (_: Exception) {
                throw DisplayHttpException(400, "bad_package", "应用包不是合法 JSON")
            }
        if (parsed.optString("format") != "pocket-app" || !parsed.has("app")) {
            throw DisplayHttpException(400, "bad_package", "不是随造轻应用包")
        }
        val app = parsed.optJSONObject("app")
        if (app == null || !app.has("files")) {
            throw DisplayHttpException(400, "bad_package", "不是随造轻应用包")
        }
        room.packageTicket = randomToken(16)
        room.packageText = packageText
        room.appName = (appName.ifBlank { app.optString("name") }).take(80)
        room.lastHeartbeatAt = now
        room.updatedAt = now
        room.packageUpload = null
    }

    fun applyBeginPackage(room: DisplayRoom, claimToken: String, bytes: Int): String {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        if (bytes > PACKAGE_MAX_BYTES) {
            throw DisplayHttpException(413, "package_too_large", "应用包太大，换一个不超过 32MB 的")
        }
        val uploadId = randomToken(12)
        room.packageUpload =
            PackageUpload(
                uploadId = uploadId,
                total = 0,
                chunks = mutableListOf(),
                createdAt = now,
            )
        room.lastHeartbeatAt = now
        room.updatedAt = now
        return uploadId
    }

    fun applyPutChunk(
        room: DisplayRoom,
        claimToken: String,
        uploadId: String,
        index: Int,
        total: Int,
        data: String,
    ) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        val up = room.packageUpload
        if (up == null || up.uploadId != uploadId) {
            throw DisplayHttpException(400, "upload_stale", "上传已失效，请再选一次应用")
        }
        if (total < 1 || total > PACKAGE_MAX_CHUNKS || index < 0 || index >= total) {
            throw DisplayHttpException(400, "bad_chunk", "上传分段不对")
        }
        if (data.length > PACKAGE_CHUNK_CHARS + 200) {
            throw DisplayHttpException(400, "chunk_too_large", "这一段太大")
        }
        if (up.total != 0 && up.total != total) {
            throw DisplayHttpException(400, "bad_chunk", "上传分段不对")
        }
        while (up.chunks.size < total) up.chunks.add(null)
        up.total = total
        up.chunks[index] = data
        room.packageUpload = up.copy(createdAt = now)
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    fun applyCommitPackage(room: DisplayRoom, claimToken: String, uploadId: String, appName: String) {
        expireStale(room)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        val up = room.packageUpload
        if (up == null || up.uploadId != uploadId) {
            throw DisplayHttpException(400, "upload_stale", "上传已失效，请再选一次应用")
        }
        if (up.total < 1 || up.chunks.size != up.total || up.chunks.any { it == null }) {
            throw DisplayHttpException(400, "upload_incomplete", "上传还没齐")
        }
        applyPutPackage(room, claimToken, up.chunks.joinToString(""), appName)
    }

    fun applyHeartbeat(room: DisplayRoom, claimToken: String) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    fun applyRelease(room: DisplayRoom, claimToken: String) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (claimToken.isEmpty() || claimToken != room.occupierClaimToken) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        room.claimNonce = randomCode()
        room.packageTicket = randomToken(16)
        room.occupierClaimToken = null
        room.packageText = null
        room.appName = ""
        room.lastHeartbeatAt = 0
        room.requests.clear()
        room.packageUpload = null
        room.xfer = null
        room.updatedAt = now
    }

    fun sanitizeXferPath(raw: String): String? {
        val path = raw.replace('\\', '/').trim().trimStart('/')
        if (path.isEmpty() || path.length > 240) return null
        if (path.contains("..") || path.contains('\u0000')) return null
        if (path.any { it in "<>:\"|?*" }) return null
        return path
    }

    private fun requireXferActor(room: DisplayRoom, claim: String, owner: String, direction: String) {
        val claimOk = claim.isNotEmpty() && claim == room.occupierClaimToken
        val ownerOk = owner.isNotEmpty() && owner == room.ownerToken
        if (direction == "to-pc" && !claimOk) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
        if (direction == "to-phone" && !claimOk && !ownerOk) {
            throw DisplayHttpException(403, "claim_required", "投屏已换人或已不存在")
        }
    }

    fun applyBeginXfer(
        room: DisplayRoom,
        claim: String,
        owner: String,
        kind: String,
        direction: String,
        name: String,
        appId: String,
        files: JSONArray,
    ): String {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        if (kind !in setOf("cast", "file") || direction !in setOf("to-pc", "to-phone")) {
            throw DisplayHttpException(400, "bad_xfer", "传输类型不对")
        }
        requireXferActor(room, claim, owner, direction)
        val map = mutableMapOf<String, DisplayXferFile>()
        var totalBytes = 0
        for (i in 0 until files.length()) {
            val row = files.optJSONObject(i) ?: continue
            val path = sanitizeXferPath(row.optString("path")) ?: continue
            val bytes = row.optInt("bytes")
            if (bytes < 0) continue
            if (bytes > XFER_MAX_BYTES) {
                throw DisplayHttpException(413, "xfer_too_large", "这个文件太大")
            }
            val encoding = if (row.optString("encoding") == "base64") "base64" else "utf8"
            totalBytes += bytes
            map[path] =
                DisplayXferFile(total = 0, chunks = mutableListOf(), bytes = bytes, encoding = encoding)
        }
        if (map.isEmpty()) throw DisplayHttpException(400, "empty_xfer", "没有可传的文件")
        if (totalBytes > XFER_MAX_BYTES) {
            throw DisplayHttpException(413, "xfer_too_large", "传的内容太大")
        }
        val uploadId = randomToken(12)
        room.xfer =
            DisplayXfer(
                uploadId = uploadId,
                kind = kind,
                direction = direction,
                name = name.take(80),
                appId = appId.take(64),
                status = "uploading",
                ticket = randomToken(16),
                files = map,
                createdAt = now,
            )
        room.lastHeartbeatAt = now
        room.updatedAt = now
        return uploadId
    }

    fun applyPutXferChunk(
        room: DisplayRoom,
        claim: String,
        owner: String,
        uploadId: String,
        pathRaw: String,
        index: Int,
        total: Int,
        data: String,
    ) {
        val now = System.currentTimeMillis()
        expireStale(room, now)
        val xfer = room.xfer ?: throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        requireXferActor(room, claim, owner, xfer.direction)
        if (xfer.uploadId != uploadId) throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        val path = sanitizeXferPath(pathRaw) ?: throw DisplayHttpException(400, "bad_xfer_path", "没有这个文件")
        val slot = xfer.files[path] ?: throw DisplayHttpException(400, "bad_xfer_path", "没有这个文件")
        if (total < 1 || total > 2048 || index < 0 || index >= total) {
            throw DisplayHttpException(400, "bad_chunk", "上传分段不对")
        }
        if (data.length > XFER_CHUNK_CHARS + 200) {
            throw DisplayHttpException(400, "chunk_too_large", "这一段太大")
        }
        if (slot.total != 0 && slot.total != total) {
            throw DisplayHttpException(400, "bad_chunk", "上传分段不对")
        }
        while (slot.chunks.size < total) slot.chunks.add(null)
        slot.total = total
        slot.chunks[index] = data
        xfer.createdAt = now
        room.lastHeartbeatAt = now
        room.updatedAt = now
    }

    fun applyCommitXfer(room: DisplayRoom, claim: String, owner: String, uploadId: String) {
        expireStale(room)
        val xfer = room.xfer ?: throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        requireXferActor(room, claim, owner, xfer.direction)
        if (xfer.uploadId != uploadId) throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        for (slot in xfer.files.values) {
            if (slot.total < 1 || slot.chunks.size != slot.total || slot.chunks.any { it == null }) {
                throw DisplayHttpException(400, "upload_incomplete", "上传还没齐")
            }
        }
        xfer.status = "ready"
        room.lastHeartbeatAt = System.currentTimeMillis()
        room.updatedAt = room.lastHeartbeatAt
    }

    fun readXferFile(room: DisplayRoom, uploadId: String, pathRaw: String): String {
        val xfer = room.xfer ?: throw DisplayHttpException(404, "not_found", "还没有这份文件")
        if (xfer.uploadId != uploadId || xfer.status != "ready") {
            throw DisplayHttpException(404, "not_found", "还没有这份文件")
        }
        val path = sanitizeXferPath(pathRaw) ?: throw DisplayHttpException(404, "not_found", "还没有这份文件")
        val slot = xfer.files[path] ?: throw DisplayHttpException(404, "not_found", "还没有这份文件")
        return slot.chunks.joinToString("")
    }

    fun applyAckXfer(room: DisplayRoom, claim: String, owner: String, uploadId: String) {
        expireStale(room)
        val xfer = room.xfer ?: throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        if (xfer.uploadId != uploadId) throw DisplayHttpException(400, "xfer_stale", "传输已失效")
        val claimOk = claim.isNotEmpty() && claim == room.occupierClaimToken
        val ownerOk = owner.isNotEmpty() && owner == room.ownerToken
        if (!claimOk && !ownerOk) {
            throw DisplayHttpException(403, "forbidden", "不能结束传输")
        }
        room.xfer = null
        room.updatedAt = System.currentTimeMillis()
    }
}
