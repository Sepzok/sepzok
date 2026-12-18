#!/usr/bin/env node
/**
 * Generate official demo/guide presets under src/lib/presets/<slug>/,
 * embed them into src/lib/officialTemplates/demoPresets.ts,
 * and scaffold docs/official-apps/*.md from the officialTemplates catalog.
 *
 * Usage: node scripts/generate-official-template-assets.mjs
 * Skip overwrite when presets/<slug>/main.js already has >50 lines.
 */
import fs from 'node:fs'
import { register } from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
register(pathToFileURL(path.join(__dirname, 'ts-resolve-hook.mjs')).href)

const ROOT = path.resolve(__dirname, '..')
const PRESETS_ROOT = path.join(ROOT, 'src/lib/presets')
const DOCS_ROOT = path.join(ROOT, 'docs/official-apps')
const DEMO_PRESETS_OUT = path.join(
  ROOT,
  'src/lib/officialTemplates/demoPresets.ts',
)

const SKIP_MAIN_LINES = 50

/** Slugs that get tutorial-quality light-app presets (unless substantial main.js exists). */
const DEMO_SLUGS = [
  'demo-remind',
  'demo-alert',
  'demo-share-receive',
  'demo-share-send',
  'demo-capability',
  'demo-local-storage',
  'demo-mobile-safe',
  'demo-orientation',
  'demo-status-bar',
  'demo-media-pick',
  'demo-activity-steps',
  'demo-ports',
  'demo-harness',
  'demo-ai-chat',
  'demo-ai-chat-stream',
  'demo-reply-chat',
  'demo-reply-chat-stream',
  'demo-speech-asr',
  'demo-speech-asr-webaudio',
  'demo-speech-tts',
  'demo-lan-room',
  'xiangqi-drill',
  'mahjong-score',
  'moba-minimap',
  'royale-circle',
  'fitness-log',
  'news-clip',
  'journal-sticker',
  'req-board',
  'tutor-quiz',
  'fraction-story',
  'ai-rewrite',
  'ai-summarize',
  'ai-translate',
]

const LLM_CAPS = [
  {
    connectionId: 'sepzok-llm',
    capabilities: ['chat_completions'],
    description: '宿主 OpenAI 兼容 chat',
  },
]
const SLM_CAPS = [
  {
    connectionId: 'sepzok-reply',
    capabilities: ['chat_completions'],
    description: '本机短答 chat',
  },
]

const WAVE_BY_ID = {
  'hello-official': 'A',
  zhuanchang: 'A',
  'today-workbench': 'A',
  'ai-chat': 'A→D',
  'story-local': 'A→D',
  'demo-remind': 'B',
  'demo-alert': 'B',
  'demo-share-receive': 'B',
  'demo-share-send': 'B',
  'demo-capability': 'B',
  'demo-local-storage': 'B',
  'demo-mobile-safe': 'B',
  'demo-orientation': 'B',
  'demo-status-bar': 'B',
  'demo-ports': 'B',
  'demo-harness': 'B',
  'demo-ai-chat': 'B',
  'demo-ai-chat-stream': 'B',
  'demo-reply-chat': 'B',
  'demo-reply-chat-stream': 'B',
  'demo-speech-asr': 'B',
  'demo-speech-asr-webaudio': 'B',
  'demo-speech-tts': 'B',
  'xiangqi-drill': 'C',
  'mahjong-score': 'C',
  'moba-minimap': 'C',
  'royale-circle': 'C',
  'fitness-log': 'C',
  'news-clip': 'C',
  'journal-sticker': 'C',
  'req-board': 'C',
  'tutor-quiz': 'C',
  'fraction-story': 'C',
  'ai-rewrite': 'C',
  'ai-summarize': 'C',
  'ai-translate': 'C',
  'demo-lan-room': 'D',
  'webgl-lite': 'D',
  'webgl-full': 'D',
  'home-v1': 'E',
  'home-v2': 'E',
  'home-v3': 'E',
  'home-v4': 'E',
  'home-v5': 'E',
  'home-v6': 'E',
  'reference-skin': 'E',
  'skin-hum': 'E',
  'skin-cobalt': 'E',
  'skin-editorial': 'E',
  'skin-bloom': 'E',
  'skin-terminal': 'E',
  'skin-terminal-dark': 'E',
}

function sharedCss() {
  return `/* Official demo preset — clean tutorial UI, no emoji */
:root {
  --bg: #eef2f4;
  --surface: #ffffff;
  --ink: #1a2430;
  --muted: #5c6b7a;
  --line: #c9d3db;
  --accent: #0b6e4f;
  --accent-soft: #d8eee5;
  --danger: #9b2c2c;
  --danger-soft: #f8e4e4;
  --warn: #8a5a12;
  --warn-soft: #f7ecdc;
  --radius: 12px;
  --touch: 44px;
  --font: "Avenir Next", "Segoe UI", "PingFang SC", "Hiragino Sans GB",
    "Microsoft YaHei", sans-serif;
  --vvh: 100dvh;
  --vv-offset-top: 0px;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  min-height: 100%;
  background: linear-gradient(180deg, #f6f8fa 0%, var(--bg) 100%);
  color: var(--ink);
  font-family: var(--font);
  font-size: 16px;
  line-height: 1.45;
  -webkit-tap-highlight-color: transparent;
}

button,
input,
textarea,
select {
  font: inherit;
  color: inherit;
}

button {
  appearance: none;
  border: 0;
  background: none;
  cursor: pointer;
}

.app {
  min-height: var(--vvh);
  padding: calc(12px + env(safe-area-inset-top)) 16px
    calc(24px + env(safe-area-inset-bottom));
  max-width: 640px;
  margin: 0 auto;
}

header h1 {
  margin: 0 0 4px;
  font-size: 1.35rem;
  font-weight: 700;
}

.lede,
.status,
.hint,
.empty {
  color: var(--muted);
  font-size: 0.92rem;
}

.status {
  margin: 10px 0;
  min-height: 1.4em;
}

.status.error {
  color: var(--danger);
}

.status.ok {
  color: var(--accent);
}

.panel {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 14px;
  margin: 12px 0;
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 8px 0;
}

label {
  display: block;
  font-size: 0.85rem;
  color: var(--muted);
  margin-bottom: 4px;
}

input,
textarea {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 10px 12px;
  background: #fbfcfd;
  min-height: var(--touch);
}

textarea {
  min-height: 120px;
  resize: vertical;
}

.btn {
  min-height: var(--touch);
  padding: 0 14px;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}

.btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-ghost {
  background: var(--accent-soft);
  color: var(--accent);
}

.btn-danger {
  background: var(--danger-soft);
  color: var(--danger);
}

.out,
.list {
  white-space: pre-wrap;
  word-break: break-word;
  background: #f4f7f9;
  border-radius: 10px;
  padding: 12px;
  min-height: 64px;
  border: 1px dashed var(--line);
}

.banner {
  background: var(--warn-soft);
  color: var(--warn);
  border-radius: 10px;
  padding: 10px 12px;
  margin: 8px 0;
  font-size: 0.9rem;
}

.banner[hidden],
[hidden] {
  display: none !important;
}

.board {
  display: grid;
  gap: 8px;
}

.pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 0.8rem;
}
`
}

function shellHtml(title, bodyInner) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <meta name="color-scheme" content="light" />
  <title>${title}</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <header>
      <h1>${title}</h1>
      <p class="lede" id="lede"></p>
    </header>
    <div class="banner" id="api-banner" hidden></div>
    <p class="status" id="status" role="status" aria-live="polite"></p>
${bodyInner}
  </div>
  <script src="./main.js"></script>
</body>
</html>
`
}

function utilPreamble(slug, apiComment) {
  return `/**
 * Official template demo: ${slug}
 * Studio tutorial — ${apiComment}
 * Copy-to-use: official templates do not persist user data; after copy, storage is per app id.
 */
const PREFIX = 'pocket-${slug}-'
const KEYS = { draft: PREFIX + 'draft', log: PREFIX + 'log' }

function $(id) {
  return document.getElementById(id)
}

function setStatus(text, kind) {
  const el = $('status')
  if (!el) return
  el.textContent = text || ''
  el.classList.toggle('error', kind === 'error')
  el.classList.toggle('ok', kind === 'ok')
}

function showApiBanner(msg) {
  const el = $('api-banner')
  if (!el) return
  el.hidden = !msg
  el.textContent = msg || ''
}

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    setStatus('本地保存失败（空间不足或隐私模式）', 'error')
    return false
  }
}

function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return
  window.__sepzokLayoutAssistInjected = true
  const root = document.documentElement
  const apply = () => {
    const vv = window.visualViewport
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px')
      root.style.setProperty('--vv-offset-top', '0px')
      return
    }
    root.style.setProperty('--vvh', vv.height + 'px')
    root.style.setProperty('--vv-offset-top', vv.offsetTop + 'px')
  }
  apply()
  window.visualViewport?.addEventListener('resize', apply)
  window.visualViewport?.addEventListener('scroll', apply)
  window.addEventListener('resize', apply)
  document.addEventListener('focusin', (e) => {
    const t = e.target
    if (!(t instanceof HTMLElement)) return
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return
    apply()
    window.setTimeout(() => {
      t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    }, 120)
  })
}

`
}

/** @type {Record<string, { title: string, lede: string, api: string, body: string, main: string, meta?: object }>} */
function buildSpecs() {
  /** @type {Record<string, any>} */
  const s = {}

  s['demo-remind'] = {
    title: '提醒演示',
    lede: '演示 sepzok.remind 权限与定时调度。复制后才会产生真实提醒。',
    api: 'sepzok.remind（见 platform-example remind-schedule）',
    body: `    <section class="panel">
      <label for="title">提醒标题</label>
      <input id="title" value="随造提醒" />
      <label for="body">正文</label>
      <input id="body" value="到点看看待办" />
      <div class="row">
        <button type="button" class="btn" id="btn-perm">请求权限</button>
        <button type="button" class="btn btn-ghost" id="btn-in">30 秒后提醒</button>
        <button type="button" class="btn btn-danger" id="btn-cancel">取消全部</button>
      </div>
      <p class="hint">勿在沙箱内使用 Notification API。</p>
    </section>`,
    main: utilPreamble('demo-remind', 'sepzok.remind.schedule / getPermission') + `
const lede = $('lede')
if (lede) lede.textContent = '演示 sepzok.remind。无 API 时诚实空态，不假装成功。'

function hasRemind() {
  return typeof sepzok !== 'undefined' && sepzok.remind
}

async function boot() {
  installKeyboardAssist()
  if (!hasRemind()) {
    showApiBanner('当前环境无 sepzok.remind（须 随造宿主注入）。')
    setStatus('API 不可用', 'error')
    return
  }
  showApiBanner('')
  const draft = loadJSON(KEYS.draft, { title: '随造提醒', body: '到点看看待办' })
  $('title').value = draft.title || ''
  $('body').value = draft.body || ''

  $('btn-perm').onclick = async () => {
    try {
      let perm = await sepzok.remind.getPermission()
      if (perm === 'default') perm = await sepzok.remind.requestPermission()
      setStatus('权限：' + perm, perm === 'granted' ? 'ok' : 'error')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  $('btn-in').onclick = async () => {
    const title = $('title').value.trim() || '随造提醒'
    const body = $('body').value.trim()
    saveJSON(KEYS.draft, { title, body })
    try {
      let perm = await sepzok.remind.getPermission()
      if (perm === 'default') perm = await sepzok.remind.requestPermission()
      if (perm !== 'granted') {
        setStatus('通知权限未授予，无法调度', 'error')
        return
      }
      const id = await sepzok.remind.schedule({
        in: 30_000,
        title,
        body,
        tag: PREFIX + 'demo',
        mode: 'brief',
      })
      setStatus('已调度：' + (id || 'ok') + '（约 30 秒后）', 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }

  $('btn-cancel').onclick = async () => {
    try {
      await sepzok.remind.cancelAll()
      setStatus('已取消全部提醒', 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }
}

boot()
`,
  }

  s['demo-alert'] = {
    title: '全屏唤起演示',
    lede: '演示 sepzok.alert 全屏打断；与 remind 托盘通知分开。',
    api: 'sepzok.alert（见 alert-call）',
    body: `    <section class="panel">
      <label for="title">标题</label>
      <input id="title" value="回来开工" />
      <label for="body">正文</label>
      <input id="body" value="全屏唤起演示" />
      <div class="row">
        <button type="button" class="btn" id="btn-present">立即全屏</button>
        <button type="button" class="btn btn-ghost" id="btn-sched">20 秒后调度</button>
        <button type="button" class="btn btn-danger" id="btn-cancel">取消全部</button>
      </div>
    </section>`,
    main: utilPreamble('demo-alert', 'sepzok.alert.present / schedule') + `
$('lede').textContent = '演示 sepzok.alert。预览环境可能拒写或能力不足——须诚实提示。'

function hasAlert() {
  return typeof sepzok !== 'undefined' && sepzok.alert
}

async function boot() {
  installKeyboardAssist()
  if (!hasAlert()) {
    showApiBanner('当前环境无 sepzok.alert。')
    setStatus('API 不可用', 'error')
    return
  }
  $('btn-present').onclick = async () => {
    try {
      const r = await sepzok.alert.present({
        title: $('title').value.trim() || '回来开工',
        body: $('body').value.trim(),
        tag: PREFIX + 'present',
        vibrate: true,
        sound: true,
      })
      setStatus('结果：' + (r && r.action ? r.action : JSON.stringify(r)), 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }
  $('btn-sched').onclick = async () => {
    try {
      var cap = await sepzok.alert.getCapabilities()
      if (!cap.backgroundReliable) {
        await sepzok.alert.requestPermission()
        cap = await sepzok.alert.getCapabilities()
      }
      if (!cap.backgroundReliable) {
        setStatus('后台唤起未就绪：' + ((cap.needsSettings || []).join(', ') || '缺少权限'), 'error')
        return
      }
      await sepzok.alert.schedule({
        in: 20_000,
        title: $('title').value.trim() || '回来开工',
        body: $('body').value.trim(),
        tag: PREFIX + 'sched',
      })
      setStatus('已调度约 20 秒后全屏唤起', 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }
  $('btn-cancel').onclick = async () => {
    try {
      await sepzok.alert.cancelAll()
      setStatus('已取消', 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }
}
boot()
`,
  }

  s['demo-share-receive'] = {
    title: '接收分享演示',
    lede: '须 set_meta(acceptShare)；RunView 中 consume 一次入站分享。',
    api: 'sepzok.share + acceptShare（share-receive）',
    meta: {
      acceptShare: { mimeTypes: ['text/plain', 'text/*', 'image/*'] },
    },
    body: `    <section class="panel">
      <p class="hint">Studio：set_meta({ acceptShare: { mimeTypes: ['text/plain','text/*','image/*'] } })</p>
      <div class="row">
        <button type="button" class="btn" id="btn-consume">读取待处理分享</button>
        <button type="button" class="btn btn-ghost" id="btn-clear">清空本地记录</button>
      </div>
      <div class="out" id="out">尚未读取</div>
    </section>`,
    main: utilPreamble('demo-share-receive', 'sepzok.share.getPending / consume') + `
$('lede').textContent = '接收系统分享。Studio 预览通常无 sepzok.share。'

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share
}

async function boot() {
  installKeyboardAssist()
  const last = loadJSON(KEYS.log, null)
  if (last) $('out').textContent = JSON.stringify(last, null, 2)

  if (!hasShare()) {
    showApiBanner('当前环境无 sepzok.share（预览常见）。复制到真机 RunView 后再测。')
    setStatus('API 不可用', 'error')
  }

  $('btn-consume').onclick = async () => {
    if (!hasShare()) {
      setStatus('无 sepzok.share，无法读取', 'error')
      return
    }
    try {
      const pending =
        typeof sepzok.share.consume === 'function'
          ? await sepzok.share.consume()
          : await sepzok.share.getPending()
      if (!pending) {
        setStatus('没有待处理分享', 'error')
        $('out').textContent = '空'
        return
      }
      saveJSON(KEYS.log, { at: Date.now(), pending })
      $('out').textContent = JSON.stringify(pending, null, 2)
      setStatus('已接收并写入本地前缀键', 'ok')
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e), 'error')
    }
  }
  $('btn-clear').onclick = () => {
    localStorage.removeItem(KEYS.log)
    $('out').textContent = '已清空'
    setStatus('已清空本地记录', 'ok')
  }
}
boot()
`,
  }

  s['demo-share-send'] = {
    title: '发出分享演示',
    lede: 'sepzok.share.send 导出文本；无 API 时诚实失败。',
    api: 'sepzok.share.send（share-send）',
    body: `    <section class="panel">
      <label for="text">分享文本</label>
      <textarea id="text">来自随造官方模板的分享演示</textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-send">分享文本</button>
      </div>
    </section>`,
    main: utilPreamble('demo-share-send', 'sepzok.share.send') + `
$('lede').textContent = '发出分享。勿臆造 Web Share 绕过宿主。'
installKeyboardAssist()
const draft = loadJSON(KEYS.draft, '')
if (typeof draft === 'string' && draft) $('text').value = draft

function hasShare() {
  return typeof sepzok !== 'undefined' && sepzok.share && typeof sepzok.share.send === 'function'
}

if (!hasShare()) {
  showApiBanner('当前环境无 sepzok.share.send。')
  setStatus('API 不可用', 'error')
}

$('btn-send').onclick = async () => {
  const text = $('text').value
  saveJSON(KEYS.draft, text)
  if (!hasShare()) {
    setStatus('无 sepzok.share.send，未分享', 'error')
    return
  }
  try {
    await sepzok.share.send({ mimeType: 'text/plain', text })
    setStatus('已调用分享', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }

  s['demo-capability'] = {
    title: '能力调用演示',
    lede: 'sepzok.capability.invoke；无网关时诚实报错，禁止假成功。',
    api: 'sepzok.capability（capability-invoke）',
    body: `    <section class="panel">
      <div class="row">
        <button type="button" class="btn" id="btn-list">列出能力</button>
        <button type="button" class="btn btn-ghost" id="btn-ping">尝试 invoke 示例</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('demo-capability', 'sepzok.capability.listCapabilities / invoke') + `
$('lede').textContent = '设备内网关能力调用演示。'
installKeyboardAssist()

function hasCap() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

if (!hasCap()) {
  showApiBanner('当前环境无 sepzok.capability。')
  setStatus('API 不可用', 'error')
}

$('btn-list').onclick = async () => {
  if (!hasCap()) {
    setStatus('无 capability API', 'error')
    return
  }
  try {
    const caps = await sepzok.capability.listCapabilities()
    $('out').textContent = JSON.stringify(caps, null, 2)
    setStatus('已列出 ' + (Array.isArray(caps) ? caps.length : 0) + ' 项', 'ok')
    saveJSON(KEYS.log, { at: Date.now(), caps })
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}

$('btn-ping').onclick = async () => {
  if (!hasCap()) {
    setStatus('无 capability API', 'error')
    return
  }
  try {
    // Example only — connection may not exist; surface real error.
    const r = await sepzok.capability.invoke('sepzok-llm', 'chat_completions', {
      body: { messages: [{ role: 'user', content: 'ping' }] },
    })
    $('out').textContent = JSON.stringify(r, null, 2)
    setStatus('invoke 返回', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
    $('out').textContent = String(e)
  }
}
`,
  }

  s['demo-local-storage'] = {
    title: '本地存储前缀演示',
    lede: '带应用前缀的 localStorage；复制件存储隔离。',
    api: 'localStorage 前缀（local-storage-prefix）',
    body: `    <section class="panel">
      <label for="note">笔记</label>
      <textarea id="note" placeholder="写入带前缀的键"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-save">保存</button>
        <button type="button" class="btn btn-danger" id="btn-clear">清除</button>
      </div>
      <p class="hint" id="keyhint"></p>
    </section>`,
    main: utilPreamble('demo-local-storage', 'prefixed localStorage keys') + `
$('lede').textContent = '键前缀隔离演示。宿主可按 appId 再隔离一层。'
installKeyboardAssist()
$('keyhint').textContent = '键：' + KEYS.draft
$('note').value = loadJSON(KEYS.draft, '') || ''
$('btn-save').onclick = () => {
  if (saveJSON(KEYS.draft, $('note').value)) setStatus('已保存', 'ok')
}
$('btn-clear').onclick = () => {
  localStorage.removeItem(KEYS.draft)
  $('note').value = ''
  setStatus('已清除', 'ok')
}
`,
  }

  s['demo-mobile-safe'] = {
    title: '安全区与键盘',
    lede: 'viewport-fit / safe-area / 键盘顶起布局。',
    api: 'mobile-safe-layout + installKeyboardAssist',
    body: `    <section class="panel">
      <p class="hint">顶栏已加 safe-area；聚焦下方输入应滚动可见。</p>
      <label for="msg">试着弹出键盘</label>
      <textarea id="msg" placeholder="输入时观察是否被软键盘挡住"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-save">保存草稿</button>
      </div>
    </section>
    <div style="height:40vh"></div>`,
    main: utilPreamble('demo-mobile-safe', 'safe-area + visualViewport keyboard assist') + `
$('lede').textContent = '移动端安全区与键盘协助。'
installKeyboardAssist()
$('msg').value = loadJSON(KEYS.draft, '') || ''
$('btn-save').onclick = () => {
  if (saveJSON(KEYS.draft, $('msg').value)) setStatus('草稿已保存', 'ok')
}
`,
  }

  s['demo-orientation'] = {
    title: '首选方向',
    lede: '须 Studio set_meta({ preferredOrientation: "landscape" })；沙箱内勿 lock。',
    api: 'preferredOrientation（preferred-orientation）',
    meta: { preferredOrientation: 'landscape' },
    body: `    <section class="panel">
      <p class="hint">本模板声明横屏。宿主强制旋转；应用按横屏舞台布局。</p>
      <div class="out" id="out"></div>
      <div class="row">
        <button type="button" class="btn" id="btn-measure">测量舞台</button>
      </div>
    </section>`,
    main: utilPreamble('demo-orientation', 'set_meta preferredOrientation — host lock') + `
$('lede').textContent = '横屏舞台演示。禁止只提示用户打开系统旋转。'
installKeyboardAssist()

function measure() {
  const w = Math.max(window.innerWidth, window.innerHeight)
  const h = Math.min(window.innerWidth, window.innerHeight)
  const text = '逻辑横屏舞台约 ' + w + ' × ' + h + '\\ninner=' + window.innerWidth + '×' + window.innerHeight
  $('out').textContent = text
  saveJSON(KEYS.log, { w, h, at: Date.now() })
  setStatus('已测量', 'ok')
}
$('btn-measure').onclick = measure
measure()
`,
  }

  s['demo-status-bar'] = {
    title: '状态栏主题',
    lede: 'themeColor / colorScheme 由 set_meta；页面背景应匹配。',
    api: 'status-bar-theme',
    meta: { themeColor: '#0b6e4f', colorScheme: 'dark' },
    body: `    <section class="panel">
      <p class="hint">Studio：set_meta({ themeColor: '#0b6e4f', colorScheme: 'dark' })</p>
      <p>本页背景与主题色连续，配合 safe-area 顶栏。</p>
      <div class="row">
        <button type="button" class="btn" id="btn-note">记下说明</button>
      </div>
    </section>`,
    main: utilPreamble('demo-status-bar', 'themeColor / colorScheme via set_meta') + `
$('lede').textContent = '状态栏主题跟随应用；勿从 iframe 调系统 UI。'
document.body.style.background = '#0b6e4f'
document.body.style.color = '#f4fff9'
installKeyboardAssist()
$('btn-note').onclick = () => {
  saveJSON(KEYS.draft, { themeColor: '#0b6e4f', colorScheme: 'dark' })
  setStatus('已写入本地说明（真实主题仍靠 set_meta）', 'ok')
}
`,
  }

  s['demo-ports'] = {
    title: '场景端口发出',
    lede: 'sepzok.ports.emit 最小输出；须包声明 ports。',
    api: 'sepzok.ports（ports-emit）',
    body: `    <section class="panel">
      <label for="title">资料标题</label>
      <input id="title" value="示例资料" />
      <label for="text">正文</label>
      <textarea id="text">端口发出演示</textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-emit">emit material.ready</button>
        <button type="button" class="btn btn-ghost" id="btn-pending">读取 pending</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('demo-ports', 'sepzok.ports.emit / getPending') + `
$('lede').textContent = '场景端口演示。无桥时诚实失败。'
installKeyboardAssist()

function hasPorts() {
  return typeof sepzok !== 'undefined' && sepzok.ports
}

if (!hasPorts()) {
  showApiBanner('当前环境无 sepzok.ports（须宿主注入且包声明 ports）。')
  setStatus('API 不可用', 'error')
}

$('btn-emit').onclick = async () => {
  if (!hasPorts()) {
    setStatus('无 sepzok.ports', 'error')
    return
  }
  try {
    const payload = {
      type: 'data',
      mimeType: 'application/vnd.pocket.material+json',
      json: {
        title: $('title').value.trim() || '未命名',
        text: $('text').value,
        capturedAt: new Date().toISOString(),
      },
    }
    const r = await sepzok.ports.emit('material.ready', payload)
    $('out').textContent = JSON.stringify(r, null, 2)
    saveJSON(KEYS.draft, payload.json)
    setStatus('已 emit', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}

$('btn-pending').onclick = async () => {
  if (!hasPorts() || typeof sepzok.ports.getPending !== 'function') {
    setStatus('无 getPending', 'error')
    return
  }
  try {
    const p = await sepzok.ports.getPending()
    $('out').textContent = JSON.stringify(p, null, 2)
    setStatus(p ? '有 pending' : '无 pending', p ? 'ok' : 'error')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }

  s['demo-harness'] = {
    title: '会话归档演示',
    lede: 'sepzok.harness.archiveSession；勿静默清空历史。',
    api: 'sepzok.harness（harness-archive）',
    body: `    <section class="panel">
      <label for="msg">模拟一条用户消息</label>
      <textarea id="msg">今天完成了模板演示</textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-archive">归档会话</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('demo-harness', 'sepzok.harness.archiveSession') + `
$('lede').textContent = '归档当前会话，而不是直接 wipe。'
installKeyboardAssist()
$('msg').value = loadJSON(KEYS.draft, '今天完成了模板演示') || ''

function hasHarness() {
  return (
    typeof sepzok !== 'undefined' &&
    sepzok.harness &&
    typeof sepzok.harness.archiveSession === 'function'
  )
}

if (!hasHarness()) {
  showApiBanner('当前环境无 sepzok.harness.archiveSession。')
  setStatus('API 不可用', 'error')
}

$('btn-archive').onclick = async () => {
  const text = $('msg').value.trim()
  saveJSON(KEYS.draft, text)
  if (!hasHarness()) {
    setStatus('无 harness API，未归档', 'error')
    return
  }
  try {
    const messages = [{ role: 'user', content: text || '（空）' }]
    const r = await sepzok.harness.archiveSession({
      messages,
      title: 'demo-harness',
    })
    $('out').textContent = JSON.stringify(r, null, 2)
    setStatus('已请求归档', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }

  const aiChatBody = `    <section class="panel">
      <label for="prompt">提问</label>
      <textarea id="prompt" placeholder="短问题…"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-send">发送</button>
        <button type="button" class="btn btn-ghost" id="btn-cancel" hidden>取消</button>
      </div>
      <div class="out" id="out"></div>
      <p class="hint">Studio：set_meta requestedCapabilities pocket-llm / chat_completions。禁止硬编码 API Key。</p>
    </section>`

  s['demo-ai-chat'] = {
    title: 'AI 短答演示',
    lede: 'sepzok.ai.chat one-shot；无网关时诚实提示。',
    api: 'sepzok.ai.chat（ai-chat-oneshot）',
    meta: { requestedCapabilities: LLM_CAPS },
    body: aiChatBody,
    main: utilPreamble('demo-ai-chat', 'sepzok.ai.chat one-shot — never hardcode keys') + `
$('lede').textContent = '短答演示。须宿主 LLM + 授权。'
installKeyboardAssist()
$('prompt').value = loadJSON(KEYS.draft, '用一句话介绍随造轻应用') || ''
$('btn-cancel').hidden = true

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function'
}

if (!hasChat()) {
  showApiBanner('当前无 sepzok.ai.chat（请配对网关并授权 chat_completions）。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-send').onclick = async () => {
  const prompt = $('prompt').value.trim()
  if (!prompt) return
  saveJSON(KEYS.draft, prompt)
  if (!hasChat()) {
    setStatus('无 sepzok.ai.chat', 'error')
    return
  }
  setStatus('请求中…')
  $('btn-send').disabled = true
  try {
    const result = await sepzok.ai.chat({
      messages: [{ role: 'user', content: prompt }],
    })
    const data = result?.result?.data ?? result?.data ?? result
    const text = data?.choices?.[0]?.message?.content
    if (typeof text === 'string' && text.trim()) {
      $('out').textContent = text.trim()
      setStatus('完成', 'ok')
    } else {
      setStatus('模型返回为空或无法解析', 'error')
      $('out').textContent = JSON.stringify(data, null, 2)
    }
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  } finally {
    $('btn-send').disabled = false
  }
}
`,
  }

  s['demo-ai-chat-stream'] = {
    title: 'AI 流式演示',
    lede: 'sepzok.ai.chatStream + 取消；Studio 预览通常不可用。',
    api: 'sepzok.ai.chatStream（ai-chat-stream）',
    meta: { requestedCapabilities: LLM_CAPS },
    body: aiChatBody,
    main: utilPreamble('demo-ai-chat-stream', 'sepzok.ai.chatStream + cancel') + `
$('lede').textContent = '流式演示。预览不可用时须提示，勿假成功。'
installKeyboardAssist()
$('prompt').value = loadJSON(KEYS.draft, '写三句开场白') || ''
$('btn-cancel').hidden = false
/** @type {{ cancel: function } | null} */
let handle = null

function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chatStream === 'function'
}

if (!hasStream()) {
  showApiBanner('当前无 sepzok.ai.chatStream（预览常见）。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-send').onclick = () => {
  const prompt = $('prompt').value.trim()
  if (!prompt) return
  saveJSON(KEYS.draft, prompt)
  if (!hasStream()) {
    setStatus('无 chatStream', 'error')
    return
  }
  $('out').textContent = ''
  setStatus('流式生成中…')
  $('btn-send').disabled = true
  handle = sepzok.ai.chatStream({
    messages: [{ role: 'user', content: prompt }],
    onDelta: (t) => {
      $('out').textContent += t
    },
    onDone: (p) => {
      setStatus('完成 ' + ((p && p.text) || $('out').textContent).length + ' 字', 'ok')
      $('btn-send').disabled = false
      handle = null
    },
    onError: (e) => {
      setStatus(e || '流式错误', 'error')
      $('btn-send').disabled = false
      handle = null
    },
  })
}

$('btn-cancel').onclick = () => {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel()
    setStatus('已取消', 'error')
    $('btn-send').disabled = false
    handle = null
  }
}
`,
  }

  const slmChatBody = `    <section class="panel">
      <label for="prompt">提问</label>
      <textarea id="prompt" placeholder="短问题…"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-send">发送</button>
        <button type="button" class="btn btn-ghost" id="btn-cancel" hidden>取消</button>
      </div>
      <div class="out" id="out"></div>
      <p class="hint">Studio：set_meta requestedCapabilities sepzok-reply / chat_completions。禁止硬编码 API Key。勿调用 sepzok.ai。</p>
    </section>`

  s['demo-reply-chat'] = {
    title: '本机短答演示',
    lede: 'sepzok.reply.chat one-shot；须安装版已下载本机模型。',
    api: 'sepzok.reply.chat（reply-chat-oneshot）',
    meta: { requestedCapabilities: SLM_CAPS },
    body: slmChatBody,
    main: utilPreamble('demo-reply-chat', 'sepzok.reply.chat one-shot — never hardcode keys') + `
$('lede').textContent = '本机短答。须 sepzok-reply + 已加载模型。'
installKeyboardAssist()
$('prompt').value = loadJSON(KEYS.draft, '用一句话介绍你自己') || ''
$('btn-cancel').hidden = true

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chat === 'function'
}

if (!hasChat()) {
  showApiBanner('当前无 sepzok.reply.chat。请在安装版设置 → 本机模型下载并加载。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-send').onclick = async () => {
  const prompt = $('prompt').value.trim()
  if (!prompt) return
  saveJSON(KEYS.draft, prompt)
  if (!hasChat()) {
    setStatus('无 sepzok.reply.chat', 'error')
    return
  }
  setStatus('请求中…')
  $('btn-send').disabled = true
  try {
    const result = await sepzok.reply.chat({
      messages: [{ role: 'user', content: prompt }],
    })
    const data = result?.result?.data ?? result?.data ?? result
    const text = data?.choices?.[0]?.message?.content
    if (typeof text === 'string' && text.trim()) {
      $('out').textContent = text.trim()
      setStatus('完成', 'ok')
    } else {
      setStatus('本机模型返回为空或无法解析', 'error')
      $('out').textContent = JSON.stringify(data, null, 2)
    }
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  } finally {
    $('btn-send').disabled = false
  }
}
`,
  }

  s['demo-reply-chat-stream'] = {
    title: '本机流式演示',
    lede: 'sepzok.reply.chatStream + 取消；须安装版已下载本机模型。',
    api: 'sepzok.reply.chatStream（reply-chat-stream）',
    meta: { requestedCapabilities: SLM_CAPS },
    body: slmChatBody,
    main: utilPreamble('demo-reply-chat-stream', 'sepzok.reply.chatStream + cancel') + `
$('lede').textContent = '本机流式。预览不可用时须提示，勿假成功。'
installKeyboardAssist()
$('prompt').value = loadJSON(KEYS.draft, '写三句开场白') || ''
$('btn-cancel').hidden = false
/** @type {{ cancel: function } | null} */
let handle = null

function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.reply && typeof sepzok.reply.chatStream === 'function'
}

if (!hasStream()) {
  showApiBanner('当前无 sepzok.reply.chatStream。请在安装版下载本机模型。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-send').onclick = () => {
  const prompt = $('prompt').value.trim()
  if (!prompt) return
  saveJSON(KEYS.draft, prompt)
  if (!hasStream()) {
    setStatus('无 chatStream', 'error')
    return
  }
  $('out').textContent = ''
  setStatus('流式生成中…')
  $('btn-send').disabled = true
  handle = sepzok.reply.chatStream({
    messages: [{ role: 'user', content: prompt }],
    onDelta: (t) => {
      $('out').textContent += t
    },
    onDone: (p) => {
      setStatus('完成 ' + ((p && p.text) || $('out').textContent).length + ' 字', 'ok')
      $('btn-send').disabled = false
      handle = null
    },
    onError: (e) => {
      setStatus(e || '流式错误', 'error')
      $('btn-send').disabled = false
      handle = null
    },
  })
}

$('btn-cancel').onclick = () => {
  if (handle && typeof handle.cancel === 'function') {
    handle.cancel()
    setStatus('已取消', 'error')
    $('btn-send').disabled = false
    handle = null
  }
}
`,
  }

  s['demo-lan-room'] = {
    title: '局域网房间',
    lede: 'sepzok.lan 房间；须 Android APK + 同 Wi‑Fi。',
    api: 'sepzok.lan（lan-room）',
    body: `    <section class="panel">
      <div class="row">
        <button type="button" class="btn" id="btn-create">创建房间</button>
      </div>
      <label for="join">加入文本 / joinText</label>
      <textarea id="join" placeholder="粘贴对端 joinText"></textarea>
      <div class="row">
        <button type="button" class="btn btn-ghost" id="btn-join">加入</button>
        <button type="button" class="btn" id="btn-send">发送 ping</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('demo-lan-room', 'sepzok.lan createRoom / joinRoom / send') + `
$('lede').textContent = '局域网联机演示。桌面/预览通常不可用。'
installKeyboardAssist()

function hasLan() {
  return typeof sepzok !== 'undefined' && sepzok.lan
}

async function ensure() {
  if (!hasLan()) throw new Error('当前环境无 sepzok.lan（须 Android APK + 同 Wi‑Fi）')
  const ok = await sepzok.lan.isAvailable()
  if (!ok) throw new Error('局域网联机不可用（需要 Android APK + Wi‑Fi）')
}

;(async () => {
  try {
    await ensure()
    showApiBanner('')
    setStatus('LAN 可用', 'ok')
  } catch (e) {
    showApiBanner(e instanceof Error ? e.message : String(e))
    setStatus('API 不可用', 'error')
  }
})()

if (hasLan() && typeof sepzok.lan.onMessage === 'function') {
  sepzok.lan.onMessage((msg) => {
    $('out').textContent += '\\n<< ' + JSON.stringify(msg)
  })
}

$('btn-create').onclick = async () => {
  try {
    await ensure()
    const room = await sepzok.lan.createRoom()
    $('out').textContent = JSON.stringify(room, null, 2)
    if (room && room.joinText) $('join').value = room.joinText
    saveJSON(KEYS.log, room)
    setStatus('房间已创建', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}

$('btn-join').onclick = async () => {
  try {
    await ensure()
    const joinText = $('join').value.trim()
    if (!joinText) {
      setStatus('需要 joinText', 'error')
      return
    }
    const r = await sepzok.lan.joinRoom({ joinText })
    $('out').textContent = JSON.stringify(r, null, 2)
    setStatus('已加入', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}

$('btn-send').onclick = async () => {
  try {
    await ensure()
    await sepzok.lan.send({ type: 'chat', text: 'ping ' + Date.now() })
    setStatus('已发送', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }

  // —— guide / standard apps ——
  s['xiangqi-drill'] = {
    title: '象棋残局练习',
    lede: '本地中国象棋残局；合法走子与悔棋；非联机。',
    api: 'localStorage + 本地规则（无联机）',
    body: `    <section class="panel">
      <p class="hint">简化残局：红方车 vs 黑将。点击己方棋 → 目标格。</p>
      <div class="board" id="board" style="grid-template-columns:repeat(3,48px)"></div>
      <div class="row">
        <button type="button" class="btn" id="btn-reset">重置</button>
        <button type="button" class="btn btn-ghost" id="btn-undo">悔棋</button>
      </div>
    </section>`,
    main: utilPreamble('xiangqi-drill', 'local xiangqi drill — no network') + `
$('lede').textContent = '象棋残局练习（教学简化盘）。'
installKeyboardAssist()

/** Minimal 3×3 drill: r=rook, k=king, .=empty; red bottom. */
let cells = loadJSON(KEYS.draft, null)
if (!Array.isArray(cells) || cells.length !== 9) {
  cells = ['.', 'k', '.', '.', '.', '.', '.', 'r', '.']
}
let history = []
let selected = -1

function render() {
  const board = $('board')
  board.innerHTML = ''
  cells.forEach((c, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn btn-ghost'
    b.style.minWidth = '48px'
    b.textContent = c === 'r' ? '车' : c === 'k' ? '将' : '·'
    if (i === selected) b.style.outline = '2px solid var(--accent)'
    b.onclick = () => onCell(i)
    board.appendChild(b)
  })
  saveJSON(KEYS.draft, cells)
}

function onCell(i) {
  if (selected < 0) {
    if (cells[i] === 'r') selected = i
    render()
    return
  }
  if (i === selected) {
    selected = -1
    render()
    return
  }
  // rook moves orthogonally on 3×3
  const sr = (selected / 3) | 0
  const sc = selected % 3
  const tr = (i / 3) | 0
  const tc = i % 3
  if (sr !== tr && sc !== tc) {
    setStatus('车只能直线走', 'error')
    return
  }
  history.push(cells.slice())
  cells[i] = 'r'
  cells[selected] = '.'
  selected = -1
  if (!cells.includes('k')) setStatus('将已吃掉（演示胜利）', 'ok')
  else setStatus('已走子', 'ok')
  render()
}

$('btn-reset').onclick = () => {
  history = []
  cells = ['.', 'k', '.', '.', '.', '.', '.', 'r', '.']
  selected = -1
  setStatus('已重置', 'ok')
  render()
}
$('btn-undo').onclick = () => {
  if (!history.length) {
    setStatus('无可悔棋', 'error')
    return
  }
  cells = history.pop()
  selected = -1
  setStatus('已悔棋', 'ok')
  render()
}
render()
`,
  }

  s['mahjong-score'] = {
    title: '麻将计分器',
    lede: '四人局分记录；非完整牌面/联机。',
    api: 'localStorage 计分',
    body: `    <section class="panel">
      <div id="scores" class="board"></div>
      <label for="delta">本局加减分（逗号分隔四人）</label>
      <input id="delta" placeholder="例如 8,-4,-2,-2" />
      <div class="row">
        <button type="button" class="btn" id="btn-apply">记账</button>
        <button type="button" class="btn btn-danger" id="btn-reset">清零</button>
      </div>
    </section>`,
    main: utilPreamble('mahjong-score', 'local four-player score pad') + `
$('lede').textContent = '四人麻将计分（本地）。'
installKeyboardAssist()
const names = ['东', '南', '西', '北']
let scores = loadJSON(KEYS.draft, [0, 0, 0, 0])
if (!Array.isArray(scores) || scores.length !== 4) scores = [0, 0, 0, 0]

function render() {
  $('scores').innerHTML = names
    .map((n, i) => '<div class="panel" style="margin:0"><strong>' + n + '</strong> <span class="pill">' + scores[i] + '</span></div>')
    .join('')
  saveJSON(KEYS.draft, scores)
}
$('btn-apply').onclick = () => {
  const parts = $('delta').value.split(',').map((x) => Number(String(x).trim()))
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) {
    setStatus('请输入四个数字，逗号分隔', 'error')
    return
  }
  const sum = parts.reduce((a, b) => a + b, 0)
  if (sum !== 0) {
    setStatus('四人加减分之和应为 0（当前 ' + sum + '）', 'error')
    return
  }
  scores = scores.map((s, i) => s + parts[i])
  setStatus('已记账', 'ok')
  render()
}
$('btn-reset').onclick = () => {
  scores = [0, 0, 0, 0]
  setStatus('已清零', 'ok')
  render()
}
render()
`,
  }

  s['moba-minimap'] = {
    title: '迷你推塔战',
    lede: '简化三路推塔单机演示。',
    api: 'local tick loop',
    meta: { preferredOrientation: 'landscape' },
    body: `    <section class="panel">
      <p class="hint">点「推进」消耗能量推一条线；敌塔同步推进。</p>
      <div id="lanes"></div>
      <p>能量：<span id="energy">0</span></p>
      <div class="row">
        <button type="button" class="btn" data-lane="0">上路</button>
        <button type="button" class="btn" data-lane="1">中路</button>
        <button type="button" class="btn" data-lane="2">下路</button>
        <button type="button" class="btn btn-ghost" id="btn-reset">重置</button>
      </div>
    </section>`,
    main: utilPreamble('moba-minimap', 'toy three-lane push demo') + `
$('lede').textContent = '迷你推塔（单机）。建议横屏 preferredOrientation。'
installKeyboardAssist()
let state = loadJSON(KEYS.draft, null) || { energy: 5, lanes: [0, 0, 0], enemy: [0, 0, 0] }

function render() {
  $('energy').textContent = String(state.energy)
  $('lanes').innerHTML = [0, 1, 2]
    .map((i) => {
      return (
        '<div class="row">线' +
        (i + 1) +
        ' 我 ' +
        state.lanes[i] +
        ' / 敌 ' +
        state.enemy[i] +
        '</div>'
      )
    })
    .join('')
  saveJSON(KEYS.draft, state)
  if (state.lanes.some((v) => v >= 10)) setStatus('推掉敌塔（演示胜利）', 'ok')
  if (state.enemy.some((v) => v >= 10)) setStatus('基地被推掉', 'error')
}

document.querySelectorAll('[data-lane]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const i = Number(btn.getAttribute('data-lane'))
    if (state.energy < 1) {
      setStatus('能量不足', 'error')
      return
    }
    state.energy -= 1
    state.lanes[i] += 2
    state.enemy = state.enemy.map((v) => v + 1)
    state.energy += 1
    render()
  })
})
$('btn-reset').onclick = () => {
  state = { energy: 5, lanes: [0, 0, 0], enemy: [0, 0, 0] }
  setStatus('已重置', 'ok')
  render()
}
render()
`,
  }

  s['royale-circle'] = {
    title: '收圈生存',
    lede: '本地 bot 收圈小游戏。',
    api: 'local game loop',
    body: `    <section class="panel">
      <p>圈半径：<span id="r">100</span> · 你的距离：<span id="d">0</span></p>
      <div class="row">
        <button type="button" class="btn" id="btn-in">向内跑</button>
        <button type="button" class="btn btn-ghost" id="btn-tick">推进一拍</button>
        <button type="button" class="btn btn-danger" id="btn-reset">重开</button>
      </div>
    </section>`,
    main: utilPreamble('royale-circle', 'local shrink-circle survival toy') + `
$('lede').textContent = '收圈生存（本地 bot 节奏）。'
installKeyboardAssist()
let g = loadJSON(KEYS.draft, null) || { r: 100, d: 40, alive: true }

function render() {
  $('r').textContent = String(g.r)
  $('d').textContent = String(g.d)
  saveJSON(KEYS.draft, g)
  if (!g.alive) setStatus('已出局：距离大于圈半径', 'error')
}

$('btn-in').onclick = () => {
  if (!g.alive) return
  g.d = Math.max(0, g.d - 12)
  setStatus('向安全区移动', 'ok')
  render()
}
$('btn-tick').onclick = () => {
  if (!g.alive) return
  g.r = Math.max(10, g.r - 8)
  g.d += 5 // bot pressure
  if (g.d > g.r) g.alive = false
  else setStatus('圈在收缩', 'ok')
  render()
}
$('btn-reset').onclick = () => {
  g = { r: 100, d: 40, alive: true }
  setStatus('已重开', 'ok')
  render()
}
render()
`,
  }

  s['fitness-log'] = {
    title: '健身打卡',
    lede: '动作组数与周历打卡；本地存储。',
    api: 'localStorage 打卡',
    body: `    <section class="panel">
      <label for="move">动作</label>
      <input id="move" value="深蹲" />
      <label for="sets">组数</label>
      <input id="sets" type="number" value="3" />
      <div class="row">
        <button type="button" class="btn" id="btn-log">记下今日</button>
      </div>
      <div class="list" id="list"></div>
    </section>`,
    main: utilPreamble('fitness-log', 'local workout check-ins') + `
$('lede').textContent = '健身打卡（本地）。'
installKeyboardAssist()
let logs = loadJSON(KEYS.draft, [])
if (!Array.isArray(logs)) logs = []

function render() {
  $('list').textContent = logs.length
    ? logs
        .slice()
        .reverse()
        .map((x) => x.day + ' · ' + x.move + ' × ' + x.sets)
        .join('\\n')
    : '还没有记录'
  saveJSON(KEYS.draft, logs)
}
$('btn-log').onclick = () => {
  const move = $('move').value.trim() || '动作'
  const sets = Number($('sets').value) || 0
  const day = new Date().toISOString().slice(0, 10)
  logs.push({ day, move, sets, at: Date.now() })
  setStatus('已打卡', 'ok')
  render()
}
render()
`,
  }

  s['news-clip'] = {
    title: '资讯收藏夹',
    lede: '标题与链接本地收藏。',
    api: 'localStorage 收藏',
    body: `    <section class="panel">
      <label for="title">标题</label>
      <input id="title" />
      <label for="url">链接</label>
      <input id="url" placeholder="https://" />
      <div class="row">
        <button type="button" class="btn" id="btn-add">收藏</button>
      </div>
      <div class="list" id="list"></div>
    </section>`,
    main: utilPreamble('news-clip', 'local link clips') + `
$('lede').textContent = '资讯收藏（本地，不抓取网页）。'
installKeyboardAssist()
let items = loadJSON(KEYS.draft, [])
if (!Array.isArray(items)) items = []

function render() {
  $('list').textContent = items.length
    ? items.map((x) => x.title + '\\n' + x.url).join('\\n\\n')
    : '暂无收藏'
  saveJSON(KEYS.draft, items)
}
$('btn-add').onclick = () => {
  const title = $('title').value.trim()
  const url = $('url').value.trim()
  if (!title || !url) {
    setStatus('标题与链接都要填', 'error')
    return
  }
  items.push({ title, url, at: Date.now() })
  $('title').value = ''
  $('url').value = ''
  setStatus('已收藏', 'ok')
  render()
}
render()
`,
  }

  s['journal-sticker'] = {
    title: '手帐贴纸本',
    lede: '日记 + 心情贴纸（文字标签，无 emoji）。',
    api: 'localStorage 日记',
    body: `    <section class="panel">
      <div class="row" id="stickers"></div>
      <label for="entry">今日手记</label>
      <textarea id="entry"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-save">保存</button>
      </div>
      <div class="list" id="list"></div>
    </section>`,
    main: utilPreamble('journal-sticker', 'journal + mood sticker tags') + `
$('lede').textContent = '手帐贴纸本（本地）。'
installKeyboardAssist()
const STICKERS = ['平静', '专注', '低落', '兴奋', '感恩']
let mood = loadJSON(KEYS.log, '平静') || '平静'
let entries = loadJSON(KEYS.draft, [])
if (!Array.isArray(entries)) entries = []

function renderStickers() {
  $('stickers').innerHTML = ''
  STICKERS.forEach((name) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn btn-ghost'
    b.textContent = name
    if (name === mood) b.style.outline = '2px solid var(--accent)'
    b.onclick = () => {
      mood = name
      saveJSON(KEYS.log, mood)
      renderStickers()
    }
    $('stickers').appendChild(b)
  })
}
function renderList() {
  $('list').textContent = entries.length
    ? entries
        .slice()
        .reverse()
        .map((e) => e.day + ' [' + e.mood + '] ' + e.text)
        .join('\\n')
    : '还没有手记'
}
$('btn-save').onclick = () => {
  const text = $('entry').value.trim()
  if (!text) {
    setStatus('写一点再保存', 'error')
    return
  }
  entries.push({
    day: new Date().toISOString().slice(0, 10),
    mood,
    text,
    at: Date.now(),
  })
  saveJSON(KEYS.draft, entries)
  $('entry').value = ''
  setStatus('已保存', 'ok')
  renderList()
}
renderStickers()
renderList()
`,
  }

  s['req-board'] = {
    title: '需求看板',
    lede: '待办 / 进行中 / 完成三列。',
    api: 'localStorage 看板',
    body: `    <section class="panel">
      <label for="title">新卡片</label>
      <input id="title" placeholder="需求标题" />
      <div class="row">
        <button type="button" class="btn" id="btn-add">加入待办</button>
      </div>
      <div id="cols" class="board"></div>
    </section>`,
    main: utilPreamble('req-board', 'three-column local kanban') + `
$('lede').textContent = '需求看板（本地）。'
installKeyboardAssist()
let cards = loadJSON(KEYS.draft, [])
if (!Array.isArray(cards)) cards = []

function render() {
  const cols = [
    ['todo', '待办'],
    ['doing', '进行中'],
    ['done', '完成'],
  ]
  $('cols').innerHTML = cols
    .map(([key, label]) => {
      const list = cards.filter((c) => c.col === key)
      return (
        '<div class="panel" style="margin:0"><strong>' +
        label +
        '</strong>' +
        list
          .map((c) => {
            return (
              '<div class="row"><span>' +
              c.title +
              '</span><button type="button" class="btn btn-ghost" data-id="' +
              c.id +
              '">推进</button></div>'
            )
          })
          .join('') +
        '</div>'
      )
    })
    .join('')
  $('cols').querySelectorAll('[data-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id')
      const c = cards.find((x) => x.id === id)
      if (!c) return
      c.col = c.col === 'todo' ? 'doing' : c.col === 'doing' ? 'done' : 'done'
      saveJSON(KEYS.draft, cards)
      render()
    })
  })
  saveJSON(KEYS.draft, cards)
}

$('btn-add').onclick = () => {
  const title = $('title').value.trim()
  if (!title) {
    setStatus('请填写标题', 'error')
    return
  }
  cards.push({ id: String(Date.now()), title, col: 'todo' })
  $('title').value = ''
  setStatus('已加入待办', 'ok')
  render()
}
render()
`,
  }

  s['tutor-quiz'] = {
    title: '陪学小测本',
    lede: '家长出题小测工具（本地）。',
    api: 'localStorage 题库',
    body: `    <section class="panel">
      <label for="q">题目</label>
      <input id="q" />
      <label for="a">参考答案</label>
      <input id="a" />
      <div class="row">
        <button type="button" class="btn" id="btn-add">加入题库</button>
        <button type="button" class="btn btn-ghost" id="btn-quiz">抽一题</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('tutor-quiz', 'local parent quiz cards') + `
$('lede').textContent = '陪学小测（本地题库；可选后续接 LLM 出题）。'
installKeyboardAssist()
let bank = loadJSON(KEYS.draft, [])
if (!Array.isArray(bank)) bank = []

$('btn-add').onclick = () => {
  const q = $('q').value.trim()
  const a = $('a').value.trim()
  if (!q || !a) {
    setStatus('题目与答案都要填', 'error')
    return
  }
  bank.push({ q, a, at: Date.now() })
  saveJSON(KEYS.draft, bank)
  $('q').value = ''
  $('a').value = ''
  setStatus('已加入，共 ' + bank.length + ' 题', 'ok')
}
$('btn-quiz').onclick = () => {
  if (!bank.length) {
    setStatus('题库为空', 'error')
    return
  }
  const item = bank[(Math.random() * bank.length) | 0]
  $('out').textContent = '问：' + item.q + '\\n\\n（点下面显示答案）'
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'btn btn-ghost'
  btn.textContent = '显示参考答案'
  btn.onclick = () => {
    $('out').textContent = '问：' + item.q + '\\n答：' + item.a
  }
  $('out').appendChild(document.createElement('br'))
  $('out').appendChild(btn)
  setStatus('已抽题', 'ok')
}
`,
  }

  s['fraction-story'] = {
    title: '分数原理闯关',
    lede: '家长讲解用的分数小游戏。',
    api: 'local quiz loop',
    body: `    <section class="panel">
      <p id="question" class="out"></p>
      <label for="ans">你的答案（小数或分数如 1/2）</label>
      <input id="ans" />
      <div class="row">
        <button type="button" class="btn" id="btn-check">提交</button>
        <button type="button" class="btn btn-ghost" id="btn-next">下一题</button>
      </div>
    </section>`,
    main: utilPreamble('fraction-story', 'fraction teaching drill') + `
$('lede').textContent = '分数原理闯关（本地）。'
installKeyboardAssist()
const levels = [
  { q: '1/2 + 1/2 = ?', ok: ['1', '2/2', '1.0'] },
  { q: '1/3 + 1/3 = ?', ok: ['2/3'] },
  { q: '一块蛋糕切 4 份，吃了 1 份是？', ok: ['1/4', '0.25'] },
]
let idx = loadJSON(KEYS.log, 0) || 0
if (typeof idx !== 'number') idx = 0

function show() {
  const lv = levels[idx % levels.length]
  $('question').textContent = '关卡 ' + ((idx % levels.length) + 1) + '：' + lv.q
  saveJSON(KEYS.log, idx)
}
$('btn-check').onclick = () => {
  const lv = levels[idx % levels.length]
  const ans = $('ans').value.trim().replace(/\\s/g, '')
  if (lv.ok.includes(ans)) {
    setStatus('正确', 'ok')
    saveJSON(KEYS.draft, { idx, ok: true })
  } else {
    setStatus('再想想：也可以写成 ' + lv.ok[0], 'error')
  }
}
$('btn-next').onclick = () => {
  idx += 1
  $('ans').value = ''
  setStatus('')
  show()
}
show()
`,
  }

  s['ai-rewrite'] = {
    title: '文案润色',
    lede: '粘贴段落流式润色；经 sepzok.ai；禁硬编码 Key。',
    api: 'sepzok.ai.chatStream（ai-chat-stream）',
    meta: { requestedCapabilities: LLM_CAPS },
    body: `    <section class="panel">
      <label for="src">原文</label>
      <textarea id="src"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-go">流式润色</button>
        <button type="button" class="btn btn-ghost" id="btn-cancel">取消</button>
      </div>
      <label>润色结果</label>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('ai-rewrite', 'sepzok.ai.chatStream rewrite — no API keys in app') + `
$('lede').textContent = '文案润色（流式）。无网关时诚实失败。'
installKeyboardAssist()
$('src').value = loadJSON(KEYS.draft, '') || ''
let handle = null

function hasStream() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chatStream === 'function'
}
if (!hasStream()) {
  showApiBanner('当前无 sepzok.ai.chatStream。请配对网关并授权。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-go').onclick = () => {
  const src = $('src').value.trim()
  if (!src) return
  saveJSON(KEYS.draft, src)
  if (!hasStream()) {
    setStatus('无 chatStream', 'error')
    return
  }
  $('out').textContent = ''
  setStatus('润色中…')
  handle = sepzok.ai.chatStream({
    messages: [
      {
        role: 'user',
        content: '请润色以下中文，保持原意，更简洁有力，只输出润色后正文：\\n\\n' + src,
      },
    ],
    onDelta: (t) => {
      $('out').textContent += t
    },
    onDone: () => setStatus('完成', 'ok'),
    onError: (e) => setStatus(e || '错误', 'error'),
  })
}
$('btn-cancel').onclick = () => {
  if (handle) handle.cancel()
  setStatus('已取消', 'error')
}
`,
  }

  s['ai-summarize'] = {
    title: '笔记摘要',
    lede: '长文要点列表；sepzok.ai.chat。',
    api: 'sepzok.ai.chat（ai-chat-oneshot）',
    meta: { requestedCapabilities: LLM_CAPS },
    body: `    <section class="panel">
      <label for="src">长文</label>
      <textarea id="src"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-go">生成要点</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('ai-summarize', 'sepzok.ai.chat summarize — no hardcoded keys') + `
$('lede').textContent = '笔记摘要（one-shot）。'
installKeyboardAssist()
$('src').value = loadJSON(KEYS.draft, '') || ''
const history = loadJSON(KEYS.log, [])
if (Array.isArray(history) && history[0]) $('out').textContent = history[0]

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function'
}
if (!hasChat()) {
  showApiBanner('当前无 sepzok.ai.chat。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-go').onclick = async () => {
  const src = $('src').value.trim()
  if (!src) return
  saveJSON(KEYS.draft, src)
  if (!hasChat()) {
    setStatus('无 sepzok.ai.chat', 'error')
    return
  }
  setStatus('摘要中…')
  try {
    const result = await sepzok.ai.chat({
      messages: [
        {
          role: 'user',
          content: '将下文总结为 3-5 条中文要点列表：\\n\\n' + src,
        },
      ],
    })
    const data = result?.result?.data ?? result?.data ?? result
    const text = data?.choices?.[0]?.message?.content
    if (!text || !String(text).trim()) {
      setStatus('返回为空', 'error')
      return
    }
    $('out').textContent = String(text).trim()
    saveJSON(KEYS.log, [String(text).trim()])
    setStatus('完成', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }

  s['ai-translate'] = {
    title: '中英互译',
    lede: '短文互译；sepzok.ai.chat。',
    api: 'sepzok.ai.chat（ai-chat-oneshot）',
    meta: { requestedCapabilities: LLM_CAPS },
    body: `    <section class="panel">
      <div class="row">
        <button type="button" class="btn btn-ghost" id="btn-zh">译为中文</button>
        <button type="button" class="btn btn-ghost" id="btn-en">译为英文</button>
      </div>
      <label for="src">原文</label>
      <textarea id="src"></textarea>
      <div class="row">
        <button type="button" class="btn" id="btn-go">翻译</button>
      </div>
      <div class="out" id="out"></div>
    </section>`,
    main: utilPreamble('ai-translate', 'sepzok.ai.chat translate — no hardcoded keys') + `
$('lede').textContent = '中英互译（one-shot）。'
installKeyboardAssist()
let dir = loadJSON(KEYS.log, 'zh') || 'zh'
$('src').value = loadJSON(KEYS.draft, '') || ''

function syncDir() {
  $('btn-zh').style.outline = dir === 'zh' ? '2px solid var(--accent)' : ''
  $('btn-en').style.outline = dir === 'en' ? '2px solid var(--accent)' : ''
  saveJSON(KEYS.log, dir)
}
$('btn-zh').onclick = () => {
  dir = 'zh'
  syncDir()
}
$('btn-en').onclick = () => {
  dir = 'en'
  syncDir()
}
syncDir()

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function'
}
if (!hasChat()) {
  showApiBanner('当前无 sepzok.ai.chat。勿硬编码 Key。')
  setStatus('API 不可用', 'error')
}

$('btn-go').onclick = async () => {
  const src = $('src').value.trim()
  if (!src) return
  saveJSON(KEYS.draft, src)
  if (!hasChat()) {
    setStatus('无 sepzok.ai.chat', 'error')
    return
  }
  const target = dir === 'zh' ? '简体中文' : 'English'
  setStatus('翻译中…')
  try {
    const result = await sepzok.ai.chat({
      messages: [
        {
          role: 'user',
          content: 'Translate to ' + target + '. Output only the translation:\\n\\n' + src,
        },
      ],
    })
    const data = result?.result?.data ?? result?.data ?? result
    const text = data?.choices?.[0]?.message?.content
    if (!text || !String(text).trim()) {
      setStatus('返回为空', 'error')
      return
    }
    $('out').textContent = String(text).trim()
    setStatus('完成', 'ok')
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error')
  }
}
`,
  }



  return s
}

function countLines(text) {
  if (!text) return 0
  return text.split(/\r?\n/).length
}

function shouldSkipSlug(slug) {
  const mainPath = path.join(PRESETS_ROOT, slug, 'main.js')
  if (!fs.existsSync(mainPath)) return false
  const text = fs.readFileSync(mainPath, 'utf8')
  return countLines(text) > SKIP_MAIN_LINES
}

function writePreset(slug, spec) {
  const dir = path.join(PRESETS_ROOT, slug)
  fs.mkdirSync(dir, { recursive: true })
  if (shouldSkipSlug(slug)) {
    const existing = {}
    for (const name of fs.readdirSync(dir)) {
      const fp = path.join(dir, name)
      if (fs.statSync(fp).isFile()) existing[name] = fs.readFileSync(fp, 'utf8')
    }
    return {
      skipped: true,
      files: existing,
      entry: 'index.html',
      meta: spec.meta || {},
    }
  }
  const files = {
    'index.html': shellHtml(spec.title, spec.body),
    'styles.css': sharedCss(),
    'main.js': spec.main,
  }
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content, 'utf8')
  }
  return { skipped: false, files, entry: 'index.html', meta: spec.meta || {} }
}

function loadPresetFilesFromDisk(slug) {
  const dir = path.join(PRESETS_ROOT, slug)
  if (!fs.existsSync(dir)) return null
  const files = {}
  for (const name of fs.readdirSync(dir)) {
    const fp = path.join(dir, name)
    if (fs.statSync(fp).isFile()) files[name] = fs.readFileSync(fp, 'utf8')
  }
  if (!files['index.html'] && !files['main.js']) return null
  return files
}

function emitDemoPresetsTs(registry) {
  const lines = []
  lines.push('/**')
  lines.push(' * Generated — builtin platform demos only.')
  lines.push(' * Cloud-shelf apps are downloaded at runtime, not embedded.')
  lines.push(' */')
  lines.push("import { registerDemoPresetLoader } from './resolve.ts'")
  lines.push('')
  lines.push('export type DemoPresetBundle = {')
  lines.push('  files: Record<string, string>')
  lines.push('  entry: string')
  lines.push('  requestedCapabilities?: import(\'../../types.ts\').CapabilityRequest[]')
  lines.push('  acceptShare?: import(\'../../types.ts\').AcceptShare')
  lines.push('  preferredOrientation?: import(\'../../types.ts\').PreferredOrientation')
  lines.push('  themeColor?: string')
  lines.push("  colorScheme?: 'light' | 'dark'")
  lines.push('}')
  lines.push('')
  lines.push(
    'export const DEMO_PRESET_FILES: Record<string, DemoPresetBundle> = {',
  )
  for (const [slug, bundle] of Object.entries(registry).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    lines.push(`  ${JSON.stringify(slug)}: {`)
    lines.push('    entry: "index.html",')
    lines.push('    files: {')
    for (const [name, content] of Object.entries(bundle.files).sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      lines.push(`      ${JSON.stringify(name)}: ${JSON.stringify(content)},`)
    }
    lines.push('    },')
    const meta = bundle.meta || {}
    if (meta.requestedCapabilities) {
      lines.push(
        `    requestedCapabilities: ${JSON.stringify(meta.requestedCapabilities)},`,
      )
    }
    if (meta.acceptShare) {
      lines.push(`    acceptShare: ${JSON.stringify(meta.acceptShare)},`)
    }
    if (meta.preferredOrientation) {
      lines.push(
        `    preferredOrientation: ${JSON.stringify(meta.preferredOrientation)},`,
      )
    }
    if (meta.themeColor) {
      lines.push(`    themeColor: ${JSON.stringify(meta.themeColor)},`)
    }
    if (meta.colorScheme) {
      lines.push(`    colorScheme: ${JSON.stringify(meta.colorScheme)},`)
    }
    lines.push('  },')
  }
  lines.push('}')
  lines.push('')
  lines.push('registerDemoPresetLoader((slug) => {')
  lines.push('  const preset = DEMO_PRESET_FILES[slug]')
  lines.push('  if (!preset) return null')
  lines.push('  return {')
  lines.push('    files: { ...preset.files },')
  lines.push('    entry: preset.entry || "index.html",')
  lines.push('    name: slug,')
  lines.push("    description: '',")
  lines.push('    requestedCapabilities: preset.requestedCapabilities,')
  lines.push('    acceptShare: preset.acceptShare,')
  lines.push('    preferredOrientation: preset.preferredOrientation,')
  lines.push('    themeColor: preset.themeColor,')
  lines.push('    colorScheme: preset.colorScheme,')
  lines.push('  }')
  lines.push('})')
  lines.push('')
  fs.writeFileSync(DEMO_PRESETS_OUT, lines.join('\n'), 'utf8')
}

/** Load OFFICIAL_TEMPLATES via register-ts-resolve (full 63 entries). */
async function loadCatalogTemplates() {
  const mod = await import(
    pathToFileURL(path.join(ROOT, 'src/lib/officialTemplates/catalog.ts')).href
  )
  return mod.OFFICIAL_TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description || '',
    tier: t.tier,
    source: t.source,
    domain: t.domain || '',
    status: t.status,
    version: t.version || '1.0.0',
    kind: t.kind,
    packageSlug: t.packageSlug || t.id,
    packageKey: t.packageKey || '',
    platformExampleIds: t.platformExampleIds || [],
    heavy: Boolean(t.heavy),
    wave: WAVE_BY_ID[t.id] || '?',
  }))
}

function docTemplateMd() {
  return `# 官方模板文档模板

每个 \`docs/official-apps/<id>.md\` 按下列章节填写（可删引导句，保留标题）。

## 1. 元数据

- **id**:
- **name**:
- **kind**: app | home | skin | scene | domain
- **tier**: simple | standard | complex
- **source**: builtin | cloud
- **domain**:
- **status**: doc | stub | ready
- **version**:
- **packageSlug** / **packageKey**:
- **platformExampleIds**:
- **heavy**:

## 2. 用户价值

一句话说明复制后能立刻做什么。

## 3. 范围与非目标

- 范围内：
- 非目标：

## 4. 依赖宿主 API / 权限 / 网关

列出 \`pocket.*\`、\`set_meta\`、\`requestedCapabilities\`、权限弹窗等。

## 5. 文件结构

预期 \`index.html\` / \`styles.css\` / \`main.js\`（或其它）。

## 6. 复制后行为与 storage 约定

- 官方模板层不落用户业务数据
- 复制件：新 appId、空 messages、前缀 localStorage / 宿主按 app 隔离
- 预览：ephemeral，退出丢弃

## 7. 验收清单

- [ ] 主路径可完成
- [ ] 移动端安全区 / 触控
- [ ] 断网或无网关时诚实空态（无假成功）
- [ ] 官方预览不落库
- [ ] （若 LLM）live smoke 通过 / 无 key 时脚本 FAIL

## 8. Studio Agent 参考要点

关联 \`read_platform_example\` id；勿把整包塞进 system prompt。

## 9. 已知缺口 / 下一优化点

## 10. 实现波次与 changelog

- 波次：A / B / C / D / E
- changelog：
`
}

function renderTemplateDoc(t) {
  const pe =
    t.platformExampleIds && t.platformExampleIds.length
      ? t.platformExampleIds.map((x) => `\`${x}\``).join(', ')
      : '—'
  const filesHint =
    t.kind === 'app' || t.kind === 'domain' || t.kind === 'home'
      ? '`index.html` / `styles.css` / `main.js`（或 factory 预设）'
      : t.kind === 'skin'
        ? t.id === 'reference-skin'
          ? '`sepzap-skin` 包 JSON'
          : '宿主 chrome（无独立包文件）'
        : t.kind === 'scene'
          ? '场景 JSON（sceneKey）；无轻应用文件树'
          : '—'

  const apis = []
  if (t.platformExampleIds?.length) {
    apis.push(`platform-examples: ${pe}`)
  }
  if (t.kind === 'scene') apis.push(`sceneKey / scene tools`)
  if (t.kind === 'home') apis.push('createSepzokHostClient（仅首页）')
  if (!apis.length) apis.push('见实现与 Studio tips')

  return `# ${t.name}（\`${t.id}\`）

## 1. 元数据

| 字段 | 值 |
|---|---|
| id | \`${t.id}\` |
| name | ${t.name} |
| kind | \`${t.kind}\` |
| tier | \`${t.tier}\` |
| source | \`${t.source}\` |
| domain | \`${t.domain || '—'}\` |
| status | \`${t.status}\` |
| version | \`${t.version || '1.0.0'}\` |
| packageSlug | \`${t.packageSlug || '—'}\` |
| packageKey | \`${t.packageKey || '—'}\` |
| platformExampleIds | ${pe} |
| heavy | \`${t.heavy ? 'true' : 'false'}\` |

## 2. 用户价值

${t.description || '（见 catalog 描述）'}

## 3. 范围与非目标

- **范围内**：作为官方模板复制使用；教学/引导或平台能力演示。
- **非目标**：官方架上直接当个人应用长期写入；硬编码第三方 API Key；在沙箱臆造未注入的宿主 API。

## 4. 依赖宿主 API / 权限 / 网关

${apis.map((a) => `- ${a}`).join('\n')}

## 5. 文件结构

${filesHint}

## 6. 复制后行为与 storage 约定

- 复制 → 新 \`PocketApp.id\`，\`messages: []\`，\`origin.type = official-copy\`
- 本地键使用应用前缀；宿主 storage 按 appId 隔离
- 官方模板本体不持久化用户业务数据；预览 ephemeral

## 7. 验收清单

- [ ] 主路径可完成（或诚实空态）
- [ ] 移动端安全区 / 触控目标可用
- [ ] 无网关 / 无权限时不假装成功
- [ ] 官方预览不落库
- [ ] （LLM 模板）配置 \`CLOUD_LLM_*\` 后 live smoke 可通过；缺 key 显式 FAIL

## 8. Studio Agent 参考要点

- 短 API：\`read_platform_example\` → ${pe}
- 整包：\`list_official_templates\` / \`read_official_template_file\`（若已启用）
- 勿把本模板全文塞进 system prompt

## 9. 已知缺口 / 下一优化点

- 随波次打磨 UI 与边界用例
- 文档与 \`packages:build\` / registry 交叉校验

## 10. 实现波次与 changelog

- **波次**：${t.wave}
- **changelog**：由 \`scripts/generate-official-template-assets.mjs\` 生成文档骨架；预设随同脚本落地
`
}

function writeDocs(templates) {
  fs.mkdirSync(DOCS_ROOT, { recursive: true })
  fs.writeFileSync(path.join(DOCS_ROOT, '_template.md'), docTemplateMd(), 'utf8')

  const rows = templates
    .map(
      (t) =>
        `| \`${t.id}\` | ${t.name} | \`${t.kind}\` | \`${t.tier}\` | \`${t.source}\` | \`${t.domain || '—'}\` | \`${t.status}\` | ${t.wave} |`,
    )
    .join('\n')

  const readme = `# 官方应用模板

官方架上的条目是**模板**，不是个人应用。使用方式：

| kind | 主 CTA |
|---|---|
| app / domain | **复制使用** |
| home | **套用布局**（或复制为用户 home） |
| skin | **套用外观**（或复制为用户皮） |
| scene | **启用场景**（域应用装到用户侧） |

- 单一真相源：[\`src/lib/officialTemplates/catalog.ts\`](../../src/lib/officialTemplates/catalog.ts)
- 单篇结构：[\`_template.md\`](./_template.md)
- 每条目前一份：\`docs/official-apps/<id>.md\`

## 总表

| id | 名称 | kind | tier | source | domain | status | 波次 |
|---|---|---|---|---|---|---|---|
${rows}

约 **${templates.length}** 条（目标约 63）。

## 波次看板

| 波次 | 内容 |
|---|---|
| A | 现有业务包 + hello-official 模板语义 |
| B | 全部 simple \`demo-*\`（含 AI 短答/流式） |
| C | createGuide 标准应用 + ai-rewrite / summarize / translate |
| D | complex（ai-chat / story / lan / webgl）打磨 + LLM live |
| E | home / skin / scene / 域应用 |

## LLM 模板与 live 测试

轻应用内 LLM（\`demo-ai-chat\`、\`demo-ai-chat-stream\`、\`ai-rewrite\`、\`ai-summarize\`、以及 complex \`ai-chat\` / \`story-local\`）**禁止**在应用内硬编码 API Key；统一走宿主 \`sepzok.ai.chat\` / \`chatStream\`（\`requestedCapabilities: sepzok-llm / chat_completions\`）。本机短答用 \`demo-reply-chat\` / \`demo-reply-chat-stream\` 与 \`sepzok.reply\`（\`sepzok-reply\`），不要和官方 LLM 混用。中英互译（\`ai-translate\`）走 \`sepzok.translate\`（\`sepzok-translate\` / \`translate\`），不要用 \`sepzok.ai\` / \`sepzok.reply\` 做翻译。

### 配置

在旁边服务仓的环境文件里设置：

- \`CLOUD_LLM_API_KEY\`
- \`CLOUD_LLM_BASE_URL\`（若需要）
- \`CLOUD_LLM_MODEL\`

本地 live 冒烟脚本应**显式读取**上述变量；**缺 key → FAIL**，禁止 mock 冒充通过。

### 建议命令（随仓库脚本落地）

- Studio Agent：\`npm run agent:live-smoke\`（读 \`CLOUD_LLM_*\`）
- 轻应用：\`npm run app:live-llm-smoke\`（若已添加）：复制模板 → 注入宿主 LLM → \`chat\` + \`chatStream\`（含 cancel）
- CI 默认**不**跑 live（无密钥）

### 费用注意

每模板固定 1～2 次短 prompt；发布前手动或受控 job 执行，避免在 PR CI 刷模型。

## 生成器

\`\`\`bash
node scripts/generate-official-template-assets.mjs
\`\`\`

会写入 \`src/lib/presets/<slug>/\`（跳过已有 \`main.js\` >50 行的目录）、嵌入 [\`demoPresets.ts\`](../../src/lib/officialTemplates/demoPresets.ts)，并刷新本目录文档骨架。
`

  fs.writeFileSync(path.join(DOCS_ROOT, 'README.md'), readme, 'utf8')

  for (const t of templates) {
    fs.writeFileSync(
      path.join(DOCS_ROOT, `${t.id}.md`),
      renderTemplateDoc(t),
      'utf8',
    )
  }
}

async function main() {
  const specs = buildSpecs()
  const missing = DEMO_SLUGS.filter((s) => !specs[s])
  if (missing.length) {
    console.error('Missing specs for:', missing.join(', '))
    process.exit(1)
  }

  /** @type {Record<string, { files: Record<string,string>, meta: object }>} */
  const registry = {}
  let written = 0
  let skipped = 0

  for (const slug of DEMO_SLUGS) {
    const result = writePreset(slug, specs[slug])
    if (result.skipped) skipped += 1
    else written += 1
    const files = result.files || loadPresetFilesFromDisk(slug)
    if (!files) {
      console.warn('No files for', slug)
      continue
    }
    registry[slug] = { files, meta: result.meta || specs[slug].meta || {} }
  }

  const templates = await loadCatalogTemplates()
  const builtinSlugs = new Set(
    templates
      .filter((t) => t.source === 'builtin' && t.kind === 'app')
      .map((t) => t.packageSlug || t.id),
  )
  const embed = Object.fromEntries(
    Object.entries(registry).filter(([slug]) => builtinSlugs.has(slug)),
  )
  emitDemoPresetsTs(embed)
  if (templates.length < 60) {
    console.warn(
      'Warning: catalog returned only',
      templates.length,
      'ids — expected ~63',
    )
  }
  writeDocs(templates)

  console.log(
    JSON.stringify(
      {
        presetsWritten: written,
        presetsSkippedSubstantial: skipped,
        demoPresets: Object.keys(registry).length,
        docs: templates.length,
        out: {
          demoPresets: path.relative(ROOT, DEMO_PRESETS_OUT),
          docs: path.relative(ROOT, DOCS_ROOT),
        },
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
