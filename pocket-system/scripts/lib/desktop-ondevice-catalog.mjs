/** Desktop on-device catalog. Node host keeps SLM only; speech runs in the browser. */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const qwenFamily = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../plugins/ondevice-model-qwen35/models.json'),
    'utf8',
  ),
)

export const LLM_ENGINE_PACK_ID = 'llm-engine-ondevice'
export const LLM_QWEN35_08B_ID = 'qwen35-08b'
/** First official llama.cpp tag with MiniCPM5 pre-tokenizer (PR #23384). */
export const DESKTOP_LLM_ENGINE_VERSION = 'b9354'
export const DESKTOP_LLM_ENGINE_BINS = ['llama-completion', 'llama-completion.exe']

export const DESKTOP_LLM_INFER_IDS = [LLM_QWEN35_08B_ID]

const LLAMA_REL = `https://github.com/ggml-org/llama.cpp/releases/download/${DESKTOP_LLM_ENGINE_VERSION}`

const qwen08 = qwenFamily.variants.find((row) => row.id === LLM_QWEN35_08B_ID)
const qwen08Llm = qwen08?.files.find((file) => file.role === 'llm')
if (!qwen08Llm) throw new Error('desktop host requires qwen35-08b in the model family plugin')
if (
  qwen08.shortContext ||
  !Number.isInteger(qwen08.replyDefault) ||
  !Number.isInteger(qwen08.replyCap) ||
  qwen08.replyDefault < 8 ||
  qwen08.replyCap < qwen08.replyDefault
) {
  throw new Error('desktop host requires reply length on qwen35-08b')
}
if (qwen08.promptFamily !== 'qwen35_chatml' || typeof qwen08.emptyThinkPrefill !== 'boolean') {
  throw new Error('desktop host requires a chat template on qwen35-08b')
}
if (!String(qwen08.modelScopeId || '').trim()) {
  throw new Error('desktop host requires a public model source for qwen35-08b')
}

export const DESKTOP_LLM_PACKS = {
  [LLM_QWEN35_08B_ID]: {
    promptFamily: qwen08.promptFamily,
    emptyThinkPrefill: qwen08.emptyThinkPrefill,
    replyDefault: qwen08.replyDefault,
    replyCap: qwen08.replyCap,
    files: [
      {
        role: 'llm',
        path: qwen08Llm.path,
        sha256: qwen08Llm.sha256,
        bytes: qwen08Llm.sizeBytes,
        url: `https://www.modelscope.cn/models/${qwen08.modelScopeId}/resolve/master/${encodeURIComponent(qwen08Llm.path)}`,
      },
    ],
  },
}

/** Public file URL. The page supplies the shelf host on download when that plugin is bundled. */
export function desktopLlmDownloadUrls(modelId, requestedUrls) {
  if (Array.isArray(requestedUrls)) {
    return requestedUrls.map((url) => String(url || '').trim()).filter(Boolean)
  }
  const pack = DESKTOP_LLM_PACKS[modelId]
  if (!pack) return []
  return pack.files.map((file) => String(file.url || '').trim()).filter(Boolean)
}

const ANDROID_ENGINE_ARCHIVES = [
  'sherpa-onnx-1.13.5-arm64.tar.bz2',
  'zaoget-llm-b9222-arm64.tar.bz2',
  'libsepzok_llm.so',
  'libsepzok_needle.so',
]

/** @param {{ platform?: string, arch?: string }} [opts] */
export function resolveDesktopLlmEngine(opts = {}) {
  const platform = opts.platform || process.platform
  const arch = normalizeArch(opts.arch || process.arch)
  const key = `${platform}-${arch}`
  /** @type {Record<string, { archive: string, url: string }>} */
  const table = {
    'darwin-arm64': {
      archive: `llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-macos-arm64.tar.gz`,
      url: `${LLAMA_REL}/llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-macos-arm64.tar.gz`,
    },
    'darwin-x64': {
      archive: `llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-macos-x64.tar.gz`,
      url: `${LLAMA_REL}/llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-macos-x64.tar.gz`,
    },
    'linux-x64': {
      archive: `llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-ubuntu-x64.tar.gz`,
      url: `${LLAMA_REL}/llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-ubuntu-x64.tar.gz`,
    },
    'linux-arm64': {
      archive: `llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-ubuntu-arm64.tar.gz`,
      url: `${LLAMA_REL}/llama-${DESKTOP_LLM_ENGINE_VERSION}-bin-ubuntu-arm64.tar.gz`,
    },
  }
  const found = table[key]
  if (!found) return null
  assertDesktopEngineArchive(found.archive)
  return { ...found, id: LLM_ENGINE_PACK_ID, version: DESKTOP_LLM_ENGINE_VERSION, abi: key }
}

export function isDesktopLlmInferId(modelId) {
  return DESKTOP_LLM_INFER_IDS.includes(String(modelId || ''))
}

export function normalizeArch(arch) {
  if (arch === 'x86_64') return 'x64'
  if (arch === 'aarch64') return 'arm64'
  return String(arch || '')
}

function assertDesktopEngineArchive(archive) {
  const name = String(archive || '')
  if (ANDROID_ENGINE_ARCHIVES.includes(name) || name.includes('libzaoget_')) {
    throw new Error(`desktop engine must not use Android artifact: ${name}`)
  }
}
