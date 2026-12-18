/**
 * Isolated 2B use-case smoke. Does not open Studio / Vite.
 *
 *   node scripts/qwen35-2b-uses-smoke.mjs --dry
 *   node --test scripts/lib/qwen35-2b-uses-harness.test.mjs
 *   node scripts/qwen35-2b-uses-smoke.mjs --live --matrix
 *   node scripts/qwen35-2b-uses-smoke.mjs --live --opt
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  HARNESSES,
  OPT_TASKS,
  TASKS,
  buildMessages,
  promptStats,
  scoreUse,
  stripThink,
} from './lib/qwen35-2b-uses-harness.mjs'

const DEFAULT_HOST = 'http://127.0.0.1:11434'
const DEFAULT_MODEL = 'qwen3.5:2b-q4_K_M'

function parseArgs(argv) {
  const out = {
    live: false,
    dry: true,
    matrix: false,
    xml: false,
    opt: false,
    task: 'mascot_hi',
    maxTokens: 0,
    numCtx: 0,
    model: DEFAULT_MODEL,
    host: DEFAULT_HOST,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--live') {
      out.live = true
      out.dry = false
    } else if (a === '--dry') out.dry = true
    else if (a === '--matrix') out.matrix = true
    else if (a === '--xml') out.xml = true
    else if (a === '--opt') out.opt = true
    else if (a === '--task') out.task = argv[++i]
    else if (a === '--max-tokens') out.maxTokens = Number(argv[++i])
    else if (a === '--num-ctx') out.numCtx = Number(argv[++i])
    else if (a === '--model') out.model = argv[++i]
    else if (a === '--host') out.host = argv[++i]
  }
  return out
}

function printDry() {
  console.log('qwen35-2b uses dry\n')
  for (const harness of Object.values(HARNESSES)) {
    const s = promptStats(harness)
    console.log(
      `${s.id}: ${s.scene} ${s.systemChars} chars ${s.underBudget ? '≤600' : '超'} · max_tokens=${s.maxTokens}`,
    )
  }
}

function toChatml(messages) {
  const parts = []
  for (const m of messages) {
    parts.push(`<|im_start|>${m.role}\n${m.content}<|im_end|>`)
  }
  parts.push('<|im_start|>assistant\n')
  return parts.join('\n')
}

async function chat({ host, model, messages, maxTokens, numCtx }) {
  const body = {
    model,
    prompt: toChatml(messages),
    raw: true,
    stream: false,
    think: false,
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
    content: stripThink(data.response || ''),
    finishReason: data.done_reason || (data.done ? 'stop' : null),
  }
}

async function runOnce(opts, taskId) {
  const task = TASKS[taskId]
  if (!task) throw new Error(`未知 task：${taskId}`)
  const harness = HARNESSES[task.harness]
  if (!harness) throw new Error(`未知 harness：${task.harness}`)
  const maxTokens = opts.maxTokens || harness.maxTokens
  const numCtx = opts.numCtx || harness.numCtx
  const messages = buildMessages(harness, task)
  console.log(`\n=== ${harness.id} / ${task.id} max_tokens=${maxTokens} n_ctx=${numCtx} ===`)
  const started = Date.now()
  const reply = await chat({
    host: opts.host,
    model: opts.model,
    messages,
    maxTokens,
    numCtx,
  })
  const elapsedMs = Date.now() - started
  const score = scoreUse(harness, task, reply.content)
  console.log(`elapsed=${elapsedMs}ms finish=${reply.finishReason} chars=${reply.content.length}`)
  console.log('--- output ---')
  console.log(reply.content)
  console.log('--- score ---')
  console.log(score)
  return {
    harness: harness.id,
    scene: harness.scene,
    task: task.id,
    maxTokens,
    numCtx,
    model: opts.model,
    elapsedMs,
    finishReason: reply.finishReason,
    output: reply.content,
    score,
  }
}

async function probeVision(host, model) {
  const res = await fetch(`${host.replace(/\/$/, '')}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: '描述这张图。',
      images: ['iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='],
      stream: false,
      raw: false,
      options: { num_ctx: 512, num_predict: 16 },
    }),
  })
  const text = await res.text()
  return {
    ok: res.ok,
    status: res.status,
    preview: text.slice(0, 240),
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.live) {
    printDry()
    return
  }
  const ping = await fetch(`${opts.host.replace(/\/$/, '')}/api/tags`).catch((err) => {
    throw new Error(`连不上 ${opts.host}（${err.message}）。见 docs/ONDEVICE_2B.md`)
  })
  if (!ping.ok) throw new Error(`Ollama /api/tags HTTP ${ping.status}`)
  const jobs = opts.opt
    ? OPT_TASKS
    : opts.xml
      ? Object.keys(TASKS).filter((id) =>
          TASKS[id].harness === 'companion_xml' ||
          TASKS[id].harness === 'companion_xml_bare' ||
          TASKS[id].harness === 'entities_xml',
        )
      : opts.matrix
        ? Object.keys(TASKS)
        : [opts.task]
  const results = []
  for (const taskId of jobs) {
    results.push(await runOnce(opts, taskId))
  }
  let vision = null
  if (opts.matrix) {
    vision = await probeVision(opts.host, opts.model)
    console.log('\n=== vision probe ===')
    console.log(vision)
  }
  const outDir = resolve('/tmp/qwen35-2b-uses/runs')
  await mkdir(outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outPath = resolve(outDir, `runs-${stamp}.json`)
  await writeFile(outPath, `${JSON.stringify({ results, vision }, null, 2)}\n`)
  const by = {}
  for (const r of results) {
    by[r.harness] ??= { pass: 0, n: 0 }
    by[r.harness].n += 1
    if (r.score.pass) by[r.harness].pass += 1
  }
  console.log('\n=== tally ===')
  for (const [id, row] of Object.entries(by)) {
    console.log(`${id}: pass ${row.pass}/${row.n}`)
  }
  console.log(`\nwrote ${outPath}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
