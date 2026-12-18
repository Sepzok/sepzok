/**
 * Desktop Node port of Android LayaOnDeviceCore sequence + ORT systemOne.
 * Pack files come from the laya catalog. Role rules match LayaPackManifest.path.
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const LAYA_ONDEVICE_MULTILINGUAL_ID = 'laya-ondevice-multilingual'

const layaPackCatalog = JSON.parse(
  readFileSync(
    join(
      dirname(fileURLToPath(import.meta.url)),
      '../../plugins/ondevice-engine-laya/laya-packs.json',
    ),
    'utf8',
  ),
)

function catalogPack(packId = LAYA_ONDEVICE_MULTILINGUAL_ID) {
  const pack = layaPackCatalog.packs.find((row) => row.id === packId)
  if (!pack) throw new Error('决策模型文件列表不完整。')
  return pack
}

function catalogPaths(packId = LAYA_ONDEVICE_MULTILINGUAL_ID) {
  const files = catalogPack(packId).files
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('决策模型文件列表不完整。')
  }
  return files.map((file) => file.path)
}

/** Catalog role selects the file. The stored path is what gets opened on disk. */
export function layaPathForRole(files, role) {
  if (!Array.isArray(files)) throw new Error('决策模型文件列表不完整。')
  const matched = files.filter((file) => file && file.role === role)
  if (matched.length !== 1) throw new Error('决策模型文件列表不完整。')
  return matched[0].path
}

export function layaPackPath(role, packId = LAYA_ONDEVICE_MULTILINGUAL_ID) {
  return layaPathForRole(catalogPack(packId).files, role)
}

/** Caller supplies one URL per catalog file. This host does not invent a pack host. */
export function layaDownloadFiles(catalogPaths, requestedFiles) {
  if (!Array.isArray(catalogPaths) || catalogPaths.length === 0) {
    throw new Error('没有可用的下载地址')
  }
  if (!Array.isArray(requestedFiles)) throw new Error('没有可用的下载地址')
  return catalogPaths.map((path) => {
    const matches = requestedFiles.filter((file) => file && file.path === path)
    if (matches.length !== 1) throw new Error('没有可用的下载地址')
    const url = String(matches[0].url || '').trim()
    if (!url) throw new Error('没有可用的下载地址')
    return { path, url }
  })
}

export function layaPackLimits(packId = LAYA_ONDEVICE_MULTILINGUAL_ID) {
  const pack = catalogPack(packId)
  if (
    typeof pack.maxLen !== 'number' ||
    typeof pack.headMaxLen !== 'number' ||
    typeof pack.minTotalRamMb !== 'number' ||
    typeof pack.minAvailMb !== 'number'
  ) {
    throw new Error('决策模型文件列表不完整。')
  }
  return {
    maxLen: pack.maxLen,
    headMaxLen: pack.headMaxLen,
    minTotalRamMb: pack.minTotalRamMb,
    minAvailMb: pack.minAvailMb,
  }
}

export const LAYA_PACK_FILES = catalogPaths()

const QTYPES = { choice: 0, score: 1, noul: 2 }
const QTYPE_NAMES = ['choice', 'score', 'noul']

/** @typedef {{ cls: number, sep: number, mask: number, pad: number, maskTok: string }} SpecialIds */
/** @typedef {{ t: string, ins: string, crit: unknown }} InternalQ */
/** @typedef {{ ids: number[], markers: number[] }} Built */

export function packLooksInstalled(dir) {
  if (!dir || !existsSync(dir)) return false
  return LAYA_PACK_FILES.every((name) => existsSync(join(dir, name)))
}

export function sizeBucket(k) {
  if (k <= 2) return '2'
  if (k <= 5) return '3-5'
  if (k <= 10) return '6-10'
  return '11+'
}

export function tempBucket(qtype, k) {
  return `${QTYPE_NAMES[qtype] || 'choice'}:${sizeBucket(k)}`
}

/** Python json.dumps(ensure_ascii=False) with ", " / ": " separators. */
export function pyJsonDumps(v) {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string') return JSON.stringify(v)
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return JSON.stringify(String(v))
    if (Number.isInteger(v)) return String(v)
    return String(v)
  }
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (Array.isArray(v)) return `[${v.map((x) => pyJsonDumps(x)).join(', ')}]`
  if (typeof v === 'object') {
    return `{${Object.entries(v)
      .map(([k, x]) => `${JSON.stringify(String(k))}: ${pyJsonDumps(x)}`)
      .join(', ')}}`
  }
  return JSON.stringify(String(v))
}

export function serializeState(state) {
  if (state === null || state === undefined) return 'null'
  if (typeof state === 'string') return state
  return pyJsonDumps(state)
}

export function toInternal(type, instructions, criteria) {
  let crit = criteria
  if (type === 'choice' && Array.isArray(criteria)) {
    crit = Object.fromEntries(
      criteria.filter((x) => typeof x === 'string').map((k) => [k, null]),
    )
  }
  return { t: type, ins: instructions, crit }
}

export function renderOptions(q) {
  if (q.t === 'choice') {
    const map =
      q.crit && typeof q.crit === 'object' && !Array.isArray(q.crit)
        ? q.crit
        : {}
    return Object.entries(map).map(([k, v]) =>
      typeof v === 'string' && v.trim() ? `${k}: ${v}` : k,
    )
  }
  if (q.t === 'score') {
    const levels = Array.isArray(q.crit) ? q.crit.map((c) => String(c ?? '')) : []
    return levels.map((c, i) => `level ${i}: ${c}`)
  }
  const c =
    q.crit && typeof q.crit === 'object' && !Array.isArray(q.crit) ? q.crit : {}
  const falseText =
    typeof c.false === 'string' && c.false.trim()
      ? c.false
      : 'no, the statement does not hold'
  const trueText =
    typeof c.true === 'string' && c.true.trim()
      ? c.true
      : 'yes, the statement holds'
  return [`false: ${falseText}`, `true: ${trueText}`]
}

/**
 * @param {(text: string) => Promise<number[]> | number[]} encode
 * @param {SpecialIds} ids
 * @param {unknown} state
 * @param {InternalQ} q
 * @param {number} maxLen
 * @param {number} headMaxLen
 * @returns {Promise<Built>}
 */
export async function buildSequence(encode, ids, state, q, maxLen, headMaxLen) {
  const scrub = (s) => String(s).split(ids.maskTok).join(' ')
  const opts = renderOptions(q)
  const run = async (text) => {
    const out = await encode(text)
    return Array.from(out, (x) => Number(x))
  }
  let headIds = await run(`${q.t} question: ${scrub(q.ins)}`)
  let optIds = []
  for (const o of opts) {
    const idsOpt = await run(` ${scrub(o)}`)
    optIds.push([ids.mask, ...idsOpt.slice(0, 48)])
  }
  const total = (xs) => xs.reduce((n, row) => n + row.length, 0)
  let optBudget = headMaxLen - total(optIds)
  if (optBudget < 16) {
    const per = Math.max(4, Math.floor((headMaxLen - 16) / Math.max(1, optIds.length)))
    optIds = optIds.map((row) => row.slice(0, per))
    optBudget = headMaxLen - total(optIds)
  }
  headIds = headIds.slice(0, Math.max(8, optBudget))
  const seq = [ids.cls, ...headIds, ids.sep]
  const markers = []
  for (const o of optIds) {
    markers.push(seq.length)
    seq.push(...o)
  }
  seq.push(ids.sep)
  const room = Math.max(0, maxLen - seq.length - 1)
  const st = (await run(scrub(serializeState(state)))).slice(0, room)
  seq.push(...st, ids.sep)
  const clipped = seq.slice(0, maxLen)
  return {
    ids: clipped,
    markers: markers.filter((m) => m < maxLen),
  }
}

export function softmax(z) {
  if (!z.length) return []
  let zmax = z[0]
  for (const v of z) if (v > zmax) zmax = v
  const e = z.map((v) => Math.exp(v - zmax))
  let sum = 0
  for (const v of e) sum += v
  if (sum <= 0) return z.map(() => 1 / z.length)
  return e.map((v) => v / sum)
}

export function confidenceFromProbs(p) {
  const k = p.length
  if (k < 2) return 1
  let ent = 0
  for (const x of p) ent -= x * Math.log(Math.max(x, 1e-12))
  return 1 - ent / Math.log(k)
}

export function temperatureFor(cfg, qtype, optionCount) {
  const byOptions = cfg?.temperature_by_options
  if (byOptions && typeof byOptions === 'object') {
    const key = tempBucket(qtype, optionCount)
    const v = Number(byOptions[key])
    if (Number.isFinite(v) && v > 0) return v
  }
  const arr = cfg?.temperature
  if (Array.isArray(arr) && qtype >= 0 && qtype < arr.length) {
    const v = Number(arr[qtype])
    if (Number.isFinite(v) && v > 0) return v
  }
  return 1
}

export function applyTemperature(logits, temperature) {
  const t = temperature > 0 ? temperature : 1
  return logits.map((x) => x / t)
}

export function formatAnswer(type, optionTexts, probs, confidence) {
  /** @type {Record<string, unknown>} */
  const out = { confidence }
  if (type === 'choice') {
    let best = 0
    for (let i = 1; i < probs.length; i++) if (probs[i] > probs[best]) best = i
    const labels = optionTexts.map((text) => {
      const colon = text.indexOf(':')
      return colon > 0 ? text.slice(0, colon).trim() : text.trim()
    })
    /** @type {Record<string, number>} */
    const probabilities = {}
    for (let i = 0; i < labels.length; i++) probabilities[labels[i]] = probs[i]
    out.choice = labels[best] || ''
    out.probabilities = probabilities
  } else if (type === 'score') {
    let expected = 0
    for (let i = 0; i < probs.length; i++) expected += i * probs[i]
    out.score = expected
    out.distribution = [...probs]
  } else {
    out.noul = probs.length > 1 ? probs[1] : probs[0] || 0
  }
  return out
}

// The app checkout owns the optional native dependency. Probe and load it
// from this same module even when the desktop host lives in the assembly.
export function loadDesktopOrt() {
  return import('onnxruntime-node')
}

/**
 * Lazy-loaded ORT + tokenizer session for one pack directory.
 */
export function createLayaSession() {
  /** @type {null | { packId: string, dir: string, session: import('onnxruntime-node').InferenceSession, encodeAsync: (t: string) => Promise<number[]>, special: SpecialIds, agentCfg: Record<string, unknown>, maxLen: number, headMaxLen: number }} */
  let loaded = null
  /** @type {Promise<typeof loaded> | null} */
  let loading = null

  async function loadOrt() {
    try {
      return await loadDesktopOrt()
    } catch (e) {
      const err = new Error(
        e instanceof Error ? e.message : String(e),
      )
      err.code = 'need_ort'
      throw err
    }
  }

  async function loadTokenizer(dir) {
    try {
      const { Tokenizer } = await import('tokenizers')
      const tokenizer = Tokenizer.fromFile(join(dir, layaPackPath('tokenizer')))
      let maskTok = '<mask>'
      try {
        const cfg = JSON.parse(
          readFileSync(join(dir, layaPackPath('tokenizerConfig')), 'utf8'),
        )
        if (typeof cfg.mask_token === 'string' && cfg.mask_token) maskTok = cfg.mask_token
      } catch {
        /* default */
      }
      const firstId = (candidates) => {
        for (const c of candidates) {
          const id = tokenizer.tokenToId(c)
          if (typeof id === 'number' && id >= 0) return id
        }
        const err = new Error(`missing special token among ${candidates.join(',')}`)
        err.code = 'laya_special_token_missing'
        throw err
      }
      const special = {
        cls: firstId(['<bos>', '[CLS]', '<s>']),
        sep: firstId(['<eos>', '[SEP]', '</s>']),
        mask: firstId([maskTok, '<mask>', '[MASK]']),
        pad: firstId(['<pad>', '[PAD]', '<unk>']),
        maskTok,
      }
      /** @param {string} text */
      const encodeAsync = async (text) => {
        const enc = await tokenizer.encode(String(text), null, {
          addSpecialTokens: false,
        })
        return Array.from(enc.getIds(), (x) => Number(x))
      }
      return { encodeAsync, special }
    } catch (e) {
      if (e && typeof e === 'object' && 'code' in e) throw e
      const err = new Error(e instanceof Error ? e.message : String(e))
      err.code = 'laya_tokenizer_open_failed'
      throw err
    }
  }

  async function ensure(packId, dir, limits = layaPackLimits(packId)) {
    if (loaded && loaded.packId === packId && loaded.dir === dir) return loaded
    if (loading) return loading
    loading = (async () => {
      if (!packLooksInstalled(dir)) {
        const err = new Error('决策模型还没装到这台电脑。')
        err.code = 'need_pack'
        throw err
      }
      const ort = await loadOrt()
      const { encodeAsync, special } = await loadTokenizer(dir)
      const session = await ort.InferenceSession.create(join(dir, layaPackPath('model')), {
        executionProviders: ['cpu'],
      })
      let agentCfg = {}
      try {
        agentCfg = JSON.parse(readFileSync(join(dir, layaPackPath('agent')), 'utf8'))
      } catch {
        agentCfg = {}
      }
      loaded = {
        packId,
        dir,
        session,
        encodeAsync,
        special,
        agentCfg,
        maxLen: limits.maxLen,
        headMaxLen: limits.headMaxLen,
      }
      return loaded
    })()
    try {
      return await loading
    } finally {
      loading = null
    }
  }

  function unload() {
    loaded = null
  }

  /**
   * @param {{
   *   packId: string,
   *   dir: string,
   *   state: unknown,
   *   questions: Record<string, unknown>,
   *   maxLen?: number,
   *   headMaxLen?: number,
   * }} input
   */
  async function systemOne(input) {
    const limits = layaPackLimits(input.packId)
    const pack = await ensure(input.packId, input.dir, {
      maxLen: input.maxLen ?? limits.maxLen,
      headMaxLen: input.headMaxLen ?? limits.headMaxLen,
    })
    const ort = await loadOrt()
    const qKeys = Object.keys(input.questions || {})
    if (!qKeys.length) {
      const err = new Error('questions 不能为空')
      err.code = 'empty_questions'
      throw err
    }
    /** @type {Array<{ key: string, internal: InternalQ, built: Built }>} */
    const builtList = []
    for (const key of qKeys) {
      const qObj = input.questions[key]
      if (!qObj || typeof qObj !== 'object') {
        const err = new Error('缺少 instructions')
        err.code = 'missing_instructions'
        throw err
      }
      const type = String(/** @type {Record<string, unknown>} */ (qObj).type || '').trim()
      if (!(type in QTYPES)) {
        const err = new Error(`不支持的问题类型：${type}`)
        err.code = 'bad_qtype'
        throw err
      }
      const ins = String(
        /** @type {Record<string, unknown>} */ (qObj).instructions || '',
      ).trim()
      if (!ins) {
        const err = new Error('缺少 instructions')
        err.code = 'missing_instructions'
        throw err
      }
      const criteria = /** @type {Record<string, unknown>} */ (qObj).criteria
      const internal = toInternal(type, ins, criteria)
      const built = await buildSequence(
        pack.encodeAsync,
        pack.special,
        input.state,
        internal,
        pack.maxLen,
        pack.headMaxLen,
      )
      if (built.markers.length !== renderOptions(internal).length) {
        const err = new Error('选项放不下，请减少选项或缩短说明')
        err.code = 'options_overflow'
        throw err
      }
      builtList.push({ key, internal, built })
    }

    const n = builtList.length
    const maxL = Math.max(...builtList.map((b) => b.built.ids.length))
    const maxK = Math.max(...builtList.map((b) => b.built.markers.length))
    const inputIds = BigInt64Array.from(
      { length: n * maxL },
      (_, idx) => {
        const i = Math.floor(idx / maxL)
        const t = idx % maxL
        const built = builtList[i].built
        return BigInt(t < built.ids.length ? built.ids[t] : pack.special.pad)
      },
    )
    const attention = BigInt64Array.from(
      { length: n * maxL },
      (_, idx) => {
        const i = Math.floor(idx / maxL)
        const t = idx % maxL
        return BigInt(t < builtList[i].built.ids.length ? 1 : 0)
      },
    )
    const markerPos = BigInt64Array.from(
      { length: n * maxK },
      (_, idx) => {
        const i = Math.floor(idx / maxK)
        const m = idx % maxK
        const built = builtList[i].built
        return BigInt(m < built.markers.length ? built.markers[m] : 0)
      },
    )
    const markerMask = Uint8Array.from(
      { length: n * maxK },
      (_, idx) => {
        const i = Math.floor(idx / maxK)
        const m = idx % maxK
        return m < builtList[i].built.markers.length ? 1 : 0
      },
    )
    const qtypes = BigInt64Array.from(
      { length: n },
      (_, i) => BigInt(QTYPES[builtList[i].internal.t]),
    )

    const feeds = {
      input_ids: new ort.Tensor('int64', inputIds, [n, maxL]),
      attention_mask: new ort.Tensor('int64', attention, [n, maxL]),
      marker_pos: new ort.Tensor('int64', markerPos, [n, maxK]),
      marker_mask: new ort.Tensor('bool', markerMask, [n, maxK]),
      qtype: new ort.Tensor('int64', qtypes, [n]),
    }
    const result = await pack.session.run(feeds)
    const logitsT = result.logits || result[Object.keys(result)[0]]
    const flat = Array.from(logitsT.data)
    /** @type {Record<string, unknown>} */
    const answers = {}
    for (let i = 0; i < n; i++) {
      const { key, internal, built } = builtList[i]
      const k = built.markers.length
      const raw = Array.from({ length: k }, (_, j) => Number(flat[i * maxK + j]))
      const qtype = QTYPES[internal.t]
      const temp = temperatureFor(pack.agentCfg, qtype, k)
      const probs = softmax(applyTemperature(raw, temp))
      const conf = confidenceFromProbs(probs)
      const opts = renderOptions(internal)
      answers[key] = formatAnswer(internal.t, opts, probs, conf)
    }
    return {
      answers,
      model: pack.packId,
      usage: { questions: n, max_len: maxL },
    }
  }

  return { ensure, systemOne, unload, packLooksInstalled }
}
