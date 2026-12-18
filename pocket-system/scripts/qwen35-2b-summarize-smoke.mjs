/**
 * Isolated 2B 要点提炼 smoke. Does not open Studio / Vite.
 *
 *   node scripts/qwen35-2b-summarize-smoke.mjs --dry
 *   node --test scripts/lib/qwen35-2b-summarize-harness.test.mjs
 *   node scripts/qwen35-2b-summarize-smoke.mjs --live --matrix
 *   node scripts/qwen35-2b-summarize-smoke.mjs --live --opt
 *
 * Ollama: official mac zip only (not Homebrew).
 *   OLLAMA_ORIGINS='*' OLLAMA_HOST='127.0.0.1:11434' OLLAMA_CONTEXT_LENGTH=1024 \\
 *   OLLAMA_MODELS="${OLLAMA_MODELS:-$HOME/MochiDiffusion/ollama}" \\
 *     /tmp/ollama-dl/Ollama.app/Contents/Resources/ollama serve
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import {
  HARNESSES,
  OPT_VARIANTS,
  TASKS,
  buildMessages,
  buildMessagesForSource,
  chunkBySentences,
  promptStats,
  scoreOutput,
  stripThink,
} from './lib/qwen35-2b-summarize-harness.mjs'

const DEFAULT_HOST = 'http://127.0.0.1:11434'
const DEFAULT_MODEL = 'qwen3.5:2b-q4_K_M'

function parseArgs(argv) {
  const out = {
    live: false,
    dry: true,
    matrix: false,
    xml: false,
    opt: false,
    variant: 'extract_only',
    task: 'meeting',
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
    else if (a === '--variant') out.variant = argv[++i]
    else if (a === '--task') out.task = argv[++i]
    else if (a === '--max-tokens') out.maxTokens = Number(argv[++i])
    else if (a === '--num-ctx') out.numCtx = Number(argv[++i])
    else if (a === '--model') out.model = argv[++i]
    else if (a === '--host') out.host = argv[++i]
  }
  return out
}

function printDry() {
  console.log('qwen35-2b summarize dry\n')
  for (const harness of Object.values(HARNESSES)) {
    const s = promptStats(harness)
    console.log(
      `${s.id}: ${s.systemChars} chars ${s.underBudget ? '≤600' : '超预算'} · fmt=${s.format} · max_tokens=${s.maxTokens} · n_ctx=${s.numCtx}`,
    )
  }
  const sample = scoreOutput(
    HARNESSES.bullets_strict,
    TASKS.meeting,
    '- 改版延到下周三\n- 小周周一交两张草图\n- 预算仍是8000\n- 下次站会下周二10:00 会议号6281',
  )
  console.log('\nsample score', sample)
  if (!sample.pass) process.exit(1)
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
    raw: data.response || '',
    finishReason: data.done_reason || (data.done ? 'stop' : null),
  }
}

async function runOnce(opts) {
  const harness = HARNESSES[opts.variant]
  if (!harness) throw new Error(`未知 variant：${opts.variant}`)
  const task = TASKS[opts.task]
  if (!task) throw new Error(`未知 task：${opts.task}`)
  const maxTokens = opts.maxTokens || harness.maxTokens
  const numCtx = opts.numCtx || harness.numCtx
  const chunks = harness.chunkChars
    ? chunkBySentences(task.source, harness.chunkChars)
    : [task.source]
  console.log(
    `\n=== ${harness.id} / ${task.id} max_tokens=${maxTokens} n_ctx=${numCtx}${
      chunks.length > 1 ? ` chunks=${chunks.length}` : ''
    } ===`,
  )
  const started = Date.now()
  const parts = []
  const finishes = []
  for (const [i, chunk] of chunks.entries()) {
    const messages =
      chunks.length === 1 ? buildMessages(harness, task) : buildMessagesForSource(harness, chunk)
    const reply = await chat({
      host: opts.host,
      model: opts.model,
      messages,
      maxTokens,
      numCtx,
    })
    finishes.push(reply.finishReason)
    parts.push(reply.content)
    if (chunks.length > 1) {
      console.log(`--- chunk ${i + 1}/${chunks.length} (${chunk.length} chars) ---`)
      console.log(reply.content)
    }
  }
  const elapsedMs = Date.now() - started
  const content = parts.join('\n')
  const score = scoreOutput(harness, task, content)
  console.log(`elapsed=${elapsedMs}ms finish=${finishes.join(',')} chars=${content.length}`)
  console.log('--- output ---')
  console.log(content)
  console.log('--- score ---')
  console.log(score)
  return {
    variant: harness.id,
    task: task.id,
    maxTokens,
    numCtx,
    chunks: chunks.length,
    model: opts.model,
    elapsedMs,
    finishReason: finishes[finishes.length - 1] || null,
    output: content,
    score,
  }
}

function matrixJobs(opts) {
  const variants = Object.keys(HARNESSES)
  const tasks = ['meeting', 'notice', 'chat', 'long']
  const jobs = []
  for (const variant of variants) {
    for (const task of tasks) {
      jobs.push({ ...opts, variant, task, numCtx: 1024 })
    }
  }
  for (const variant of ['bullets_strict', 'extract_only']) {
    jobs.push({ ...opts, variant, task: 'long', numCtx: 512 })
  }
  return jobs
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (!opts.live) {
    printDry()
    return
  }
  const ping = await fetch(`${opts.host.replace(/\/$/, '')}/api/tags`).catch((err) => {
    throw new Error(
      `连不上 ${opts.host}（${err.message}）。用官方 zip 的 ollama serve，不要 brew。见 docs/ONDEVICE_2B.md`,
    )
  })
  if (!ping.ok) throw new Error(`Ollama /api/tags HTTP ${ping.status}`)
  const jobs = opts.opt
    ? OPT_VARIANTS.flatMap((variant) =>
        ['meeting', 'notice', 'chat', 'long'].map((task) => ({
          ...opts,
          variant,
          task,
          numCtx: 1024,
        })),
      )
    : opts.xml
      ? ['xml_points', 'xml_points_bare'].flatMap((variant) =>
          ['meeting', 'notice', 'chat', 'long'].map((task) => ({
            ...opts,
            variant,
            task,
            numCtx: 1024,
          })),
        )
      : opts.matrix
        ? matrixJobs(opts)
        : [opts]
  const results = []
  for (const job of jobs) {
    results.push(await runOnce(job))
  }
  const outDir = resolve('/tmp/qwen35-2b-summarize/runs')
  await mkdir(outDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outPath = resolve(outDir, `runs-${stamp}.json`)
  await writeFile(outPath, `${JSON.stringify(results, null, 2)}\n`)
  const byVariant = {}
  for (const r of results) {
    byVariant[r.variant] ??= { pass: 0, n: 0, cover: 0, invent: 0 }
    const row = byVariant[r.variant]
    row.n += 1
    if (r.score.pass) row.pass += 1
    row.cover += r.score.coverage
    row.invent += r.score.invented.length + r.score.mustNotHits.length
  }
  console.log('\n=== tally ===')
  for (const [id, row] of Object.entries(byVariant)) {
    console.log(
      `${id}: pass ${row.pass}/${row.n}  avgCover=${(row.cover / row.n).toFixed(2)}  invent=${row.invent}`,
    )
  }
  console.log(`\nwrote ${outPath}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
