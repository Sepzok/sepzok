package app.sepzok.plugin.pack

/** Signer identity for a user-packed player APK. Keep in sync with pack-signer-name.mjs. */
object PackSignerName {
    private val brand = Regex("随造|造格|sepzok|sepzap|zaoget|suizao", RegexOption.IGNORE_CASE)
    private const val FALLBACK = "应用"
    private const val MAX_BYTES = 64

    fun commonName(appName: String): String {
        val stripped = brand.replace(appName, " ").replace(Regex("\\s+"), " ").trim()
        val raw = stripped.ifEmpty { FALLBACK }
        val builder = StringBuilder()
        for (ch in raw) {
            val next = builder.toString() + ch
            if (next.toByteArray(Charsets.UTF_8).size > MAX_BYTES) break
            builder.append(ch)
        }
        val out = builder.toString().trim()
        return out.ifEmpty { FALLBACK }
    }

    fun claimsPublisher(subject: String): Boolean = brand.containsMatchIn(subject)
}
