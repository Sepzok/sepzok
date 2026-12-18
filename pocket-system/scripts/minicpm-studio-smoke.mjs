/**
 * Isolated official.standalone smoke. Does not open Studio / Vite.
 *
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/minicpm-studio-smoke.mjs --dry
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/minicpm-studio-smoke.mjs --live
 *
 * Ollama: official mac zip only (not Homebrew).
 *   OLLAMA_ORIGINS='*' OLLAMA_HOST='127.0.0.1:11434' OLLAMA_CONTEXT_LENGTH=4096 \
 *     OLLAMA_MODELS="${OLLAMA_MODELS:-$HOME/MochiDiffusion/ollama}" \
 *     /tmp/ollama-dl/Ollama.app/Contents/Resources/ollama serve
 *
 * Desktop has no on-device RAM bridge — this script pins n_ctx=4096 (12GB+ phone).
 * Do not call runMinicpmAgent() here (ramMb=0 → 512 ctx).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createEmptyApp } from '../src/lib/db.ts'
import { LIGHT_APP_CONSTRAINT, stripGuideConstraintTail } from '../src/lib/createGuide/catalog.ts'
import { getOfficialHarnessPack } from '../src/lib/agent/harnessPacks/official.ts'
import { OFFICIAL_HARNESS_IDS } from '../src/lib/agent/harnessPacks/types.ts'
import { runToolLoop } from '../src/lib/agent/kernel/runToolLoop.ts'
import { minicpmWorkHint } from '../src/lib/agent/runners/hints.ts'
import { resolveMinicpmOnDeviceToolsPrompt } from '../src/lib/agent/prompts/minicpmAgent.ts'
import { MINICPM_AGENT_SYSTEM_PROMPT } from '../src/lib/agent/prompts/minicpmAgent.ts'
import { parseMinicpmXmlToolCalls } from '../src/lib/llm/ondevice/toolCall.ts'
import { htmlReferencesSiblingAssets } from '../src/lib/agent/minicpmStandaloneHtml.ts'
import {
  isEmptyStarterApp,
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
const TASK =
  '无感倒数。每天早上用两分钟倒数。做成能点开始/暂停的独立页。'

function parseArgs(argv) {
  const out = {
    live: false,
    dry: true,
    think: true,
    model: DEFAULT_MODEL,
    host: DEFAULT_HOST,
    turns: SMOKE_MAX_TURNS,
    numCtx: SMOKE_NCTX,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--live') {
      out.live = true
      out.dry = false
    } else if (a === '--dry') out.dry = true
    else if (a === '--think') out.think = true
    else if (a === '--no-think') out.think = false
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

function officialSmokePack(maxTurns) {
  const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.standalone)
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

function scoreFiles(files) {
  const html = files['index.html'] || ''
  const empty = isEmptyStarterApp(files)
  const sibling = htmlReferencesSiblingAssets(html)
  return {
    empty,
    sibling,
    hasStyle: /<style\b/i.test(html) || /style\s*=/.test(html),
    hasScript: /<script\b/i.test(html),
    chars: html.length,
  }
}

async function runDry() {
  setLocaleForTests('zh-CN')
  const fails = []
  const xml =
    '<function name="write_file"><param name="path">index.html</param><param name="content"><![CDATA[<!doctype html><style>body{color:#111}</style><h1>倒数</h1><script>void 0</script>]]></param></function>'
  const parsed = parseMinicpmXmlToolCalls(xml)
  if (parsed[0]?.function?.name !== 'write_file') fails.push('parse write_file')
  const app = createEmptyApp('未命名应用')
  const ws = createWorkspace(
    app.files,
    { name: 't', description: '', entry: 'index.html', studioMode: 'app' },
    { harnessPackId: OFFICIAL_HARNESS_IDS.standalone, requireTests: 'never' },
  )
  const preview = await executeTool(ws, {
    id: 'p',
    name: 'check_preview',
    arguments: '{}',
  })
  if (!preview.isError || !/空白起始页/.test(preview.content)) {
    fails.push('empty check_preview')
  }
  const finish = await executeTool(ws, {
    id: 'f',
    name: 'finish',
    arguments: JSON.stringify({ summary: '好了' }),
  })
  if (!finish.isError || !/空白起始页/.test(finish.content)) {
    fails.push('empty finish')
  }
  await executeTool(ws, {
    id: 'r',
    name: 'read_file',
    arguments: JSON.stringify({ path: 'index.html' }),
  })
  const sibling = await executeTool(ws, {
    id: 'w',
    name: 'write_file',
    arguments: JSON.stringify({
      path: 'index.html',
      contents:
        '<!doctype html><html><head><link href="./styles.css" rel="stylesheet"></head><body><h1>x</h1><script src="./main.js"></script></body></html>',
    }),
  })
  if (sibling.isError) {
    fails.push('sibling write_file')
  }
  const raw = `${TASK}\n${LIGHT_APP_CONSTRAINT}\n\n【制作偏好】\n- 配色：浅色`
  const stripped = stripGuideConstraintTail(raw)
  if (stripped.includes(LIGHT_APP_CONSTRAINT) || /先骨架/.test(stripped)) {
    fails.push('strip guide tail')
  }
  if (!/制作偏好/.test(stripped) || !/浅色/.test(stripped)) {
    fails.push('keep 制作偏好')
  }
  if (
    !/<style>/.test(MINICPM_AGENT_SYSTEM_PROMPT) ||
    !/\.\/styles\.css/.test(MINICPM_AGENT_SYSTEM_PROMPT) ||
    !/三份写齐/.test(MINICPM_AGENT_SYSTEM_PROMPT)
  ) {
    fails.push('prompt split files')
  }
  if (emptyStarterPreviewGateMessage(app.files) == null) {
    fails.push('preview gate message')
  }
  console.log('minicpm-studio dry')
  console.log(`  prompt ${MINICPM_AGENT_SYSTEM_PROMPT.length} chars`)
  console.log(`  n_ctx=${SMOKE_NCTX} max_tokens=${onDeviceMinicpmOutputCap(SMOKE_NCTX)}`)
  if (fails.length) {
    console.error(`FAIL ${fails.join(', ')}`)
    process.exit(1)
  }
  console.log('  parse / empty preview / sibling write / empty finish / strip tail  ok')
}

function assertLivePayload(sentTexts) {
  const joined = sentTexts.join('\n')
  if (/先骨架/.test(joined)) {
    throw new Error('发给模型的正文仍含「先骨架」')
  }
}

async function runLive(opts) {
  setLocaleForTests('zh-CN')
  const pack = officialSmokePack(opts.turns)
  const app = createEmptyApp('未命名应用')
  const sentTexts = []
  const turns = []
  setPreviewCheckRunner(async ({ files, waitMs }) => {
    if (isEmptyStarterApp(files)) {
      return { ok: false, waitMs, errors: [], consoles: [] }
    }
    return { ok: true, waitMs, errors: [], consoles: [] }
  })
  const maxTokens = onDeviceMinicpmOutputCap(opts.numCtx)
  const userPrompt = `${TASK}\n${LIGHT_APP_CONSTRAINT}`
  let result
  try {
    result = await runToolLoop({
    settings: smokeSettings(),
    userPrompt: stripGuideConstraintTail(userPrompt),
    history: [],
    files: app.files,
    meta: {
      name: '无感倒数',
      description: '',
      entry: 'index.html',
      studioMode: 'app',
    },
    policy: {
      pack,
      systemPrompt: pack.systemPrompt,
      workHint: minicpmWorkHint,
      workspaceTag: 'app',
      defaultContextCharBudget: 2_400,
      defaultHistoryRecent: 2,
      forceDisableThinking: !opts.think,
      syncConstraintPack: false,
      includeGatewayTools: false,
      runEndCheck: false,
      resolveOnDeviceToolsPrompt: () => resolveMinicpmOnDeviceToolsPrompt(),
      omitOpenAiToolsOnDevice: true,
      liftTextToolCalls: true,
      retryNoToolTextOnce: true,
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
      console.log(`  llm messages=${messages.length} last=${preview.replace(/\s+/g, ' ')}`)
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
        `  reply finish=${reply.finishReason} chars=${reply.content.length} xml=${lifted.map((c) => c.function.name).join(',') || '—'}`,
      )
      console.log(reply.content.slice(0, 400))
      if (reply.content.length > 400) console.log('…')
      turns.push({
        finishReason: reply.finishReason,
        chars: reply.content.length,
        tools: lifted.map((c) => c.function.name),
        preview: reply.content.slice(0, 240),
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
        console.log(`  event ${event.type} ${name}${err}`)
      }
    },
    })
  } catch (err) {
    console.error(`  loop ${err instanceof Error ? err.message : String(err)}`)
    result = {
      workspace: { files: app.files },
      endReason: 'error',
    }
  }
  setPreviewCheckRunner(null)
  assertLivePayload(sentTexts)
  const files = result.workspace?.files || app.files
  const score = scoreFiles(files)
  const outDir = resolve('/tmp', 'minicpm-studio-runs')
  await mkdir(outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const htmlPath = resolve(outDir, `${stamp}-${opts.think ? 'think' : 'nothink'}.html`)
  await writeFile(htmlPath, files['index.html'] || '')
  const report = {
    model: opts.model,
    think: opts.think,
    endReason: result.endReason,
    finished: result.endReason === 'finished',
    score,
    htmlPath,
    turns,
  }
  const reportPath = resolve(outDir, `${stamp}-${opts.think ? 'think' : 'nothink'}.json`)
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`)
  console.log('score', score)
  console.log(`end ${result.endReason} html ${htmlPath}`)
  if (score.empty && result.endReason === 'finished') {
    throw new Error('finish 时仍是空白起始页')
  }
  if (!score.empty && !files['styles.css'] && score.sibling) {
    throw new Error('引用了 ./styles.css 但工作区没有这份文件')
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
    `=== live ${opts.model} think=${opts.think} n_ctx=${opts.numCtx} turns≤${opts.turns} ===`,
  )
  const first = await runLive(opts)
  const noTool = first.turns.every((t) => !t.tools.length)
  if (opts.think && noTool && first.score.empty) {
    console.log('\n第一发 thinking 没有工具，对照 --no-think\n')
    await runLive({ ...opts, think: false })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
