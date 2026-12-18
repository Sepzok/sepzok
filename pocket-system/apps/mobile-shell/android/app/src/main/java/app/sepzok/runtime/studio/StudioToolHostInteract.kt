package app.sepzok.runtime.studio

import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/** Interact-command plumbing and module install helpers, split from StudioToolHost.kt. */

internal fun StudioToolHost.runInteractCommand(
    page: StudioToolHost.PageRun,
    argumentsJson: String,
    commandWait: Long,
): ParsedInteract {
    val bridge = page.bridge
    bridge?.beginInteract()
    main.post {
        val web = page.web
        if (web == null) {
            bridge?.finishInteractEmpty()
            return@post
        }
        layoutPreview(web)
        web.evaluateJavascript(invokeInteractScript(argumentsJson)) {
            /* result arrives via noteInteract */
        }
    }
    val payload = bridge?.waitInteract(commandWait)
    return parseInteractNote(payload)
}

private fun StudioToolHost.invokeInteractScript(arguments: String): String {
    return """
        (function(){
          function note(ok, result, error){
            try {
              window.StudioToolHost.noteInteract(JSON.stringify({
                ok: !!ok,
                result: result || null,
                error: error || ''
              }));
            } catch (e) {}
          }
          try {
            if (!window.__sepzokInteract) {
              note(false, null, '查看预览还没准备好');
              return;
            }
            var out = window.__sepzokInteract($arguments);
            if (out && typeof out.then === 'function') {
              out.then(function(r){ note(true, r, ''); }, function(e){
                note(false, null, e && e.message ? e.message : String(e));
              });
              return;
            }
            note(true, out, '');
          } catch (e) {
            note(false, null, e && e.message ? e.message : String(e));
          }
        })()
        """.trimIndent()
}

internal data class ParsedInteract(
    val ok: Boolean,
    val error: String?,
    val rawResult: String?,
    val dataUrl: String?,
    val needHostShot: Boolean,
    val logs: List<String>,
)

private fun StudioToolHost.parseInteractNote(raw: String?): ParsedInteract {
    if (raw.isNullOrBlank()) {
        return ParsedInteract(false, "查看预览没成功", null, null, false, emptyList())
    }
    return try {
        val obj = JSONObject(raw)
        val ok = obj.optBoolean("ok", obj.optString("error").isBlank())
        val error = obj.optString("error").ifBlank { null }
        val result = obj.opt("result")
        val resultObj = result as? JSONObject
        val logsArr = resultObj?.optJSONArray("logs") ?: obj.optJSONArray("logs")
        val logs = ArrayList<String>()
        if (logsArr != null) {
            for (i in 0 until logsArr.length()) logs.add(logsArr.optString(i))
        }
        val dataUrl =
            resultObj?.optString("dataUrl")?.takeIf { it.startsWith("data:image/") }
                ?: obj.optString("dataUrl").takeIf { it.startsWith("data:image/") }
        val needHostShot = resultObj?.optBoolean("needHostShot") == true
        val rawResult =
            when {
                resultObj != null -> resultObj.toString()
                result != null && result !== JSONObject.NULL -> result.toString()
                else -> raw
            }
        ParsedInteract(ok, error, rawResult, dataUrl, needHostShot, logs)
    } catch (_: Exception) {
        ParsedInteract(false, raw, raw, null, false, emptyList())
    }
}

internal fun StudioToolHost.installGenerated(
    workspace: StudioWorkspace,
    arguments: String,
    kind: String,
): StudioToolResult {
    val args =
        try {
            JSONObject(arguments)
        } catch (_: Exception) {
            JSONObject()
        }
    val name = args.optString("name").trim().ifEmpty { "generated-$kind" }
    val slug = name.replace(Regex("[^a-zA-Z0-9._-]"), "-").ifEmpty { "generated-$kind" }
    val source =
        workspace.workingSet.allPaths().firstOrNull {
            it.startsWith("assets/") && (it.endsWith(".glb") || it.endsWith(".png"))
        } ?: return StudioToolResult("没有可安装的生成文件。请先在对应模块里生成。", isError = true)
    val body = workspace.file(source) ?: return StudioToolResult("生成文件读不到。", isError = true)
    val dest = if (kind == "prop") "assets/$slug.glb" else "assets/$slug.png"
    val before = workspace.file(dest)
    workspace.putFile(dest, body)
    workspace.readPaths.add(dest)
    StudioCreatePlan.markMutated(workspace)
    workspace.noteTurnDiff(dest, before = before, after = body)
    return StudioToolResult("已安装到 $dest")
}

internal fun StudioToolHost.runBareModulePage(name: String): StudioToolResult {
    val latch = CountDownLatch(1)
    val webRef = AtomicReference<WebView>()
    main.post {
        val web = WebView(context)
        webRef.set(web)
        web.settings.javaScriptEnabled = false
        web.webViewClient =
            object : WebViewClient() {
                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?,
                ): Boolean {
                    try {
                        view?.destroy()
                    } catch (_: Throwable) {
                    }
                    latch.countDown()
                    return true
                }
            }
        web.loadUrl("about:blank")
        latch.countDown()
    }
    latch.await(400, TimeUnit.MILLISECONDS)
    main.post { webRef.get()?.destroy() }
    return StudioToolResult(
        "这一步需要独立的立体 / 画素材页，不能带着轻应用文件树执行。请在对应模块里再试（$name）。",
        isError = true,
    )
}
