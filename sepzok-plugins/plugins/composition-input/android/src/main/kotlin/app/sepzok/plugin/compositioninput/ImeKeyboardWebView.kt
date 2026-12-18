package app.sepzok.plugin.compositioninput

import android.annotation.SuppressLint
import android.content.Context
import android.util.TypedValue
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import app.sepzok.plugin.ImeBridge
import org.json.JSONObject

/** System IME slot that hosts a claimed light-app document. */
class ImeKeyboardWebView(
    context: Context,
) {
    val view: FrameLayout = FrameLayout(context)
    private val web = WebView(context)
    private val token = SpeechImeKeyboardStore.bridgeToken(context)
    private var loadedHash: String? = null

    init {
        val height = dp(context, SpeechImeKeyboardStore.keyboardHeightPx(context))
        view.layoutParams =
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height)
        web.layoutParams =
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        configureWeb()
        view.addView(web)
    }

    fun applyHeight(context: Context) {
        val height = dp(context, SpeechImeKeyboardStore.keyboardHeightPx(context))
        view.layoutParams =
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, height)
        view.requestLayout()
    }

    fun loadClaimed(context: Context): Boolean {
        try {
            val raw = SpeechImeKeyboardStore.readCurrentDocument(context) ?: return false
            val hash = SpeechImeKeyboardStore.documentHash(raw)
            if (hash == loadedHash) return true
            // Shared host session: a new keyboard document must not inherit compose.
            ImePinyinGate.abandon()
            val html = injectShim(raw, token)
            web.loadDataWithBaseURL(
                "https://ime.pocket.runtime/",
                html,
                "text/html",
                "UTF-8",
                null,
            )
            loadedHash = hash
            applyHeight(context)
            return true
        } catch (_: Throwable) {
            loadedHash = null
            return false
        }
    }

    fun destroy() {
        try {
            web.stopLoading()
            web.removeJavascriptInterface("SepzokAndroid")
            view.removeAllViews()
            web.destroy()
        } catch (_: Throwable) {
            // Teardown after the system already switched IME must not crash the slot.
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWeb() {
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        web.settings.cacheMode = WebSettings.LOAD_NO_CACHE
        web.webViewClient =
            object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?,
                ): Boolean = true

                @Deprecated("API 23")
                override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean = true
            }
        web.addJavascriptInterface(Bridge(), "SepzokAndroid")
    }

    private inner class Bridge {
        @JavascriptInterface
        fun imeRpc(hostToken: String?, method: String?, bodyJson: String?): String {
            if (!valid(hostToken)) return denied("composition-input")
            return try {
                SpeechImeHost.rpc(view.context, method?.trim().orEmpty(), bodyJson)
            } catch (e: Throwable) {
                imeBridgeFailure(
                    "imeRpc",
                    method?.trim().orEmpty(),
                    e,
                    "输入法失败，请再试",
                    "ime_internal_error",
                )
            }
        }

        @JavascriptInterface
        fun speechRpc(hostToken: String?, method: String?, bodyJson: String?): String {
            if (!valid(hostToken)) return denied("speech")
            val m = method?.trim().orEmpty()
            val record = ImeBridge.recordShared
            if (record == null) {
                return imeBridgeFailure(
                    "speechRpc",
                    m,
                    IllegalStateException("语音录音不可用"),
                    "麦克风服务异常，请稍后再试",
                    "speech_record_bridge_error",
                )
            }
            return try {
                record(m, bodyJson)
            } catch (e: Throwable) {
                imeBridgeFailure(
                    "speechRpc",
                    m,
                    e,
                    "麦克风服务异常，请稍后再试",
                    "speech_record_bridge_error",
                )
            }
        }

        @JavascriptInterface
        fun speechInferRpc(hostToken: String?, method: String?, bodyJson: String?): String {
            if (!valid(hostToken)) return denied("speech")
            val m = method?.trim().orEmpty()
            val recognize = ImeBridge.recognize
            if (recognize == null) {
                return imeBridgeFailure(
                    "speechInferRpc",
                    m,
                    IllegalStateException("语音识别不可用"),
                    "识别失败，请再试",
                    "speech_infer_internal_error",
                )
            }
            return try {
                recognize(m, bodyJson)
            } catch (e: Throwable) {
                imeBridgeFailure(
                    "speechInferRpc",
                    m,
                    e,
                    "识别失败，请再试",
                    "speech_infer_internal_error",
                )
            }
        }

        @JavascriptInterface
        fun clipboardRpc(hostToken: String?, method: String?, bodyJson: String?): String {
            if (!valid(hostToken)) return denied("clipboard")
            val m = method?.trim().orEmpty()
            if (m == "read" && ImeInputGate.secret) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 403)
                    .put("body", JSONObject().put("error", "密码框不开放给轻应用").put("code", "ime_secret"))
                    .toString()
            }
            val clipboard = ImeBridge.clipboard
            if (clipboard == null) {
                return imeBridgeFailure(
                    "clipboardRpc",
                    m,
                    IllegalStateException("剪贴板不可用"),
                    "剪贴板异常，请稍后再试",
                    "clipboard_bridge_error",
                )
            }
            return try {
                clipboard(view.context, m, bodyJson)
            } catch (e: Throwable) {
                imeBridgeFailure(
                    "clipboardRpc",
                    m,
                    e,
                    "剪贴板异常，请稍后再试",
                    "clipboard_bridge_error",
                )
            }
        }

        @JavascriptInterface
        fun capabilityRpc(hostToken: String?, method: String?, bodyJson: String?): String {
            if (!valid(hostToken)) return denied("capability")
            return try {
                imeCapabilityRpc(view.context, method?.trim().orEmpty(), bodyJson)
            } catch (e: Throwable) {
                imeBridgeFailure(
                    "capabilityRpc",
                    method?.trim().orEmpty(),
                    e,
                    "能力调用失败，请再试",
                    "ime_capability_error",
                )
            }
        }

        private fun valid(hostToken: String?): Boolean =
            hostToken?.trim() == token
    }

    private fun denied(kind: String): String =
        JSONObject()
            .put("ok", false)
            .put("status", 403)
            .put("body", JSONObject().put("error", "输入法桥 token 无效（$kind）"))
            .toString()

    companion object {
        private val IME_CAPABILITY_METHODS = setOf("invoke", "capabilities.list", "health")

        /** Keep in sync with src/lib/runtime/imePadPointers.ts */
        val IME_PAD_POINTERS_SCRIPT = """
            (function installPocketImePadPointers() {
              if (window.__sepzokImePadPointers) return;
              window.__sepzokImePadPointers = true;
              var KEY = 'button, [data-ime-key], [data-key], [role="button"], .ime-key, .key';
              var pointerKey = Object.create(null);
              var held = new WeakMap();
              var swallow = new WeakMap();

              function isHold(el) {
                return el.hasAttribute('data-ime-hold') || !!(el.closest && el.closest('[data-ime-hold]'));
              }

              function findKey(ev) {
                var t = ev.target;
                if (!t || !t.closest) return null;
                var key = t.closest(KEY);
                if (!key || isHold(key) || key.disabled) return null;
                return key;
              }

              document.addEventListener('pointerdown', function (ev) {
                if (ev.button != null && ev.button !== 0) return;
                var key = findKey(ev);
                if (!key) return;
                var pid = ev.pointerId;
                if (pointerKey[pid]) return;
                pointerKey[pid] = key;
                var n = (held.get(key) || 0) + 1;
                held.set(key, n);
                if (n !== 1) return;
                swallow.set(key, (swallow.get(key) || 0) + 1);
                key.classList.add('ime-key-pressed');
                key.click();
              }, true);

              function finish(ev) {
                var key = pointerKey[ev.pointerId];
                if (!key) return;
                delete pointerKey[ev.pointerId];
                var n = (held.get(key) || 1) - 1;
                if (n <= 0) {
                  held.delete(key);
                  key.classList.remove('ime-key-pressed');
                } else {
                  held.set(key, n);
                }
              }

              document.addEventListener('pointerup', finish, true);
              document.addEventListener('pointercancel', finish, true);
              document.addEventListener('click', function (ev) {
                if (!ev.isTrusted) return;
                var key = findKey(ev);
                if (!key) return;
                var n = swallow.get(key) || 0;
                if (n <= 0) return;
                swallow.set(key, n - 1);
                ev.preventDefault();
                ev.stopImmediatePropagation();
              }, true);
            })();
            """.trimIndent()

        fun imeCapabilityRpc(context: Context, method: String, bodyJson: String?): String {
            if (ImeInputGate.secret) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 403)
                    .put("body", JSONObject().put("error", "密码框不开放给轻应用").put("code", "ime_secret"))
                    .toString()
            }
            val appId = SpeechImeKeyboardStore.claimedAppId(context)
            if (appId.isEmpty()) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 409)
                    .put("body", JSONObject().put("error", "输入法尚未占用").put("code", "ime_no_claim"))
                    .toString()
            }
            val gatewayMethod =
                when (method) {
                    "listCapabilities" -> "capabilities.list"
                    "invoke" -> "invoke"
                    "health" -> "health"
                    "invokeStream", "cancelStream" ->
                        return JSONObject()
                            .put("ok", false)
                            .put("status", 501)
                            .put(
                                "body",
                                JSONObject()
                                    .put("error", "键盘面请用 chat / invoke，不要 chatStream")
                                    .put("code", "ime_no_stream"),
                            )
                            .toString()
                    else ->
                        return JSONObject()
                            .put("ok", false)
                            .put("status", 400)
                            .put("body", JSONObject().put("error", "未知能力方法：$method"))
                            .toString()
                }
            if (gatewayMethod !in IME_CAPABILITY_METHODS) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 400)
                    .put("body", JSONObject().put("error", "未知能力方法：$method"))
                    .toString()
            }
            val gateway = ImeBridge.gateway
                ?: return JSONObject()
                    .put("ok", false)
                    .put("status", 503)
                    .put(
                        "body",
                        JSONObject()
                            .put("error", "能力调用失败，请再试")
                            .put("code", "ime_capability_error"),
                    )
                    .toString()
            return gateway(appId, gatewayMethod, bodyJson)
        }

        private fun dp(context: Context, pxLikeDp: Int): Int =
            TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                pxLikeDp.toFloat(),
                context.resources.displayMetrics,
            ).toInt()

        fun injectShim(html: String, token: String): String {
            val shim =
                """
                <script data-pocket-ime-shim>
                (function () {
                  window.__sepzokHostBridgeToken = ${JSONObject.quote(token)};
                  window.__sepzokImeSurface = 'keyboard';
                  function envelope(raw) {
                    try { return JSON.parse(raw); } catch (e) {
                      return { ok: false, body: { error: 'invalid_json' } };
                    }
                  }
                  function reply(source, id, result, error) {
                    window.postMessage({
                      source: source,
                      type: 'response',
                      id: id,
                      result: result,
                      error: error
                    }, '*');
                  }
                  function callNative(fn, method, params) {
                    if (!window.SepzokAndroid || typeof window.SepzokAndroid[fn] !== 'function') {
                      throw new Error('当前输入法槽无原生桥');
                    }
                    var raw = window.SepzokAndroid[fn](
                      window.__sepzokHostBridgeToken,
                      method,
                      JSON.stringify(params || {})
                    );
                    var env = envelope(raw);
                    if (!env || env.ok === false) {
                      throw new Error((env && env.body && env.body.error) || '输入法调用失败');
                    }
                    var body = env.body || {};
                    if (fn === 'imeRpc' && method === 'status') {
                      body.available = true;
                      body.surface = window.__sepzokImeSurface === 'keyboard' ? 'keyboard' : (body.surface || 'setup');
                    }
                    return body;
                  }
                  window.addEventListener('message', function (event) {
                    var data = event.data;
                    if (!data || data.type !== 'request') return;
                    try {
                      if (data.source === 'sepzap-ime' || data.source === 'pocket-ime') {
                        reply(data.source, data.id, callNative('imeRpc', data.method, data.params));
                        return;
                      }
                      if (data.source === 'sepzok-speech-record' || data.source === 'pocket-speech-record') {
                        reply(
                          data.source,
                          data.id,
                          callNative('speechRpc', data.method, data.params)
                        );
                        return;
                      }
                      if (data.source === 'sepzap-clipboard' || data.source === 'pocket-clipboard') {
                        reply(
                          data.source,
                          data.id,
                          callNative('clipboardRpc', data.method, data.params)
                        );
                        return;
                      }
                      if (data.source === 'sepzap-capability' || data.source === 'pocket-capability') {
                        if (data.method === 'invokeStream' || data.method === 'cancelStream') {
                          throw new Error('键盘面请用 chat / invoke，不要 chatStream');
                        }
                        var capBody = callNative('capabilityRpc', data.method, data.params);
                        if (data.method === 'listCapabilities') {
                          capBody = Array.isArray(capBody)
                            ? capBody
                            : (capBody && capBody.capabilities) || [];
                        } else if (data.method === 'invoke' && capBody && capBody.result != null) {
                          capBody = capBody.result;
                        }
                        reply(data.source, data.id, capBody);
                      }
                    } catch (err) {
                      var msg = err && err.message ? err.message : String(err);
                      if (data.source === 'sepzap-ime' || data.source === 'pocket-ime') reply(data.source, data.id, undefined, msg);
                      if (data.source === 'sepzok-speech-record' || data.source === 'pocket-speech-record') {
                        reply(data.source, data.id, undefined, msg);
                      }
                      if (data.source === 'sepzap-clipboard' || data.source === 'pocket-clipboard') {
                        reply(data.source, data.id, undefined, msg);
                      }
                      if (data.source === 'sepzap-capability' || data.source === 'pocket-capability') {
                        reply(data.source, data.id, undefined, msg);
                      }
                    }
                  });
                  function installRecognize() {
                    if (!window.sepzok || !window.sepzok.speech) return;
                    window.sepzok.speech.recognize = function (options) {
                      var opts = options || {};
                      return Promise.resolve().then(function () {
                        var snap = {};
                        try { snap = callNative('imeRpc', 'status', {}); } catch (e) {}
                        var body = callNative('speechInferRpc', 'recognize', {
                          audioBase64: opts.audioBase64,
                          format: opts.format || 'wav',
                          sampleRate: opts.sampleRate || 16000,
                          packId: opts.packId || snap.asrPackId || '',
                          presenceLevel: opts.presenceLevel || snap.presenceLevel
                        });
                        return { text: body.text || '', utterances: body.utterances || [] };
                      });
                    };
                  }
                  if (document.readyState === 'complete') installRecognize();
                  else window.addEventListener('load', installRecognize);
                })();
                </script>
                <style data-pocket-ime-fit>
                html,body{height:100%!important;max-height:100%!important;min-height:0!important;overflow:hidden!important}
                html{--vvh:100%!important}
                </style>
                <script data-pocket-ime-pad>
                $IME_PAD_POINTERS_SCRIPT
                </script>
                """.trimIndent()
            return if (Regex("<head[^>]*>", RegexOption.IGNORE_CASE).containsMatchIn(html)) {
                html.replaceFirst(Regex("<head[^>]*>", RegexOption.IGNORE_CASE), "$0$shim")
            } else {
                shim + html
            }
        }
    }
}