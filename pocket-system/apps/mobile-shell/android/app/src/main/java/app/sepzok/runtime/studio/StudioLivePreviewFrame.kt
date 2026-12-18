package app.sepzok.runtime.studio

/** Phone chrome + nested /live/ iframe. Not the Studio chrome isolate. */
object StudioLivePreviewFrame {
    /**
     * Preview documents must not share the host asset origin.
     * Same-origin is scheme + host + port; a different path is not enough.
     */
    const val PREVIEW_HOST = "preview.appassets.androidplatform.net"
    const val PATH = "/preview-frame"
    /** Matches SURFACE_MARK_VISIBLE_MS in src/components/SurfaceMark.tsx. */
    const val SURFACE_MARK_VISIBLE_MS = 3000
    const val BEZEL_RADIUS_PX = 47
    /** Matches host PREVIEW_BEZEL_RING_PX (metal thickness outside the glass). */
    const val BEZEL_RING_PX = 10
    /** Matches host PREVIEW_BEZEL_CHROME_PX (ring + side-button protrusion). */
    const val BEZEL_CHROME_PX = 16
    /**
     * Matches host PREVIEW_SAFE_TOP / PREVIEW_SAFE_BOTTOM (status bar and home indicator
     * inside the glass). Web path stamps these via PreviewDeviceFrame; this file is the
     * installed-app path. Keep equal — previewWebNativeParity.test.ts (safe-insets).
     */
    const val BEZEL_SAFE_TOP_PX = 47
    const val BEZEL_SAFE_BOTTOM_PX = 21

    data class FrameKey(
        val appId: String,
        val entry: String,
        val cssWidth: Int,
        val cssHeight: Int,
        val bezel: Boolean,
    )

    /** Reveal phases of the corp demo: 0 blank, 1 skeleton, 2 scan + wipe. Absent when settled. */
    val SCAN_PHASES = setOf("0", "1", "2")

    /** Corp homepage phone width the scan line / glow were tuned against (`home-r.css` --pw). */
    const val CORP_SCAN_PHONE_WIDTH_PX = 190

    /**
     * Literal port of corp `home-r.css` `.phone .inner` / `.screen` scan rules.
     * `.device` = `.inner`, `.stage` = `.screen`, `data-scan` = `data-build`.
     * `--scan-scale` is cssWidth / 190 so the 3px line and 14px glow keep corp weight on larger glass.
     */
    const val SCAN_CSS =
        ".device::before{content:'';position:absolute;left:0;right:0;top:0;" +
            "height:calc(3px * var(--scan-scale, 1));z-index:3;opacity:0;pointer-events:none;" +
            "background:linear-gradient(90deg,transparent,#4b8dfa,transparent);" +
            "box-shadow:0 0 calc(14px * var(--scan-scale, 1)) calc(2px * var(--scan-scale, 1)) rgba(59,130,246,.55)}" +
            ".device::after{content:'';position:absolute;inset:0;z-index:2;opacity:0;pointer-events:none;transition:opacity .5s;" +
            "background:linear-gradient(#dde5f2,#dde5f2) 12% 13% / 34% 5% no-repeat,linear-gradient(#dde5f2,#dde5f2) 12% 23% / 58% 15% no-repeat," +
            "linear-gradient(#e6ecf6,#e6ecf6) 12% 47% / 76% 6% no-repeat,linear-gradient(#e6ecf6,#e6ecf6) 12% 57% / 76% 6% no-repeat," +
            "linear-gradient(#e6ecf6,#e6ecf6) 12% 67% / 76% 6% no-repeat,linear-gradient(#dde5f2,#dde5f2) 12% 83% / 76% 8% no-repeat,#f6f8fc}" +
            "html[data-scan] .device{background:#f6f8fc}" +
            "html[data-scan] .island{z-index:4}" +
            "html[data-scan] .stage{transition:clip-path 1.2s linear,opacity .4s}" +
            "html[data-scan='0'] .stage,html[data-scan='1'] .stage{opacity:0;clip-path:inset(0 0 100% 0)}" +
            "html[data-scan='2'] .stage{opacity:1;clip-path:inset(0 0 0 0)}" +
            "html[data-scan='1'] .device::after{opacity:1;animation:scan-skel 1.1s ease-in-out infinite alternate}" +
            "html[data-scan='2'] .device::before{animation:scan-line 1.2s linear forwards}" +
            "@keyframes scan-skel{to{opacity:.55}}" +
            "@keyframes scan-line{0%{top:0;opacity:1}96%{opacity:1}100%{top:100%;opacity:0}}"

    fun shouldLoadDocument(loaded: FrameKey?, next: FrameKey): Boolean = loaded != next

    /** When the overlay WebView is not laid out yet, defer loadUrl until width > 0. */
    enum class DocumentLoadAction {
        LOAD_NOW,
        WAIT_LAYOUT,
        SKIP,
    }

    fun documentLoadAction(
        loaded: FrameKey?,
        next: FrameKey,
        childWidth: Int,
    ): DocumentLoadAction {
        if (!shouldLoadDocument(loaded, next)) return DocumentLoadAction.SKIP
        if (childWidth <= 0) return DocumentLoadAction.WAIT_LAYOUT
        return DocumentLoadAction.LOAD_NOW
    }

    private val ENTRY_SEGMENT = Regex("^[A-Za-z0-9._~-]+$")

    /**
     * Relative path under /live/. Blank stays index.html.
     * Rejects quotes, brackets, backslash, dot segments, control characters, and absolute URLs.
     */
    fun liveEntrySrc(entry: String): String? {
        val raw = entry.trim()
        if (raw.contains("://") || raw.contains("//") || raw.contains('\\') || raw.contains('%')) {
            return null
        }
        val clean = if (raw.isEmpty()) "index.html" else raw.trimStart('/')
        if (clean.isEmpty()) return null
        val parts = clean.split('/')
        if (parts.any { part ->
                part.isEmpty() || part == "." || part == ".." || !ENTRY_SEGMENT.matches(part)
            }
        ) {
            return null
        }
        return "/live/$clean"
    }

    fun escapeHtmlAttr(value: String): String =
        buildString(value.length) {
            for (ch in value) {
                when (ch) {
                    '&' -> append("&amp;")
                    '"' -> append("&quot;")
                    '\'' -> append("&#39;")
                    '<' -> append("&lt;")
                    '>' -> append("&gt;")
                    else -> append(ch)
                }
            }
        }

    fun html(
        entry: String,
        cssWidth: Int,
        cssHeight: Int,
        bezel: Boolean,
        scan: String? = null,
        hostBridgeToken: String = "",
    ): String? {
        val src = liveEntrySrc(entry) ?: return null
        val escaped = escapeHtmlAttr(src)
        val w = cssWidth.coerceAtLeast(2)
        val h = cssHeight.coerceAtLeast(2)
        val scanAttr = if (scan != null && scan in SCAN_PHASES) " data-scan=\"$scan\"" else ""
        val scanScale = (w.toDouble() / CORP_SCAN_PHONE_WIDTH_PX).coerceIn(0.5, 4.0)
        val scanStyle = " style=\"--scan-scale:$scanScale\""
        val pad = if (bezel) BEZEL_CHROME_PX else 0
        val ring = if (bezel) BEZEL_RING_PX else 0
        val chassisInset = (pad - ring).coerceAtLeast(0)
        val boxW = w + pad * 2
        val boxH = h + pad * 2
        val radius = if (bezel) "${BEZEL_RADIUS_PX}px" else "0"
        val outerRadius = if (bezel) "${BEZEL_RADIUS_PX + BEZEL_RING_PX}px" else "0"
        val chassis =
            if (bezel) {
                """<div class="chassis" aria-hidden="true"></div><div class="btns" aria-hidden="true"><span class="btn is-silent"></span><span class="btn is-vol-up"></span><span class="btn is-vol-down"></span><span class="btn is-power"></span></div>"""
            } else {
                ""
            }
        val notch =
            if (bezel) {
                """<div class="island" aria-hidden="true"><span class="island-lens"></span></div>"""
            } else {
                ""
            }
        val home =
            if (bezel) {
                """<div class="home" aria-hidden="true"></div>"""
            } else {
                ""
            }
        val bezelClass = if (bezel) "is-bezel" else "is-plain"
        return """
            <!doctype html>
            <html$scanAttr$scanStyle>
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=$boxW, initial-scale=1, maximum-scale=1, user-scalable=no, interactive-widget=overlays-content">
            <style>
            html,body{margin:0;width:${boxW}px;height:${boxH}px;overflow:hidden;overflow:clip;background:transparent}
            .phone{position:relative;z-index:1;width:${boxW}px;height:${boxH}px;overflow:visible}
            .chassis{position:absolute;inset:${chassisInset}px;z-index:0;border-radius:$outerRadius;background:linear-gradient(168deg,#3a3a40 0%,#1c1c1f 22%,#141416 48%,#0a0a0c 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.14),inset 0 -1px 1px rgba(0,0,0,0.55),0 0 0 0.5px rgba(0,0,0,0.35),0 10px 24px rgba(15,18,24,0.1),0 28px 56px rgba(15,18,24,0.16);pointer-events:none}
            .chassis::before{content:'';position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,0.05) 0%,transparent 18%,transparent 78%,rgba(0,0,0,0.45) 100%);pointer-events:none}
            .btns{position:absolute;top:${pad}px;left:${pad}px;width:${w}px;height:${h}px;z-index:3;pointer-events:none;overflow:visible}
            .btn{position:absolute;background:linear-gradient(180deg,#5a5a62 0%,#2e2e34 42%,#121214 100%);border-radius:1.5px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.28),inset 0 -1px 0 rgba(0,0,0,0.55),0 0 0 0.5px rgba(0,0,0,0.55)}
            .btn.is-silent{top:148px;left:-14px;width:4px;height:22px}
            .btn.is-vol-up{top:198px;left:-14px;width:4px;height:42px}
            .btn.is-vol-down{top:248px;left:-14px;width:4px;height:42px}
            .btn.is-power{top:220px;right:-14px;width:4px;height:64px}
            .device{position:absolute;top:${pad}px;left:${pad}px;z-index:1;width:${w}px;height:${h}px;overflow:hidden;overflow:clip;border-radius:$radius;background:#fff}
            .device.is-bezel{box-shadow:inset 0 0 0 0.5px rgba(255,255,255,0.16),inset 0 0 0 1.5px rgba(0,0,0,0.42)}
            $SCAN_CSS
            .stage{position:absolute;inset:0;z-index:2}
            .stage iframe{display:block;width:100%;height:100%;border:0;background:#fff;border-radius:inherit}
            .island{position:absolute;top:10px;left:50%;z-index:3;display:flex;align-items:center;justify-content:flex-end;box-sizing:border-box;width:126px;height:37px;padding:0 10px 0 0;transform:translateX(-50%);border-radius:19px;background:#050506;box-shadow:0 0 0 1px rgba(255,255,255,0.08),inset 0 1px 0 rgba(255,255,255,0.14);pointer-events:none}
            .island-lens{width:11px;height:11px;border-radius:99px;background:radial-gradient(circle at 35% 30%,#4a5c78 0%,#1a2434 42%,#07080c 74%);box-shadow:inset 0 0 0 1px rgba(90,130,190,0.35)}
            .home{position:absolute;bottom:8px;left:50%;z-index:3;width:134px;height:5px;transform:translateX(-50%);border-radius:99px;background:#1a1a1c;box-shadow:0 0.5px 0 rgba(255,255,255,0.22);pointer-events:none}
            .keyboard{position:absolute;right:0;bottom:0;left:0;z-index:3;height:280px;background:#d8dbe0;display:none;pointer-events:none}
            .keyboard.is-open{display:block}
            .rain{position:absolute;inset:0;z-index:3;display:none;overflow:hidden;pointer-events:none}
            .rain.is-cover{display:block;z-index:3;background:#030806;pointer-events:auto}
            .rain.is-ghost{display:block;z-index:3;background:radial-gradient(ellipse at 50% 38%,rgb(3 8 6 / 0.26) 0%,rgb(3 8 6 / 0.4) 100%);pointer-events:none}
            .rain canvas{display:block;width:100%;height:100%}
            .trial{position:absolute;left:10px;right:10px;bottom:12px;z-index:40;margin:0;padding:8px 8px 8px 12px;border-radius:10px;border:1px solid #e6c36a;background:#fff;color:#8a5a00;font:600 13px/1.35 system-ui,-apple-system,sans-serif;text-align:start;pointer-events:none;display:none;align-items:flex-start;gap:8px}
            .surface-mark{position:absolute;z-index:41;top:0;right:0;width:76px;height:76px;overflow:hidden;pointer-events:none;opacity:0;transition:opacity .6s ease}
            .surface-mark-band{position:absolute;top:15px;right:-27px;width:110px;padding:2px 0;transform:rotate(45deg);text-align:center;font:700 11px/14px system-ui,-apple-system,sans-serif;letter-spacing:.06em;color:#fff;background:#d96a12;box-shadow:0 1px 3px rgba(0,0,0,.35)}
            .surface-mark.is-on{opacity:1;transition-duration:.15s}
            .trial.is-on{display:flex}
            .trial-text{flex:1 1 auto;min-width:0}
            .trial-dismiss{flex:0 0 auto;appearance:none;margin:-4px -2px -4px 0;padding:4px 8px;min-width:44px;min-height:44px;border:0;border-radius:10px;background:transparent;color:inherit;font:500 20px/1 system-ui,-apple-system,sans-serif;cursor:pointer;pointer-events:auto}
            </style>
            </head>
            <body>
            <div class="phone">
            $chassis
            <div class="device $bezelClass">
            $notch
            <div class="stage"><iframe src="$escaped" sandbox="allow-scripts allow-forms allow-modals allow-popups"></iframe></div>
            <div class="keyboard" id="kb"></div>
            <div class="rain" id="rain"><canvas id="rain-canvas"></canvas></div>
            $home
            <div class="surface-mark" id="surface-mark" aria-hidden="true"><span class="surface-mark-band" id="surface-mark-band"></span></div>
            <div class="trial" id="trial" role="status">
            <span class="trial-text" id="trial-text"></span>
            <button type="button" class="trial-dismiss" id="trial-dismiss" aria-label="Close"><span aria-hidden="true">×</span></button>
            </div>
            </div>
            </div>
            <script>
            window.addEventListener("message", function(ev){
              var d = ev.data || {};
              if (d.source !== "sepzok-preview" || d.type !== "focus-input") return;
              var kb = document.getElementById("kb");
              if (kb) kb.classList.remove("is-open");
              try {
                if (window.SepzokPreviewFocus && typeof window.SepzokPreviewFocus.onFocusInput === "function") {
                  var open = d.open === true;
                  var rect = d.rect || null;
                  var rectJson = "null";
                  if (rect && typeof rect.top === "number" && typeof rect.bottom === "number") {
                    rectJson = '{"top":' + rect.top + ',"bottom":' + rect.bottom;
                    if (typeof rect.height === "number") rectJson += ',"height":' + rect.height;
                    rectJson += "}";
                  }
                  var vh = typeof d.viewportHeight === "number" ? d.viewportHeight : 0;
                  var payload = '{"open":' + open + ',"rect":' + rectJson + ',"viewportHeight":' + vh + '}';
                  window.SepzokPreviewFocus.onFocusInput(window.__sepzokHostBridgeToken, payload);
                }
              } catch (e) {}
            });
            ${safeInsetsScript(bezel, h)}
            ${cameraHostScript()}
            ${rainBootScript()}
            ${trialHintScript()}
            ${surfaceMarkScript()}
            ${StudioPreviewProbes.relayScript(hostBridgeToken)}
            </script>
            </body>
            </html>
            """.trimIndent()
    }

    /**
     * Puts the phone-glass status-bar / home-indicator insets on the nested `/live/` page.
     * Same origin as this frame, so we set the CSS vars on the document (inline beats a
     * circular `--safe-t: var(--safe-t, …)` in the app stylesheet). Also posts the host
     * layout message for pages that listen. postMessage alone is not enough: native live
     * pages do not get the web RunnerFrame runtime inject.
     * Pair with PreviewDeviceFrame `--preview-safe-t` (previewWebNativeParity safe-insets).
     */
    fun safeInsetsScript(bezel: Boolean, cssHeight: Int): String {
        if (!bezel) return ""
        return """
            (function(){
              var f=document.querySelector(".stage iframe");
              if(!f) return;
              function apply(){
                try {
                  var d=f.contentDocument;
                  if(d && d.documentElement){
                    d.documentElement.style.setProperty("--safe-t","${BEZEL_SAFE_TOP_PX}px");
                    d.documentElement.style.setProperty("--safe-b","${BEZEL_SAFE_BOTTOM_PX}px");
                    d.documentElement.style.setProperty("--pocket-preview-safe-t","${BEZEL_SAFE_TOP_PX}px");
                    d.documentElement.style.setProperty("--pocket-preview-safe-b","${BEZEL_SAFE_BOTTOM_PX}px");
                  }
                  if(f.contentWindow){
                    f.contentWindow.postMessage({source:"sepzok-host-layout",type:"ime",keyboardInset:0,vvh:$cssHeight,offsetTop:0,safeTop:$BEZEL_SAFE_TOP_PX,safeBottom:$BEZEL_SAFE_BOTTOM_PX},"*");
                  }
                } catch (e) {}
              }
              f.addEventListener("load", apply);
              if(f.contentDocument && f.contentDocument.readyState==="complete") apply();
            })();
            """.trimIndent()
    }

    /**
     * getUserMedia + ImageBitmap transfer for the nested `/live/` iframe.
     * Do not add allow=camera or allow-same-origin on that iframe.
     */
    fun cameraHostScript(): String =
        """
        window.__sepzokCameraParentHost = (function(){
          if (window.__sepzokCameraParentHost) return window.__sepzokCameraParentHost;
          var stream=null, video=null, hidden=null, canvas=null, raf=0, maxEdge=480, facing='user', busy=false;
          function liveWin(){
            var frame=document.querySelector('.stage iframe');
            return frame && frame.contentWindow;
          }
          function reply(id, result, error){
            var win=liveWin();
            if (!win) return;
            win.postMessage({source:'sepzok-camera',type:'response',id:id,result:result,error:error},'*');
          }
          function stopPump(){ if (raf) cancelAnimationFrame(raf); raf=0; }
          function teardown(){
            stopPump(); busy=false;
            if (stream) stream.getTracks().forEach(function(t){ try { t.stop(); } catch (e) {} });
            stream=null;
            if (video) video.srcObject=null;
            video=null;
            if (hidden) hidden.remove();
            hidden=null; canvas=null;
          }
          function grab(){
            if (!video || !canvas) return null;
            var vw=video.videoWidth, vh=video.videoHeight;
            if (!vw || !vh) return null;
            var scale=Math.min(1, maxEdge/Math.max(vw,vh));
            var w=Math.max(1, Math.round(vw*scale)), h=Math.max(1, Math.round(vh*scale));
            if (canvas.width!==w || canvas.height!==h){ canvas.width=w; canvas.height=h; }
            var ctx=canvas.getContext('2d',{willReadFrequently:true}) || canvas.getContext('2d');
            if (!ctx) return null;
            ctx.drawImage(video,0,0,w,h);
            return ctx.getImageData(0,0,w,h);
          }
          function loop(){
            if (!video || !canvas) return;
            if (video.readyState<2){ raf=requestAnimationFrame(loop); return; }
            var img=grab();
            if (img && !busy && typeof createImageBitmap==='function'){
              busy=true;
              createImageBitmap(img).then(function(bitmap){
                var win=liveWin();
                if (!win){ try { bitmap.close(); } catch (e) {} busy=false; return; }
                try {
                  win.postMessage({source:'sepzok-camera',type:'frame',frame:{bitmap:bitmap,width:bitmap.width,height:bitmap.height}},'*',[bitmap]);
                } catch (e) {
                  try { bitmap.close(); } catch (e2) {}
                  busy=false;
                }
              }).catch(function(){ busy=false; });
            }
            raf=requestAnimationFrame(loop);
          }
          function start(params){
            params=params||{};
            if (typeof createImageBitmap!=='function') return Promise.resolve({ok:false,reason:'unsupported'});
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve({ok:false,reason:'need_live_preview'});
            if (stream) return Promise.resolve({ok:true,facing:facing,maxEdge:maxEdge});
            facing=params.facing==='environment'?'environment':'user';
            var edge=typeof params.maxEdge==='number'?params.maxEdge:480;
            maxEdge=Math.max(64, Math.min(1280, edge));
            return navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing}},audio:false}).then(function(next){
              stream=next;
              hidden=document.createElement('div');
              hidden.setAttribute('aria-hidden','true');
              hidden.style.cssText='position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-8px;top:-8px;';
              video=document.createElement('video');
              video.playsInline=true; video.muted=true; video.autoplay=true;
              video.setAttribute('playsinline','');
              hidden.appendChild(video);
              document.body.appendChild(hidden);
              canvas=document.createElement('canvas');
              video.srcObject=stream;
              return video.play().then(function(){
                raf=requestAnimationFrame(loop);
                return {ok:true,facing:facing,maxEdge:maxEdge};
              });
            }).catch(function(){
              teardown();
              return {ok:false,reason:'cameraDenied'};
            });
          }
          window.addEventListener('pagehide', teardown);
          window.addEventListener('message', function(ev){
            var d=ev.data||{};
            if (d.source==='sepzok-camera' && d.type==='frame-ack'){ busy=false; return; }
            if (d.source!=='sepzok-camera' || d.type!=='request') return;
            if (d.method==='start'){
              start(d.params||{}).then(function(r){ reply(d.id, r); });
              return;
            }
            if (d.method==='stop'){
              teardown();
              reply(d.id, {ok:true});
            }
          });
          return { start:start, stop:teardown };
        })();
        """.trimIndent()

    fun rainBootScript(): String =
        """
        window.__sepzokPreviewRain = (function(){
          var FONT_PX=12, COL_PX=16, TRAIL_ALPHA=0.08, RESET_CHANCE=0.975;
          var GHOST_COL_STEP=2, GHOST_TRAIL=6, GHOST_PASSES=3, GHOST_MAX_MS=10000;
          var GHOST_HEAD_ALPHA=0.58, GHOST_INK_ALPHA=0.4, GHOST_WAKE_ALPHA=0.22;
          var layer=document.getElementById('rain');
          var canvas=document.getElementById('rain-canvas');
          var ctx=canvas && canvas.getContext('2d',{alpha:true});
          var raf=0, disposed=false, exhausted=false, ghostResets=0, startedAt=0;
          var drops=[], offsets=[], speeds=[], glyphs=[], source='';
          var variant='off', persist=false, active=true, ghost=false;
          function glyphsOf(text){
            return Array.from(String(text||'')).filter(function(ch){ return ch.trim().length>0; });
          }
          function quota(){
            var n=0;
            for (var i=0;i<drops.length;i++) if (i%GHOST_COL_STEP===0) n++;
            return Math.max(1,n)*GHOST_PASSES;
          }
          function exhaust(){
            if (exhausted) return;
            exhausted=true;
            cancelAnimationFrame(raf);
            if (ctx) ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
            try { if (window.SepzokPreviewRain) window.SepzokPreviewRain.exhausted(); } catch (e) {}
          }
          function resize(){
            if (!canvas||!ctx) return;
            var w=Math.max(1,canvas.clientWidth), h=Math.max(1,canvas.clientHeight);
            var dpr=Math.min(window.devicePixelRatio||1,2);
            canvas.width=Math.round(w*dpr);
            canvas.height=Math.round(h*dpr);
            ctx.setTransform(dpr,0,0,dpr,0,0);
            ctx.font=FONT_PX+'px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
            ctx.textBaseline='top';
            var cols=Math.max(1,Math.floor(w/COL_PX));
            drops.length=cols; offsets.length=cols; speeds.length=cols;
            for (var i=0;i<cols;i++){
              if (drops[i]==null) drops[i]=Math.random()*(h/FONT_PX);
              if (offsets[i]==null) offsets[i]=i*17;
              if (speeds[i]==null) speeds[i]=0.65+(i%5)*0.12;
            }
          }
          function paintStatic(){
            if (!ctx) return;
            var w=canvas.clientWidth, h=canvas.clientHeight;
            var rows=Math.max(1,Math.floor(h/FONT_PX));
            var cols=Math.max(1,Math.floor(w/COL_PX));
            var i=0;
            for (var y=0;y<rows;y++){
              for (var x=0;x<cols;x++){
                if ((x+y)%(ghost?5:3)!==0) continue;
                ctx.fillStyle='#7cff9a';
                ctx.globalAlpha=ghost?GHOST_INK_ALPHA:0.55;
                ctx.fillText(glyphs[i%glyphs.length], x*COL_PX, (y+1)*FONT_PX);
                i++;
              }
            }
            ctx.globalAlpha=1;
          }
          function draw(){
            if (!ctx||!glyphs.length) return;
            var w=canvas.clientWidth, h=canvas.clientHeight;
            if (ghost) ctx.clearRect(0,0,w,h);
            else { ctx.fillStyle='#030806'; ctx.globalAlpha=TRAIL_ALPHA; ctx.fillRect(0,0,w,h); ctx.globalAlpha=1; }
            for (var i=0;i<drops.length;i++){
              if (ghost && i%GHOST_COL_STEP!==0) continue;
              var y=drops[i]||0;
              if (ghost){
                var x=i*COL_PX;
                for (var t=0;t<GHOST_TRAIL;t++){
                  var gy=y-t; if (gy<-1) break;
                  var fade=1-t/GHOST_TRAIL;
                  ctx.fillStyle=t===0&&i%7===0?'#e8ffe8':'#7cff9a';
                  ctx.globalAlpha=t===0?(i%7===0?GHOST_HEAD_ALPHA:GHOST_INK_ALPHA):(GHOST_WAKE_ALPHA+(GHOST_INK_ALPHA-GHOST_WAKE_ALPHA)*fade);
                  ctx.fillText(glyphs[(offsets[i]+Math.floor(gy)+glyphs.length)%glyphs.length], x, gy*FONT_PX);
                }
              } else {
                ctx.fillStyle=i%7===0?'#e8ffe8':'#7cff9a';
                ctx.fillText(glyphs[(offsets[i]+Math.floor(y))%glyphs.length], i*COL_PX, y*FONT_PX);
              }
              var next=y+(speeds[i]||1);
              var off=next*FONT_PX>h;
              if (ghost){
                if (off){ drops[i]=0; offsets[i]=(offsets[i]||0)+31; ghostResets++; }
                else drops[i]=next;
              } else if (off && Math.random()>RESET_CHANCE){ drops[i]=0; offsets[i]=(offsets[i]||0)+31; }
              else drops[i]=next;
            }
            ctx.globalAlpha=1;
            if (ghost && !persist && (ghostResets>=quota() || (Date.now()-startedAt)>=GHOST_MAX_MS)) exhaust();
          }
          function loop(){
            if (disposed||exhausted||!active) return;
            draw();
            raf=requestAnimationFrame(loop);
          }
          function start(){
            cancelAnimationFrame(raf);
            exhausted=false; ghostResets=0; startedAt=Date.now();
            if (variant==='off'||!active||!glyphs.length){
              if (layer){ layer.className='rain'; }
              return;
            }
            if (layer) layer.className='rain is-'+variant;
            resize();
            var reduced=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (ghost && reduced){ exhaust(); return; }
            if (reduced){ if (!ghost){ ctx.fillStyle='#030806'; ctx.fillRect(0,0,canvas.clientWidth,canvas.clientHeight);} paintStatic(); return; }
            raf=requestAnimationFrame(loop);
          }
          return {
            set: function(next){
              next=next||{};
              var nextVariant=next.variant==='cover'||next.variant==='ghost'?next.variant:'off';
              var nextGhost=nextVariant==='ghost';
              var nextPersist=!!next.persist;
              var nextActive=next.active!==false;
              source=String(next.source||'');
              glyphs=glyphsOf(source);
              var runningSame=variant===nextVariant&&ghost===nextGhost&&persist===nextPersist&&active===nextActive;
              variant=nextVariant; ghost=nextGhost; persist=nextPersist; active=nextActive;
              disposed=false;
              if (runningSame && nextVariant!=='off' && !exhausted) return;
              start();
            }
          };
        })();
        """.trimIndent()

    /** Corner label: shown on document load, fades after [SURFACE_MARK_VISIBLE_MS], never takes input. */
    fun surfaceMarkScript(): String =
        """
        window.__sepzokSurfaceMark=function(text){
          var el=document.getElementById('surface-mark');
          if(!el)return;
          text=String(text||'');
          clearTimeout(window.__sepzokSurfaceMarkTimer);
          var band=document.getElementById('surface-mark-band');
          if(band)band.textContent=text;
          if(!text){el.className='surface-mark';return;}
          el.className='surface-mark is-on';
          window.__sepzokSurfaceMarkTimer=setTimeout(function(){el.className='surface-mark';},$SURFACE_MARK_VISIBLE_MS);
        };
        """.trimIndent()

    /** Posts focus-input to the nested preview-frame parent on focusin/focusout (HTML only). */
    fun injectLiveFocusInputReporterIfHtml(filePath: String, content: String): String {
        val lowerPath = filePath.lowercase()
        if (!lowerPath.endsWith(".html") && !lowerPath.endsWith(".htm")) {
            return content
        }
        val lower = content.lowercase()
        val closeBody = lower.lastIndexOf("</body>")
        val tag = "<script>${liveFocusInputReporterJs()}</script>"
        return if (closeBody >= 0) {
            content.substring(0, closeBody) + tag + content.substring(closeBody)
        } else {
            content + tag
        }
    }

    fun liveFocusInputReporterJs(): String =
        """
        (function(){
          function rectOf(el){
            if(!el||!el.getBoundingClientRect) return null;
            var r=el.getBoundingClientRect();
            return {top:r.top,bottom:r.bottom,height:r.height};
          }
          function post(open, el){
            var r=open?rectOf(el):null;
            try{
              parent.postMessage({source:"sepzok-preview",type:"focus-input",open:open,rect:r,viewportHeight:window.innerHeight||0},"*");
            }catch(e){}
          }
          function onFocusIn(e){
            var t=e.target;
            if(!t) return;
            var tag=t.tagName||"";
            if(tag!=="INPUT"&&tag!=="TEXTAREA"&&!t.isContentEditable) return;
            post(true,t);
            window.setTimeout(function(){ post(true,t); },120);
            window.setTimeout(function(){ post(true,t); },320);
          }
          function onFocusOut(){
            post(false,null);
          }
          document.addEventListener("focusin",onFocusIn);
          document.addEventListener("focusout",onFocusOut);
        })();
        """.trimIndent()

    fun trialHintScript(): String =
        """
        window.__sepzokTrialHint=function(text,dismissLabel){
          var el=document.getElementById('trial');
          var textEl=document.getElementById('trial-text');
          var btn=document.getElementById('trial-dismiss');
          if(!el||!textEl)return;
          text=String(text||'');
          textEl.textContent=text;
          if(btn){
            var label=String(dismissLabel||'Close');
            btn.setAttribute('aria-label',label);
          }
          el.className=text?'trial is-on':'trial';
        };
        (function(){
          var btn=document.getElementById('trial-dismiss');
          if(!btn)return;
          btn.addEventListener('click',function(){
            window.__sepzokTrialHint('');
            try{if(window.SepzokPreviewTrial)window.SepzokPreviewTrial.dismissed();}catch(e){}
          });
        })();
        """.trimIndent()
}
