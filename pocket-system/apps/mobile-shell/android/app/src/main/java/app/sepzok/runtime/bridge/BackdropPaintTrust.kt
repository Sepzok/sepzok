package app.sepzok.runtime.bridge

/**
 * Which backdrop-paint verdict the installed WebView trusts without PixelCopy.
 *
 * - [MODE_CSS]: CSS.supports("backdrop-filter") decides. Used for OEM builds whose
 *   capture path cannot see the composited blur (vivo / iQOO OriginOS).
 * - [MODE_PROBE]: the JS dual-PixelCopy probe decides. Every other device.
 *
 * Pure logic on purpose: no Android types, so it can be unit-tested on the JVM.
 */
internal object BackdropPaintTrust {
    const val MODE_CSS = "css"
    const val MODE_PROBE = "probe"

    private val CSS_TRUSTED_NAMES = setOf("vivo", "iqoo")

    fun modeFor(brand: String?, manufacturer: String?): String =
        if (isTrustedName(brand) || isTrustedName(manufacturer)) MODE_CSS else MODE_PROBE

    fun isTrustedName(raw: String?): Boolean =
        raw != null && raw.trim().lowercase() in CSS_TRUSTED_NAMES

    /**
     * Reply for PocketBridge.backdropPaintTrust. brand / model are the raw
     * Build fields, echoed for the probe report only; they never change [mode].
     * Built by hand so it runs on the JVM without org.json.
     */
    fun replyJson(mode: String, brand: String?, model: String?): String =
        "{\"mode\":${quote(mode)},\"brand\":${nullableQuote(brand)},\"model\":${nullableQuote(model)}}"

    private fun nullableQuote(raw: String?): String = if (raw == null) "null" else quote(raw)

    private fun quote(raw: String): String {
        val sb = StringBuilder("\"")
        for (c in raw) {
            when {
                c == '"' -> sb.append("\\\"")
                c == '\\' -> sb.append("\\\\")
                c < ' ' -> sb.append("\\u%04x".format(c.code))
                else -> sb.append(c)
            }
        }
        return sb.append('"').toString()
    }
}
