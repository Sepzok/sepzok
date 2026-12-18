package app.sepzok.runtime.display

/**
 * Desk credential for the computer on the same Wi-Fi.
 * The LAN socket never receives the room owner token.
 * The cookie value is a session id, not the owner token.
 */
internal object DisplayLanAuth {
    const val OWNER_HEADER = "x-sepzok-display-owner"
    const val CLAIM_HEADER = "x-sepzok-display-claim"
    const val DESK_COOKIE = "sepzok_display_desk"
    const val DESK_FAIL_LIMIT = 5

    class Desk(val code: String) {
        var session: String? = null
        var failures: Int = 0
    }

    sealed class ClaimResult {
        data class Ok(val roomCode: String, val setCookieHeader: String) : ClaimResult()

        data class Reject(val status: Int, val error: String, val message: String) : ClaimResult()
    }

    fun cookieValue(cookieHeader: String?, name: String): String {
        if (cookieHeader.isNullOrBlank()) return ""
        for (part in cookieHeader.split(';')) {
            val eq = part.indexOf('=')
            if (eq < 0) continue
            if (part.substring(0, eq).trim() == name) return part.substring(eq + 1).trim()
        }
        return ""
    }

    /**
     * Returns the room owner token when the caller presented it, or when the
     * desk cookie matches the session minted at claim time. A wrong header
     * does not hide a valid cookie.
     */
    fun presentedOwner(
        ownerHeader: String,
        cookieHeader: String?,
        deskSession: String?,
        roomOwnerToken: String,
    ): String {
        val header = ownerHeader.trim()
        if (header.isNotEmpty() && header == roomOwnerToken) return roomOwnerToken
        val session = deskSession?.trim().orEmpty()
        val cookie = cookieValue(cookieHeader, DESK_COOKIE)
        if (session.isNotEmpty() && cookie.isNotEmpty() && cookie == session) return roomOwnerToken
        return ""
    }

    fun claim(desk: Desk, submitted: String, roomCode: String, session: String): ClaimResult {
        if (desk.session != null) {
            return ClaimResult.Reject(403, "desk_used", "核对码已使用")
        }
        if (desk.failures >= DESK_FAIL_LIMIT) {
            return ClaimResult.Reject(403, "desk_locked", "核对码已失效，请在手机上重新打开投屏")
        }
        val code = submitted.filter { !it.isWhitespace() }
        if (code.length == 8 && code.all { it.isDigit() } && code == desk.code) {
            desk.session = session
            return ClaimResult.Ok(roomCode, setCookie(session))
        }
        desk.failures += 1
        if (desk.failures >= DESK_FAIL_LIMIT) {
            return ClaimResult.Reject(403, "desk_locked", "核对码已失效，请在手机上重新打开投屏")
        }
        return ClaimResult.Reject(403, "desk_denied", "核对码不正确")
    }

    fun setCookie(session: String): String =
        "Set-Cookie: $DESK_COOKIE=$session; HttpOnly; SameSite=Lax; Path=/\r\n"

    fun escapeXml(value: String): String =
        buildString(value.length) {
            for (ch in value) {
                when (ch) {
                    '&' -> append("&amp;")
                    '<' -> append("&lt;")
                    '>' -> append("&gt;")
                    '"' -> append("&quot;")
                    '\'' -> append("&#39;")
                    else -> append(ch)
                }
            }
        }

    fun qrSvg(nonce: String): String {
        val safe = escapeXml(nonce)
        return """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80"><rect width="240" height="80" fill="#fff"/><text x="120" y="46" text-anchor="middle" font-size="22" font-family="monospace">$safe</text></svg>"""
    }
}
