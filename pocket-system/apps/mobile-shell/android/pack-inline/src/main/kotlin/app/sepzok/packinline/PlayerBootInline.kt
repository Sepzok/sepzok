package app.sepzok.packinline

import java.nio.charset.StandardCharsets

/** Inline player bundled JSON into index.html for sync SPA boot (no gray flash). */
object PlayerBootInline {
    const val INDEX_HTML_ENTRY = "assets/index.html"
    const val INLINE_ID = "pocket-player-inline"

    fun inject(html: ByteArray, bundledJson: String): ByteArray {
        val text = String(html, StandardCharsets.UTF_8)
        if (text.contains("""id="$INLINE_ID"""")) return html
        val marker = "</head>"
        val idx = text.indexOf(marker, ignoreCase = true)
        if (idx < 0) return html
        val safeJson = bundledJson.replace("</", "<\\/")
        val block =
            """
            <script type="application/json" id="$INLINE_ID">$safeJson</script>
            <script>
            (function(){try{var el=document.getElementById("$INLINE_ID");if(!el)return;var pkg=JSON.parse(el.textContent);var app=pkg&&pkg.app;if(!app)return;var tc=typeof app.themeColor==="string"?app.themeColor:"";var cs=app.colorScheme==="dark"?"dark":"light";document.documentElement.dataset.appearance=cs;document.documentElement.style.colorScheme=cs;if(tc){var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",tc);document.documentElement.style.backgroundColor=tc;}}catch(e){}})();
            </script>
            """.trimIndent()
        val out = text.substring(0, idx) + block + text.substring(idx)
        return out.toByteArray(StandardCharsets.UTF_8)
    }
}
