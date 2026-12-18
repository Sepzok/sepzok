import { displayFaviconLink } from './displayFavicon.mjs'
import {
  DISPLAY_LAN_PATH,
  DISPLAY_LAN_PORT,
  DISPLAY_LAN_SIX_PREFIXES,
} from './lanCode.ts'

import { DISPLAY_ONLINE_URL } from '../../../../src/lib/cloud/pocketPackHost.ts'
import { officialNetworkAllowed } from '../../../../src/lib/cloud/officialNetwork.ts'
import { publicSiteHomeUrl } from '../../../../src/lib/legal/publicSite.ts'
import { STANDALONE_SURFACE_DEPTH_CSS } from './standaloneSurfaceDepthCss.ts'

export const DISPLAY_ONLINE_FALLBACK_URL = DISPLAY_ONLINE_URL

/**
 * Offline discovery page. Official hosting may only serve this file.
 * The page must not fetch pocket-api. 远程投屏 is the only official
 * function entry. A static brand link to the hosting root is allowed.
 */
export function renderDisplayDiscoverHtml(opts: { onlineUrl?: string } = {}): string {
  const online = String(opts.onlineUrl || DISPLAY_ONLINE_FALLBACK_URL).replace(
    /"/g,
    '',
  )
  const home = String(publicSiteHomeUrl()).replace(/"/g, '')
  const officialLinks = officialNetworkAllowed()
  const onlineRow =
    officialLinks && online
      ? `<p class="hint"><a id="online" href="${online}">没有同一 Wi-Fi，改用远程投屏</a></p>`
      : ''
  const homeRow =
    officialLinks && home
      ? `<p class="hint"><a href="${home}">随造</a></p>`
      : ''
  const prefixes = JSON.stringify([...DISPLAY_LAN_SIX_PREFIXES])
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>投到大屏</title>
  ${displayFaviconLink()}
  <style>
:root {
  --paper: oklch(96% 0.012 95);
  --ink: oklch(24% 0.03 70);
  --muted: oklch(48% 0.02 80);
  --line: oklch(86% 0.016 90);
  --focus: oklch(32% 0.04 70);
  --font: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --display: "Songti SC", "Palatino Linotype", serif;
${STANDALONE_SURFACE_DEPTH_CSS}
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; background: var(--paper); color: var(--ink); font-family: var(--font); }
.app { min-height: 100dvh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 28px 20px 40px; text-align: center; gap: 16px; }
h1 { font-family: var(--display); font-size: 1.6rem; margin: 0; font-weight: 650; }
.lead, .err { margin: 0; max-width: 28rem; line-height: 1.5; }
.lead { color: var(--muted); }
.err { color: oklch(40% 0.14 25); }
.box {
  width: min(22rem, 100%);
  min-height: 56px;
  padding: 12px 14px;
  border: 1px solid var(--edge-line-strong);
  background: var(--surface-raised);
  box-shadow: var(--depth-inset);
  font: inherit;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.16em;
  font-size: 1.6rem;
  text-align: center;
  appearance: none;
  -webkit-appearance: none;
  border-radius: 0;
}
.box:focus { outline: 2px solid var(--focus); outline-offset: 2px; }
.hint { margin: 0; font-size: 0.9rem; color: var(--muted); }
.target { word-break: break-all; max-width: 28rem; }
.copy {
  min-height: 44px;
  padding: 0 18px;
  border: 1px solid var(--edge-line);
  background: var(--surface-raised);
  box-shadow: var(--depth-control);
  color: var(--ink);
  font: inherit;
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;
}
.copy:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.hidden { display: none !important; }
a { color: inherit; }
  </style>
</head>
<body>
  <div class="app">
    <h1>投到大屏</h1>
    <p class="lead">输入手机上的数字。对上之后会打开大屏。</p>
    <input class="box" id="code" type="text" inputmode="numeric" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="12" />
    <p class="err hidden" id="err"></p>
    <p class="hint target hidden" id="lastWrap"><a id="last" href=""></a></p>
    <button class="copy hidden" type="button" id="copy">复制地址</button>
    ${onlineRow}
    ${homeRow}
  </div>
  <script>
  var PORT = ${DISPLAY_LAN_PORT}
  var PATH = ${JSON.stringify(DISPLAY_LAN_PATH)}
  var PREFIXES = ${prefixes}
  var EIGHT_SPAN = 10000000
  var TEN_REMAIN = 16777216 - EIGHT_SPAN
  var C172_SPAN = 16 * 256 * 256
  function digitsOf(raw) { return String(raw || '').replace(/\\D/g, '') }
  function expectLen(d) {
    if (!d) return 0
    var f = d.charAt(0)
    if (f >= '0' && f <= '7') return 6
    if (f === '8' || f === '9') return 8
    return 0
  }
  function intToIp(n) {
    var x = n >>> 0
    return ((x >>> 24) & 255) + '.' + ((x >>> 16) & 255) + '.' + ((x >>> 8) & 255) + '.' + (x & 255)
  }
  function ipToInt(a, b, c, d) { return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0 }
  function decode(raw) {
    var d = digitsOf(raw)
    var f = d.charAt(0)
    if (f >= '0' && f <= '7') {
      if (d.length !== 6) return null
      var packed = Number(d.slice(1))
      if (!Number.isInteger(packed) || packed < 0 || packed > 65535) return null
      var prefix = PREFIXES[Number(f)]
      if (!prefix) return null
      var ab = prefix.split('.')
      return ab[0] + '.' + ab[1] + '.' + Math.floor(packed / 256) + '.' + (packed % 256)
    }
    if ((f === '8' || f === '9') && d.length === 8) {
      var n = Number(d.slice(1))
      if (!Number.isInteger(n) || n < 0 || n > 9999999) return null
      if (f === '8') return intToIp(ipToInt(10, 0, 0, 0) + n)
      if (n < TEN_REMAIN) return intToIp(ipToInt(10, 0, 0, 0) + EIGHT_SPAN + n)
      var off = n - TEN_REMAIN
      if (off >= C172_SPAN) return null
      return intToIp(ipToInt(172, 16, 0, 0) + off)
    }
    return null
  }
  var box = document.getElementById('code')
  var err = document.getElementById('err')
  var lastWrap = document.getElementById('lastWrap')
  var lastA = document.getElementById('last')
  var copyBtn = document.getElementById('copy')
  var LAST_KEY = 'pocket-display-last'
  function showErr(msg) {
    err.textContent = msg || ''
    err.classList.toggle('hidden', !msg)
  }
  function showTarget(href) {
    if (!href || !lastA || !lastWrap || !copyBtn) return
    lastA.href = href
    lastA.textContent = href
    lastWrap.classList.remove('hidden')
    copyBtn.classList.remove('hidden')
  }
  var probing = false
  function canProbe() { return location.protocol !== 'https:' }
  function jump(href) {
    try { sessionStorage.setItem(LAST_KEY, href) } catch (e) {}
    showTarget(href)
    location.replace(href)
  }
  function go() {
    var d = digitsOf(box.value)
    var need = expectLen(d)
    if (!need || d.length < need) { probing = false; showErr(''); return }
    var host = decode(d)
    if (!host) { probing = false; showErr('对不上这串数字'); return }
    var href = 'http://' + host + ':' + PORT + PATH
    var readyHref = 'http://' + host + ':' + PORT + '/ready'
    showTarget(href)
    if (!canProbe()) return
    if (probing) return
    probing = true
    var ctrl = new AbortController()
    var timer = setTimeout(function () { ctrl.abort() }, 1600)
    fetch(readyHref, { cache: 'no-store', signal: ctrl.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('not ready')
        return res.json()
      })
      .then(function (data) {
        if (!data || data.ok !== true || data.listening === false) throw new Error('not ready')
        jump(href)
      })
      .catch(function () {
        probing = false
        showErr('手机还没准备好。请看手机是否仍停在投到大屏。')
        setTimeout(go, 1600)
      })
      .then(function () { clearTimeout(timer) })
  }
  copyBtn.addEventListener('click', function () {
    var href = lastA && lastA.getAttribute('href')
    if (href && navigator.clipboard) navigator.clipboard.writeText(href)
  })
  try { showTarget(sessionStorage.getItem(LAST_KEY) || '') } catch (e) {}
  box.addEventListener('input', function () {
    box.value = digitsOf(box.value).slice(0, 8)
    go()
  })
  </script>
</body>
</html>`
}
