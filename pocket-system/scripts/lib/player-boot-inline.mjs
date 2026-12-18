export const INDEX_HTML_ENTRY = 'assets/index.html'
export const INLINE_ID = 'pocket-player-inline'

export function injectPlayerBootInline(html, bundledJson) {
  const text = Buffer.from(html).toString('utf8')
  if (text.includes(`id="${INLINE_ID}"`)) return Buffer.from(html)
  const idx = text.toLowerCase().indexOf('</head>')
  if (idx < 0) return Buffer.from(html)
  const safeJson = String(bundledJson).replace(/<\//g, '<\\/')
  const block =
    `<script type="application/json" id="${INLINE_ID}">${safeJson}</script>\n` +
    `<script>\n` +
    `(function(){try{var el=document.getElementById("${INLINE_ID}");if(!el)return;var pkg=JSON.parse(el.textContent);var app=pkg&&pkg.app;if(!app)return;var tc=typeof app.themeColor==="string"?app.themeColor:"";var cs=app.colorScheme==="dark"?"dark":"light";document.documentElement.dataset.appearance=cs;document.documentElement.style.colorScheme=cs;if(tc){var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",tc);document.documentElement.style.backgroundColor=tc;}}catch(e){}})();\n` +
    `</script>\n`
  const out = text.slice(0, idx) + block + text.slice(idx)
  return Buffer.from(out, 'utf8')
}
