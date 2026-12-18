package app.sepzok.runtime.studio

/** Injects host-configured probe scripts into previewed HTML documents. */
object StudioPreviewProbes {
    data class Probe(val id: String, val script: String)

    fun relayScript(hostBridgeToken: String): String {
        val tokenJson = org.json.JSONObject.quote(hostBridgeToken)
        return """
        window.__sepzokHostBridgeToken=$tokenJson;
        window.__sepzokProbePost = function(m){ var f=document.querySelector('.stage iframe'); if(f&&f.contentWindow) f.contentWindow.postMessage(m,'*'); };
        (function(){
          window.addEventListener('message', function(event){
            var f=document.querySelector('.stage iframe');
            if(!f||!f.contentWindow||event.source!==f.contentWindow) return;
            var d=event.data;
            if(!d||d.source!=='sepzok-probe'||typeof d.probe!=='string') return;
            var s=JSON.stringify(d);
            if(s.length>65536) return;
            try{
              var t=window.__sepzokHostBridgeToken||'';
              if(window.SepzokPreviewProbe) window.SepzokPreviewProbe.post(t,s);
            }catch(e){}
          });
        })();
        """.trimIndent()
    }

    fun injectIfHtml(filePath: String, html: String, probes: List<Probe>): String {
        val ext = filePath.substringAfterLast('.', "").lowercase()
        if (ext != "html" && ext != "htm") return html
        return inject(html, probes)
    }

    fun inject(html: String, probes: List<Probe>): String {
        if (probes.isEmpty()) return html
        val tags =
            buildString {
                for (probe in probes) {
                    val body =
                        probe.script.replace("</script", "<\\/script", ignoreCase = true)
                    append("<script data-sepzok-probe=\"")
                    append(StudioLivePreviewFrame.escapeHtmlAttr(probe.id))
                    append("\">")
                    append(body)
                    append("</script>")
                }
            }
        val lower = html.lowercase()
        val closeBody = lower.lastIndexOf("</body>")
        return if (closeBody >= 0) {
            html.substring(0, closeBody) + tags + html.substring(closeBody)
        } else {
            html + tags
        }
    }
}