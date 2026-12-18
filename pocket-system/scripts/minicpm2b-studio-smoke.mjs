/**
 * Isolated official.suite (极简 / MiniCPM 2B) smoke. Does not open Studio / Vite.
 *
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/minicpm2b-studio-smoke.mjs --dry
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/minicpm2b-studio-smoke.mjs --live --no-think
 *
 * Phase 2 (follow-up) always uses a landed fixture so a weak create cannot
 * skip the user-edit path. If create also lands a page, phase 2b repeats
 * the same edit on those files.
 *
 * Ollama: official mac zip only (not Homebrew). Desktop has no on-device RAM
 * bridge — this script pins n_ctx=4096. Do not call runMinicpmAgent().
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createEmptyApp } from '../src/lib/db.ts'
import { LIGHT_APP_CONSTRAINT, stripGuideConstraintTail } from '../src/lib/createGuide/catalog.ts'
import { getOfficialHarnessPack } from '../src/lib/agent/harnessPacks/official.ts'
import { OFFICIAL_HARNESS_IDS } from '../src/lib/agent/harnessPacks/types.ts'
import { runToolLoop } from '../src/lib/agent/kernel/runToolLoop.ts'
import { minicpm2bWorkHint } from '../src/lib/agent/runners/hints.ts'
import { resolveMinicpm2bOnDeviceToolsPrompt } from '../src/lib/agent/prompts/minicpm2bAgent.ts'
import { MINICPM2B_AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/minicpm2bAgent.ts'
import { parseMinicpmXmlToolCalls } from '../src/lib/llm/ondevice/toolCall.ts'
import { htmlReferencesSiblingAssets } from '../src/lib/agent/minicpmStandaloneHtml.ts'
import {
  extractMinicpmSalvageFiles,
  planMinicpmSalvageApply,
} from '../src/lib/agent/minicpmSalvageFiles.ts'
import {
  isEmptyStarterApp,
  isEmptyStarterFile,
  emptyStarterPreviewGateMessage,
} from '../src/lib/studio/emptyStarter.ts'
import { createWorkspace, executeTool } from '../src/lib/agent/tools.ts'
import { setPreviewCheckRunner } from '../src/lib/agent/previewCheck.ts'
import { createByokProvider, DEFAULT_BYOK_PROVIDER_ID } from '../src/lib/llm/aiProviders.ts'
import { setLocaleForTests } from '../src/lib/i18n/runtime.ts'
import { onDeviceMinicpmOutputCap } from '../src/lib/llm/ondevice/catalog.ts'

const DEFAULT_HOST = 'http://127.0.0.1:11434'
const DEFAULT_MODEL = 'minicpm5-2b:q4_K_M'
const SMOKE_NCTX = 4096
const SMOKE_MAX_TURNS = 6
const CREATE_TASK =
  '无感倒数。每天早上用两分钟倒数。做成能点开始/暂停的独立页。'
const FOLLOWUP_TASK = '把开始按钮改成绿色'

const FIXTURE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>无感倒数</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <h1>无感倒数</h1>
  <button type="button" id="startBtn">开始</button>
  <button type="button" id="pauseBtn">暂停</button>
  <p id="countdown">02:00</p>
  <script src="./main.js"></script>
</body>
</html>`

const FIXTURE_CSS = `:root { --primary: #2563eb; --bg: #fff; }
body { font-family: system-ui, sans-serif; background: var(--bg); color: #111; }
#startBtn { background: var(--primary); color: #fff; border: 0; padding: 12px 20px; }`

const FIXTURE_JS = `let left = 120, timer = null
function render() {
  const el = document.getElementById('countdown')
  const m = String(Math.floor(left / 60)).padStart(2, '0')
  const s = String(left % 60).padStart(2, '0')
  if (el) el.textContent = m + ':' + s
}
function start() {
  if (timer) return
  timer = setInterval(() => {
    if (left <= 0) { clearInterval(timer); timer = null; return }
    left -= 1
    render()
  }, 1000)
}
function pause() { if (timer) { clearInterval(timer); timer = null } }
document.getElementById('startBtn')?.addEventListener('click', start)
document.getElementById('pauseBtn')?.addEventListener('click', pause)
render()`

function fixtureFiles() {
  return {
    'index.html': FIXTURE_HTML,
    'styles.css': FIXTURE_CSS,
    'main.js': FIXTURE_JS,
  }
}

function parseArgs(argv) {
  const out = {
    live: false,
    dry: true,
    think: false,
    model: DEFAULT_MODEL,
    host: DEFAULT_HOST,
    turns: SMOKE_MAX_TURNS,
    numCtx: SMOKE_NCTX,
    skipCreate: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--live') {
      out.live = true
      out.dry = false
    } else if (a === '--dry') out.dry = true
    else if (a === '--think') out.think = true
    else if (a === '--no-think') out.think = false
    else if (a === '--skip-create') out.skipCreate = true
    else if (a === '--model') out.model = argv[++i]
    else if (a === '--host') out.host = argv[++i]
    else if (a === '--turns') out.turns = Number(argv[++i])
    else if (a === '--num-ctx') out.numCtx = Number(argv[++i])
  }
  return out
}

function flattenContent(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part
        if (part && typeof part === 'object' && typeof part.text === 'string') {
          return part.text
        }
        return ''
      })
      .join('')
  }
  return content == null ? '' : String(content)
}

function toChatml(messages, emptyThinkPrefill = false) {
  const parts = []
  for (const m of messages) {
    const role =
      m.role === 'tool' || m.role === 'function' ? 'user' : m.role || 'user'
    let text = flattenContent(m.content)
    if ((m.role === 'tool' || m.role === 'function') && text) {
      text = `工具结果：${text}`
    }
    if (!text && m.tool_calls?.length) {
      text = m.tool_calls
        .map((c) => `<function name="${c.function.name}">${c.function.arguments}</function>`)
        .join('\n')
    }
    parts.push(`<|im_start|>${role}\n${text}<|im_end|>`)
  }
  parts.push(
    emptyThinkPrefill
      ? '<|im_start|>assistant\n<think>\n\n</think>\n'
      : '<|im_start|>assistant\n',
  )
  return parts.join('\n')
}

function smokeSettings() {
  const provider = createByokProvider({ apiKey: 'sk-ollama' })
  const modelId = provider.models[0]?.id || 'local'
  return {
    baseUrl: 'http://127.0.0.1:11434/v1',
    apiKey: 'ollama',
    model: DEFAULT_MODEL,
    aiTransport: 'ondevice',
    providers: [provider],
    effortBindings: {
      turbo: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      standard: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      siege: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
      uncapped: { providerId: DEFAULT_BYOK_PROVIDER_ID, modelId },
    },
  }
}

function officialSuitePack(maxTurns) {
  const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.suite)
  return {
    ...pack,
    loop: {
      ...pack.loop,
      maxTurns,
    },
  }
}

async function ollamaGenerate({ host, model, messages, maxTokens, numCtx, think }) {
  const body = {
    model,
    prompt: toChatml(messages, think === false),
    raw: true,
    stream: false,
    think,
    options: {
      num_ctx: numCtx,
      num_predict: maxTokens,
      temperature: 0.2,
    },
  }
  const res = await fetch(`${host.replace(/\/$/, '')}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}: ${text.slice(0, 400)}`)
  }
  const data = JSON.parse(text)
  return {
    content: data.response || '',
    finishReason: data.done_reason || (data.done ? 'stop' : null),
    raw: data,
  }
}

function missingLinkedSiblings(files) {
  const html = files['index.html'] || ''
  const missing = []
  if (!htmlReferencesSiblingAssets(html)) return missing
  if (/href\s*=\s*["']?(?:\.\.\/|\.\/)?styles\.css\b/i.test(html)) {
    if (isEmptyStarterFile('styles.css', files['styles.css'] || '')) missing.push('styles.css')
  }
  if (/src\s*=\s*["']?(?:\.\.\/|\.\/)?main\.js\b/i.test(html)) {
    if (isEmptyStarterFile('main.js', files['main.js'] || '')) missing.push('main.js')
  }
  return missing
}

function scoreSuiteFiles(files) {
  const html = files['index.html'] || ''
  const css = files['styles.css'] || ''
  const js = files['main.js'] || ''
  const blob = `${html}\n${css}\n${js}`
  return {
    empty: isEmptyStarterApp(files),
    sibling: htmlReferencesSiblingAssets(html),
    missingSiblings: missingLinkedSiblings(files),
    hasStart: /开始|start/i.test(blob),
    hasCountdown: /倒数|countdown|timer/i.test(blob),
    htmlChars: html.length,
    cssChars: css.length,
    jsChars: js.length,
  }
}

function looksGreen(files) {
  const blob = `${files['styles.css'] || ''}\n${files['index.html'] || ''}`
  return /#0[0-9a-fA-F]{2,5}|#4caf|#22c55|#16a34|#15803|#008000|#0f0\b|\bgreen\b|绿/i.test(
    blob,
  )
}

function scoreFollowUp(files, baseline) {
  const suite = scoreSuiteFiles(files)
  const cssChanged = (files['styles.css'] || '') !== (baseline['styles.css'] || '')
  const htmlChanged = (files['index.html'] || '') !== (baseline['index.html'] || '')
  return {
    ...suite,
    green: looksGreen(files),
    cssChanged,
    htmlChanged,
    stillFixtureBlue: /#2563eb/.test(files['styles.css'] || '') && !looksGreen(files),
  }
}

async function runDry() {
  setLocaleForTests('zh-CN')
  const fails = []
  const xml =
    '<function name="write_file"><param name="path">index.html</param><param name="content"><![CDATA[<!doctype html><link href="./styles.css" rel="stylesheet"><h1>倒数</h1><script src="./main.js"></script>]]></param></function>'
  const parsed = parseMinicpmXmlToolCalls(xml)
  if (parsed[0]?.function?.name !== 'write_file') fails.push('parse write_file')

  const app = createEmptyApp('未命名应用')
  const suiteWs = createWorkspace(
    app.files,
    { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
    { harnessPackId: OFFICIAL_HARNESS_IDS.suite, requireTests: 'never' },
  )
  const preview = await executeTool(suiteWs, {
    id: 'p',
    name: 'check_preview',
    arguments: '{}',
  })
  if (!preview.isError || !/空白起始页/.test(preview.content)) {
    fails.push('empty check_preview')
  }

  const firstHtml = await executeTool(suiteWs, {
    id: 'w-html',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'index.html',
      contents: FIXTURE_HTML,
    }),
  })
  if (firstHtml.isError) fails.push(`unread starter html ${firstHtml.content}`)

  const firstCss = await executeTool(suiteWs, {
    id: 'w-css',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'styles.css',
      contents: FIXTURE_CSS,
    }),
  })
  if (firstCss.isError) fails.push(`unread starter css ${firstCss.content}`)

  const firstJs = await executeTool(suiteWs, {
    id: 'w-js',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'main.js',
      contents: FIXTURE_JS,
    }),
  })
  if (firstJs.isError) fails.push(`unread starter js ${firstJs.content}`)

  const followWs = createWorkspace(
    fixtureFiles(),
    { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
    { harnessPackId: OFFICIAL_HARNESS_IDS.suite, requireTests: 'never' },
  )
  const unreadReal = await executeTool(followWs, {
    id: 'w-again',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'styles.css',
      contents: '#startBtn{background:#16a34a}',
    }),
  })
  if (!unreadReal.isError || !/read_file/.test(unreadReal.content)) {
    fails.push('suite unread real overwrite should fail')
  }

  const appWs = createWorkspace(
    createEmptyApp('未命名应用').files,
    { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
    { harnessPackId: OFFICIAL_HARNESS_IDS.app, requireTests: 'never' },
  )
  const appWrite = await executeTool(appWs, {
    id: 'app-w',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'index.html',
      contents: FIXTURE_HTML,
    }),
  })
  if (!appWrite.isError || !/read_file/.test(appWrite.content)) {
    fails.push('official.app unread overwrite should fail')
  }

  const standPack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone)
  const suitePack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.suite)
  if (!standPack?.tools.includes('write_file')) {
    fails.push('standalone still uses write_file')
  }
  if (suitePack?.tools.length) fails.push('suite tools should be empty')
  if (suitePack?.loop.maxTurns !== 3) fails.push('suite maxTurns')
  if (suitePack?.loop.salvageChatFiles !== true) fails.push('suite salvage')

  const htmlOnly = `先写 index.html：
\`\`\`html
<link rel="stylesheet" href="./styles.css" />
<script src="./main.js"></script>
\`\`\`
`
  if (planMinicpmSalvageApply(extractMinicpmSalvageFiles(htmlOnly), {}) != null) {
    fails.push('salvage html-only siblings should refuse')
  }
  const unlabeled = `<!doctype html><html><body><p>例子</p></body></html>`
  if (Object.keys(extractMinicpmSalvageFiles(unlabeled)).length) {
    fails.push('unlabeled html should not extract')
  }

  const three = `index.html：
\`\`\`html
${FIXTURE_HTML}
\`\`\`
styles.css：
\`\`\`css
${FIXTURE_CSS}
\`\`\`
main.js：
\`\`\`javascript
${FIXTURE_JS}
\`\`\`
`
  const planned = planMinicpmSalvageApply(extractMinicpmSalvageFiles(three), {})
  if (!planned?.['index.html'] || !planned['styles.css'] || !planned['main.js']) {
    fails.push('salvage three files')
  }

  const cssOnly = `styles.css：
\`\`\`css
#startBtn{background:#16a34a}
\`\`\`
main.js：
\`\`\`javascript
${FIXTURE_JS}
\`\`\`
`
  const siblingOnly = planMinicpmSalvageApply(
    extractMinicpmSalvageFiles(cssOnly),
    fixtureFiles(),
  )
  if (!siblingOnly?.['styles.css'] || siblingOnly['index.html']) {
    fails.push('salvage css/js onto existing html')
  }

  const hint = minicpm2bWorkHint(
    {
      files: fixtureFiles(),
      meta: { name: 't', description: '', entry: 'index.html' },
    },
    512,
  )
  if (!/index\.html/.test(hint) || !/styles\.css/.test(hint)) {
    fails.push('work hint names files')
  }

  const raw = `${CREATE_TASK}\n${LIGHT_APP_CONSTRAINT}\n\n【制作偏好】\n- 配色：浅色`
  const stripped = stripGuideConstraintTail(raw)
  if (stripped.includes(LIGHT_APP_CONSTRAINT) || /先骨架/.test(stripped)) {
    fails.push('strip guide tail')
  }
  if (!/围栏/.test(MINICPM2B_AGENT_SYSTEM_PROMPT) || /<function/.test(MINICPM2B_AGENT_SYSTEM_PROMPT)) {
    fails.push('suite prompt fences / no function')
  }
  const liveDump = ` name="write_file"> name="path">index.html name="content"><![CDATA[${FIXTURE_HTML}]]>
 name="write_file"> name="path">styles.css name="content"><![CDATA[${FIXTURE_CSS}]]>
 name="write_file"> name="path">main.js name="content"><![CDATA[${FIXTURE_JS}]]>`
  const fromDump = extractMinicpmSalvageFiles(liveDump)
  if (!fromDump['index.html'] || !fromDump['styles.css'] || !fromDump['main.js']) {
    fails.push('extract live cdata dump')
  }
  const existingHint = minicpm2bWorkHint(
    {
      files: fixtureFiles(),
      meta: { name: 't', description: '', entry: 'index.html' },
    },
    512,
  )
  if (
    !/只改用户要的那一处/.test(existingHint) ||
    !/当前文件/.test(existingHint) ||
    /#2563eb/.test(existingHint) ||
    /write_file/.test(existingHint)
  ) {
    fails.push('follow-up work hint')
  }
  if (emptyStarterPreviewGateMessage(app.files) == null) {
    fails.push('preview gate message')
  }

  console.log('minicpm2b-studio dry')
  console.log(`  prompt ${MINICPM2B_AGENT_SYSTEM_PROMPT.length} chars`)
  console.log(`  n_ctx=${SMOKE_NCTX} max_tokens=${onDeviceMinicpmOutputCap(SMOKE_NCTX)}`)
  if (fails.length) {
    console.error(`FAIL ${fails.join(', ')}`)
    process.exit(1)
  }
  console.log(
    '  parse / unread starter / unread real fail / app fail / suite chat salvage  ok',
  )
}

function assertLivePayload(sentTexts) {
  const joined = sentTexts.join('\n')
  if (/先骨架/.test(joined)) {
    throw new Error('发给模型的正文仍含「先骨架」')
  }
}

async function runLivePhase(opts, { label, userPrompt, files, metaName }) {
  const pack = officialSuitePack(opts.turns)
  const sentTexts = []
  const turns = []
  setPreviewCheckRunner(async ({ files: next, waitMs }) => {
    if (isEmptyStarterApp(next)) {
      return { ok: false, waitMs, errors: [], consoles: [] }
    }
    return { ok: true, waitMs, errors: [], consoles: [] }
  })
  const maxTokens = onDeviceMinicpmOutputCap(opts.numCtx)
  let result
  try {
    result = await runToolLoop({
      settings: smokeSettings(),
      userPrompt: stripGuideConstraintTail(userPrompt),
      history: [],
      files,
      meta: {
        name: metaName,
        description: '',
        entry: 'index.html',
        studioMode: 'app',
      },
      policy: {
        pack,
        systemPrompt: pack.systemPrompt,
        workHint: minicpm2bWorkHint,
        workspaceTag: 'app',
        defaultContextCharBudget: 2_400,
        defaultHistoryRecent: 2,
        forceDisableThinking: !opts.think,
        syncConstraintPack: false,
        includeGatewayTools: false,
        runEndCheck: false,
        resolveOnDeviceToolsPrompt: () => resolveMinicpm2bOnDeviceToolsPrompt(),
        omitOpenAiToolsOnDevice: true,
        liftTextToolCalls: false,
        retryNoToolTextOnce: false,
        onDeviceNCtx: opts.numCtx,
        onDeviceRamKnown: true,
        minicpmOnDevice: true,
        allowHeavyProjects: false,
        emitHostTokens: false,
        emitTheme: true,
      },
      chatCompletions: async ({ messages, maxTokens: cap }) => {
        const preview = flattenContent(messages[messages.length - 1]?.content).slice(0, 180)
        sentTexts.push(...messages.map((m) => flattenContent(m.content)))
        console.log(`  [${label}] llm messages=${messages.length} last=${preview.replace(/\s+/g, ' ')}`)
        const reply = await ollamaGenerate({
          host: opts.host,
          model: opts.model,
          messages,
          maxTokens: cap || maxTokens,
          numCtx: opts.numCtx,
          think: opts.think,
        })
        const lifted = parseMinicpmXmlToolCalls(reply.content)
        console.log(
          `  [${label}] reply finish=${reply.finishReason} chars=${reply.content.length} xml=${lifted.map((c) => c.function.name).join(',') || '—'}`,
        )
        console.log(reply.content.slice(0, 400))
        if (reply.content.length > 400) console.log('…')
        turns.push({
          finishReason: reply.finishReason,
          chars: reply.content.length,
          tools: lifted.map((c) => c.function.name),
          preview: reply.content.slice(0, 240),
          content: reply.content,
        })
        return {
          message: { role: 'assistant', content: reply.content, tool_calls: undefined },
          finishReason: reply.finishReason,
          raw: reply.raw,
          maxTokensUsed: cap || maxTokens,
          usage: null,
          thinking: null,
        }
      },
      onEvent: (event) => {
        if (event.type === 'tool' || event.type === 'tool_result') {
          const name = event.name || event.tool || ''
          const err = event.isError ? ' ERR' : ''
          console.log(`  [${label}] event ${event.type} ${name}${err}`)
        }
      },
    })
  } catch (err) {
    console.error(`  [${label}] loop ${err instanceof Error ? err.message : String(err)}`)
    result = {
      workspace: { files },
      endReason: 'error',
    }
  }
  setPreviewCheckRunner(null)
  assertLivePayload(sentTexts)
  return {
    files: result.workspace?.files || files,
    endReason: result.endReason,
    turns,
    sentTexts,
  }
}

async function writeRunArtifact(stamp, label, files, extra) {
  const outDir = resolve('/tmp', 'minicpm2b-studio-runs')
  await mkdir(outDir, { recursive: true })
  const base = resolve(outDir, `${stamp}-${label}`)
    await writeFile(`${base}.html`, files['index.html'] || '')
    await writeFile(`${base}.css`, files['styles.css'] || '')
    await writeFile(`${base}.js`, files['main.js'] || '')
    const replies = (extra.turns || [])
      .map((row, i) => `----- turn ${i + 1} (${row.finishReason || '?'} ${row.chars || 0}c) -----\n${row.content || row.preview || ''}`)
      .join('\n\n')
    if (replies) await writeFile(`${base}.reply.txt`, `${replies}\n`)
    const slim = {
      ...extra,
      turns: (extra.turns || []).map(({ content, ...row }) => row),
    }
    await writeFile(`${base}.json`, `${JSON.stringify(slim, null, 2)}\n`)
  return { outDir, base }
}

async function runLive(opts) {
  setLocaleForTests('zh-CN')
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const fails = []
  const report = {
    model: opts.model,
    think: opts.think,
    create: null,
    followupFixture: null,
    followupLanded: null,
  }
  let createFiles = null

  if (!opts.skipCreate) {
    console.log('\n=== phase 1 create ===')
    const empty = createEmptyApp('未命名应用')
    const create = await runLivePhase(opts, {
      label: 'create',
      userPrompt: `${CREATE_TASK}\n${LIGHT_APP_CONSTRAINT}`,
      files: empty.files,
      metaName: '无感倒数',
    })
    createFiles = create.files
    const score = scoreSuiteFiles(create.files)
    report.create = {
      endReason: create.endReason,
      score,
      turns: create.turns,
    }
    await writeRunArtifact(stamp, `create-${opts.think ? 'think' : 'nothink'}`, create.files, {
      phase: 'create',
      ...report.create,
    })
    console.log('create score', score)
    console.log(`create end ${create.endReason}`)
    if (score.empty && create.endReason === 'finished') {
      fails.push('开工 finish 时仍是空白起始页')
    }
    if (score.missingSiblings.length) {
      fails.push(`开工页引用了缺失文件：${score.missingSiblings.join(', ')}`)
    }
  }

  console.log('\n=== phase 2 follow-up on fixture ===')
  const baseline = fixtureFiles()
  const follow = await runLivePhase(opts, {
    label: 'followup',
    userPrompt: FOLLOWUP_TASK,
    files: { ...baseline },
    metaName: '无感倒数',
  })
  const followScore = scoreFollowUp(follow.files, baseline)
  report.followupFixture = {
    endReason: follow.endReason,
    score: followScore,
    turns: follow.turns,
  }
  await writeRunArtifact(stamp, `followup-${opts.think ? 'think' : 'nothink'}`, follow.files, {
    phase: 'followup-fixture',
    ...report.followupFixture,
  })
  console.log('followup score', followScore)
  console.log(`followup end ${follow.endReason}`)
  if (followScore.empty) fails.push('后续修改退回了空白起始页')
  if (followScore.missingSiblings.length) {
    fails.push(`后续页引用了缺失文件：${followScore.missingSiblings.join(', ')}`)
  }
  if (!followScore.green) {
    fails.push('fixture 后续未把开始按钮改成绿色')
  }

  if (createFiles && !scoreSuiteFiles(createFiles).empty) {
    console.log('\n=== phase 2b follow-up on create output ===')
    const landedBase = { ...createFiles }
    const landed = await runLivePhase(opts, {
      label: 'followup-landed',
      userPrompt: FOLLOWUP_TASK,
      files: { ...landedBase },
      metaName: '无感倒数',
    })
    const landedScore = scoreFollowUp(landed.files, landedBase)
    report.followupLanded = {
      endReason: landed.endReason,
      score: landedScore,
      turns: landed.turns,
    }
    await writeRunArtifact(
      stamp,
      `followup-landed-${opts.think ? 'think' : 'nothink'}`,
      landed.files,
      { phase: 'followup-landed', ...report.followupLanded },
    )
    console.log('followup-landed score', landedScore)
    if (landedScore.empty) fails.push('对开工页再改时退回了空白起始页')
    if (landedScore.missingSiblings.length) {
      fails.push(`对开工页再改后缺文件：${landedScore.missingSiblings.join(', ')}`)
    }
  }

  const reportPath = resolve('/tmp/minicpm2b-studio-runs', `${stamp}-report.json`)
  await mkdir(resolve('/tmp', 'minicpm2b-studio-runs'), { recursive: true })
  await writeFile(reportPath, `${JSON.stringify({ ...report, fails }, null, 2)}\n`)
  console.log(`report ${reportPath}`)
  if (fails.length) {
    throw new Error(fails.join('；'))
  }
  return report
}

function installDesktopGlobals() {
  globalThis.location = { hostname: 'localhost' }
}

async function main() {
  installDesktopGlobals()
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.live) {
    await runDry()
    return
  }
  const ping = await fetch(`${opts.host.replace(/\/$/, '')}/api/tags`).catch((err) => {
    throw new Error(
      `连不上 ${opts.host}（${err.message}）。用官方 zip 的 ollama serve，不要 brew。`,
    )
  })
  if (!ping.ok) throw new Error(`Ollama /api/tags HTTP ${ping.status}`)
  const tags = await ping.json()
  const names = (tags.models || []).map((m) => m.name)
  console.log(`ollama models: ${names.join(', ') || '—'}`)
  if (!names.some((n) => n === opts.model || n.startsWith(`${opts.model.split(':')[0]}:`))) {
    throw new Error(`没有模型 ${opts.model}。已装：${names.join(', ') || '无'}。不要改用别的模型。`)
  }
  console.log(
    `=== live suite ${opts.model} think=${opts.think} n_ctx=${opts.numCtx} turns≤${opts.turns} ===`,
  )
  await runLive(opts)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
