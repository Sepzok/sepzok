package app.sepzok.runtime.gateway

/** One-way pocket-* / zaoget-* / sepzap-* → sepzok-*. Keep mapping keys; do not alias window. */
object OfficialIds {
    private val CONNECTION =
        listOf(
            "llm",
            "reply",
            "web",
            "speech",
            "image",
            "ocr",
            "video",
            "detect",
            "camera",
            "media",
            "files",
            "activity",
            "motion",
            "shake",
            "translate",
        ).flatMap { stem ->
            listOf(
                "pocket-$stem" to "sepzok-$stem",
                "zaoget-$stem" to "sepzok-$stem",
                "sepzap-$stem" to "sepzok-$stem",
                "suyzoy-$stem" to "sepzok-$stem",
                "sepzod-$stem" to "sepzok-$stem",
            )
        }.toMap() +
            listOf("pocket", "zaoget", "sepzap", "suyzoy", "sepzod", "sepzok")
                .associate { "$it-slm" to "sepzok-reply" }

    private val PROVIDER =
        mapOf(
            "pocket_web_search" to "sepzok_web_search",
            "zaoget_web_search" to "sepzok_web_search",
            "sepzap_web_search" to "sepzok_web_search",
            "suyzoy_web_search" to "sepzok_web_search",
            "sepzod_web_search" to "sepzok_web_search",
            "pocket_speech" to "sepzok_speech",
            "zaoget_speech" to "sepzok_speech",
            "sepzap_speech" to "sepzok_speech",
            "suyzoy_speech" to "sepzok_speech",
            "sepzod_speech" to "sepzok_speech",
        )

    fun connectionId(id: String): String = CONNECTION[id] ?: id

    fun provider(provider: String): String = PROVIDER[provider] ?: provider

    fun rewriteConfig(config: GatewayConfig) {
        val seen = HashSet<String>()
        val next = ArrayList<GatewayConnection>()
        for (c in config.connections) {
            val rewritten =
                c.copy(
                    id = connectionId(c.id),
                    credentialRef = connectionId(c.credentialRef),
                    provider = provider(c.provider),
                )
            if (rewritten.id.isNotEmpty() && !seen.add(rewritten.id)) continue
            next.add(rewritten)
        }
        config.connections.clear()
        config.connections.addAll(next)

        val grants = ArrayList<GatewayGrant>()
        for (g in config.grants) {
            grants.add(g.copy(connectionId = connectionId(g.connectionId)))
        }
        config.grants.clear()
        config.grants.addAll(grants)
    }
}
