package app.sepzok.plugin.pack

import java.security.MessageDigest

object PackageRewriter {
    /** Must match the player flavor applicationId in app/build.gradle.kts. */
    const val PLACEHOLDER_PACKAGE = "app.xxxxxxxx.play.x00000000000"
    /** Older sepzap player templates. Same UTF-8 length as [LEGACY_PLACEHOLDER_PACKAGE]. */
    const val LEGACY_ZAOGET_PLACEHOLDER_PACKAGE = "app.suyzoy.play.x00000000000"
    /** Older player templates kept this sentinel. */
    const val LEGACY_PLACEHOLDER_PACKAGE = "app.pocket.play.x00000000000"
    const val GUEST_USER_SEGMENT = "localusr"
    const val USER_SEGMENT_LEN = 8
    const val LEGACY_USER_SEGMENT_LEN = 6
    const val LABEL_PLACEHOLDER = "POCKET_PLAYER_LABEL_PLACEHOLDER_XXXXXX"
    /** Unique player flavor versionCode ('PLYR'). Bump script must not see this as decimal. */
    const val PLACEHOLDER_VERSION_CODE = 0x504C5952
    /** ASCII, same length as formatted versionName. Do not put this before defaultConfig. */
    const val PLACEHOLDER_VERSION_NAME = "POCKET_VER_NAME_"
    /** Template alarm actions from scripts/lib/player-runtime-package.json. Host actions stay app.sepzok.runtime.*. */
    val ALERT_FIRE: String = BuildConfig.PLAYER_ALERT_ACTION
    val REMIND_FIRE: String = BuildConfig.PLAYER_REMIND_ACTION

    fun packageNameFor(seed: String): String {
        return packageNameFor("", seed, placeholderByteLength(PLACEHOLDER_PACKAGE))
    }

    fun packageNameFor(userKey: String, appSeed: String, placeholderLen: Int): String {
        val userWidth =
            when (placeholderLen) {
                placeholderByteLength(PLACEHOLDER_PACKAGE) -> USER_SEGMENT_LEN
                placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE) -> LEGACY_USER_SEGMENT_LEN
                else -> throw IllegalArgumentException("unsupported player placeholder length")
            }
        val user = userSegment(userKey, userWidth)
        val hex = sha256Hex(appSeed).take(11)
        val name = "app.$user.play.x$hex"
        if (placeholderByteLength(name) != placeholderLen) {
            throw IllegalStateException("player package name length drifted")
        }
        return name
    }

    fun userSegment(userKey: String, width: Int): String {
        val raw = userKey.trim()
        val full =
            if (raw.isEmpty()) {
                GUEST_USER_SEGMENT
            } else {
                "u" + sha256Hex(raw).take(USER_SEGMENT_LEN - 1)
            }
        return full.take(width)
    }

    fun placeholderByteLength(token: String): Int {
        return token.toByteArray(Charsets.UTF_8).size
    }

    fun placeholderLengthIn(data: ByteArray): Int? {
        if (containsPackageToken(data, PLACEHOLDER_PACKAGE)) {
            return placeholderByteLength(PLACEHOLDER_PACKAGE)
        }
        if (
            containsPackageToken(data, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE) ||
                containsPackageToken(data, LEGACY_PLACEHOLDER_PACKAGE)
        ) {
            return placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE)
        }
        return null
    }

    fun sha256Hex(seed: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(seed.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { b -> "%02x".format(b) }
    }

    fun padLabel(name: String): String {
        val raw = name.trim().ifEmpty { "应用" }
        val max = LABEL_PLACEHOLDER.toByteArray(Charsets.UTF_8).size
        val builder = StringBuilder()
        for (ch in raw) {
            val next = builder.toString() + ch
            if (next.toByteArray(Charsets.UTF_8).size > max) break
            builder.append(ch)
        }
        val bytes = builder.toString().toByteArray(Charsets.UTF_8)
        if (bytes.size == max) return builder.toString()
        val padded = ByteArray(max) { 0x20 }
        System.arraycopy(bytes, 0, padded, 0, bytes.size)
        return String(padded, Charsets.UTF_8)
    }

    fun padLabelUtf16(name: String): String {
        val raw = name.trim().ifEmpty { "应用" }
        val max = LABEL_PLACEHOLDER.length
        val builder = StringBuilder()
        for (ch in raw) {
            if (builder.length + 1 > max) break
            builder.append(ch)
        }
        while (builder.length < max) builder.append(' ')
        return builder.toString()
    }

    fun sanitizeVersionName(raw: String): String {
        val out = StringBuilder()
        for (ch in raw.trim()) {
            val ascii =
                ch in '0'..'9' ||
                    ch in 'A'..'Z' ||
                    ch in 'a'..'z' ||
                    ch == '.' ||
                    ch == '+' ||
                    ch == '-' ||
                    ch == '_'
            if (ascii) out.append(ch)
        }
        return out.toString()
    }

    /** Display name for Settings; overwrite installs use versionCode, not this suffix. */
    fun padVersionName(packageVersion: String, @Suppress("UNUSED_PARAMETER") versionCode: Int): String {
        val max = PLACEHOLDER_VERSION_NAME.length
        val base = sanitizeVersionName(packageVersion).ifEmpty { "1.0.0" }.take(max)
        if (base.length >= max) return base
        return base.padEnd(max, ' ')
    }

    fun rewriteVersionName(data: ByteArray, versionName: String): ByteArray {
        if (versionName.toByteArray(Charsets.UTF_8).size !=
            PLACEHOLDER_VERSION_NAME.toByteArray(Charsets.UTF_8).size
        ) {
            throw IllegalArgumentException("versionName must be the same length as the placeholder")
        }
        var next = replaceUtf8SameLength(data, PLACEHOLDER_VERSION_NAME, versionName)
        next = replaceUtf16LeSameLength(next, PLACEHOLDER_VERSION_NAME, versionName)
        return next
    }

    fun replaceUtf8SameLength(data: ByteArray, from: String, to: String): ByteArray {
        return replaceSameLengthBytes(
            data,
            from.toByteArray(Charsets.UTF_8),
            to.toByteArray(Charsets.UTF_8),
        )
    }

    fun replaceUtf16LeSameLength(data: ByteArray, from: String, to: String): ByteArray {
        return replaceSameLengthBytes(
            data,
            from.toByteArray(Charsets.UTF_16LE),
            to.toByteArray(Charsets.UTF_16LE),
        )
    }

    fun replaceSameLengthBytes(data: ByteArray, src: ByteArray, dst: ByteArray): ByteArray {
        if (src.size != dst.size) {
            throw IllegalArgumentException("rewrite length mismatch: ${src.size} vs ${dst.size}")
        }
        if (src.isEmpty()) return data
        val out = data.copyOf()
        var i = 0
        while (i <= out.size - src.size) {
            var match = true
            for (j in src.indices) {
                if (out[i + j] != src[j]) {
                    match = false
                    break
                }
            }
            if (match) {
                System.arraycopy(dst, 0, out, i, dst.size)
                i += dst.size
            } else {
                i += 1
            }
        }
        return out
    }

    fun replaceIntLe(data: ByteArray, from: Int, to: Int): ByteArray {
        val src = leBytes(from)
        val dst = leBytes(to)
        return replaceSameLengthBytes(data, src, dst)
    }

    fun playerPackagePlaceholders(): List<String> {
        return listOf(
            PLACEHOLDER_PACKAGE,
            LEGACY_ZAOGET_PLACEHOLDER_PACKAGE,
            LEGACY_PLACEHOLDER_PACKAGE,
        )
    }

    fun hasPlayerPackagePlaceholder(data: ByteArray): Boolean {
        return playerPackagePlaceholders().any { containsPackageToken(data, it) }
    }

    fun containsPackageToken(data: ByteArray, token: String): Boolean {
        return containsUtf8(data, token) || containsUtf16Le(data, token)
    }

    fun containsUtf8(data: ByteArray, needle: String): Boolean {
        return indexOfBytes(data, needle.toByteArray(Charsets.UTF_8)) >= 0
    }

    fun containsUtf16Le(data: ByteArray, needle: String): Boolean {
        return indexOfBytes(data, needle.toByteArray(Charsets.UTF_16LE)) >= 0
    }

    fun rewritePlayerIdentity(
        data: ByteArray,
        packageName: String,
        label: String,
        rewriteLabel: Boolean = true,
    ): ByteArray {
        val nameBytes = placeholderByteLength(packageName)
        val currentBytes = placeholderByteLength(PLACEHOLDER_PACKAGE)
        val legacyBytes = placeholderByteLength(LEGACY_PLACEHOLDER_PACKAGE)
        if (
            placeholderByteLength(LEGACY_ZAOGET_PLACEHOLDER_PACKAGE) != legacyBytes
        ) {
            throw IllegalStateException("legacy player package placeholder length drifted")
        }
        if (nameBytes != currentBytes && nameBytes != legacyBytes) {
            throw IllegalArgumentException("package name must be the same length as the placeholder")
        }
        var next = data
        if (nameBytes == currentBytes) {
            next = replaceUtf8SameLength(next, PLACEHOLDER_PACKAGE, packageName)
            next = replaceUtf16LeSameLength(next, PLACEHOLDER_PACKAGE, packageName)
        }
        if (nameBytes == legacyBytes) {
            next = replaceUtf8SameLength(next, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE, packageName)
            next = replaceUtf16LeSameLength(next, LEGACY_ZAOGET_PLACEHOLDER_PACKAGE, packageName)
            next = replaceUtf8SameLength(next, LEGACY_PLACEHOLDER_PACKAGE, packageName)
            next = replaceUtf16LeSameLength(next, LEGACY_PLACEHOLDER_PACKAGE, packageName)
        }
        if (!rewriteLabel) return next
        val paddedUtf8 = padLabel(label)
        val paddedUtf16 = padLabelUtf16(label)
        // DEX stores MUTF-8 plus a utf16_size prefix. CJK labels keep the UTF-8
        // byte length but shrink the UTF-16 length; rewriting DEX would make ART
        // reject the file (ClassNotFoundException on PocketApp).
        next = replaceUtf8StringPoolEntry(next, LABEL_PLACEHOLDER, paddedUtf8)
        next = replaceUtf16LeSameLength(next, LABEL_PLACEHOLDER, paddedUtf16)
        return next
    }

    /**
     * Same-length UTF-8 replace, then fix an Android UTF-8 string-pool charLen
     * that sits two bytes before the payload (`charLen`, `byteLen`, data).
     */
    fun replaceUtf8StringPoolEntry(data: ByteArray, from: String, to: String): ByteArray {
        val src = from.toByteArray(Charsets.UTF_8)
        val dst = to.toByteArray(Charsets.UTF_8)
        val out = replaceSameLengthBytes(data, src, dst)
        val oldCharLen = from.length
        val newCharLen = to.length
        if (oldCharLen == newCharLen || oldCharLen > 0x7F || newCharLen > 0x7F) {
            return out
        }
        var i = 0
        while (i <= out.size - dst.size) {
            if (!bytesEqual(out, i, dst)) {
                i += 1
                continue
            }
            val byteLenPos = i - 1
            val charLenPos = i - 2
            if (
                charLenPos >= 0 &&
                (out[byteLenPos].toInt() and 0xff) == src.size &&
                (out[charLenPos].toInt() and 0xff) == oldCharLen
            ) {
                out[charLenPos] = newCharLen.toByte()
            }
            i += dst.size
        }
        return out
    }

    private fun bytesEqual(data: ByteArray, offset: Int, needle: ByteArray): Boolean {
        if (offset < 0 || offset + needle.size > data.size) return false
        for (j in needle.indices) {
            if (data[offset + j] != needle[j]) return false
        }
        return true
    }

    /** After mutating a DEX, ART rejects it unless checksum + SHA-1 are updated. */
    fun repairDexHeader(data: ByteArray): ByteArray {
        if (data.size < 32) return data
        if (
            data[0] != 'd'.code.toByte() ||
            data[1] != 'e'.code.toByte() ||
            data[2] != 'x'.code.toByte() ||
            data[3] != '\n'.code.toByte()
        ) {
            return data
        }
        val out = data.copyOf()
        val sha1 = MessageDigest.getInstance("SHA-1").digest(out.copyOfRange(32, out.size))
        System.arraycopy(sha1, 0, out, 12, 20)
        val adler = java.util.zip.Adler32()
        adler.update(out, 12, out.size - 12)
        val sum = adler.value.toInt()
        out[8] = (sum and 0xff).toByte()
        out[9] = (sum shr 8 and 0xff).toByte()
        out[10] = (sum shr 16 and 0xff).toByte()
        out[11] = (sum shr 24 and 0xff).toByte()
        return out
    }

    private fun leBytes(value: Int): ByteArray {
        return byteArrayOf(
            (value and 0xff).toByte(),
            (value shr 8 and 0xff).toByte(),
            (value shr 16 and 0xff).toByte(),
            (value shr 24 and 0xff).toByte(),
        )
    }

    fun protectedActionsUnchanged(before: ByteArray, after: ByteArray): Boolean {
        return countAscii(before, ALERT_FIRE) == countAscii(after, ALERT_FIRE) &&
            countAscii(before, REMIND_FIRE) == countAscii(after, REMIND_FIRE)
    }

    private fun indexOfBytes(data: ByteArray, needle: ByteArray): Int {
        if (needle.isEmpty() || needle.size > data.size) return -1
        var i = 0
        while (i <= data.size - needle.size) {
            var match = true
            for (j in needle.indices) {
                if (data[i + j] != needle[j]) {
                    match = false
                    break
                }
            }
            if (match) return i
            i += 1
        }
        return -1
    }

    fun countAscii(data: ByteArray, needle: String): Int {
        val src = needle.toByteArray(Charsets.UTF_8)
        var n = 0
        var i = 0
        while (i <= data.size - src.size) {
            var match = true
            for (j in src.indices) {
                if (data[i + j] != src[j]) {
                    match = false
                    break
                }
            }
            if (match) {
                n += 1
                i += src.size
            } else {
                i += 1
            }
        }
        return n
    }
}
