import { IDEA_LIMITS_EN, IDEA_LIMITS_ZH } from './ideaLimits.ts'
import { parseIdeaJson } from './generateIdea.ts'

const FUSE_REQUIRED_SYSTEM_ZH = `你把一条轻应用想法与给定的方向词融合成一条仍可做成的想法。
${IDEA_LIMITS_ZH}
只输出一个 JSON 对象，不要 markdown，不要解释。
必须是单页轻应用，数据留在设备上；没有医疗场景就不要写医院诊所类设定。
形状：{"title":"…","goal":"…"}，title 与 goal 必须让每一条给定的方向词作为完整短语出现在 title 或 goal 的正文里（不要改写成更短的词）。`

const FUSE_REQUIRED_SYSTEM_EN = `Fuse one Sepzok light-app idea with every given direction label.
${IDEA_LIMITS_EN}
Output one JSON object only, no markdown, no explanation.
Single-page light app, data on device; no medical settings unless the user text already has them.
Shape: {"title":"…","goal":"…"}. Every given label must appear verbatim as a full phrase in title or goal.`

const FUSE_JUDGE_SYSTEM_ZH = `你判断能否把至多一个方向词自然并进一条轻应用想法。
${IDEA_LIMITS_ZH}
只输出 JSON：{"fuse":false} 或 {"fuse":true,"title":"…","goal":"…","gain":"一句非空说明为何更好"}。
没有把握就 fuse false。至多采纳一个新的方向词；gain 必须一句话。`

const FUSE_JUDGE_SYSTEM_EN = `Decide whether at most one direction label naturally improves a light-app idea.
${IDEA_LIMITS_EN}
Output JSON only: {"fuse":false} or {"fuse":true,"title":"…","goal":"…","gain":"one non-empty sentence why better"}.
If unsure, fuse false. At most one new label; gain must be one sentence.`

function fuseSystem(locale: 'zh-CN' | 'en', mode: 'required' | 'judge'): string {
  if (mode === 'required') {
    return locale === 'en' ? FUSE_REQUIRED_SYSTEM_EN : FUSE_REQUIRED_SYSTEM_ZH
  }
  return locale === 'en' ? FUSE_JUDGE_SYSTEM_EN : FUSE_JUDGE_SYSTEM_ZH
}

function labelsPresent(
  title: string,
  goal: string,
  secondaries: readonly string[],
): boolean {
  const blob = `${title}\n${goal}`
  return secondaries.every((label) => {
    const word = label.trim()
    return word.length > 0 && blob.includes(word)
  })
}

function parseJudgeJson(raw: string): {
  fuse: boolean
  title?: string
  goal?: string
  gain?: string
} | null {
  const text = raw.trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as {
      fuse?: boolean
      title?: string
      goal?: string
      gain?: string
    }
    if (parsed.fuse === false) return { fuse: false }
    if (parsed.fuse !== true) return null
    return {
      fuse: true,
      title: String(parsed.title ?? '').trim(),
      goal: String(parsed.goal ?? '').trim(),
      gain: String(parsed.gain ?? '').trim(),
    }
  } catch {
    return null
  }
}

function countNewSecondariesInText(
  title: string,
  goal: string,
  secondaries: readonly string[],
): string[] {
  const blob = `${title}\n${goal}`
  return secondaries.filter((label) => {
    const word = label.trim()
    return word.length > 0 && blob.includes(word)
  })
}

export async function fuseIdeaDirections(opts: {
  locale: 'zh-CN' | 'en'
  title: string
  goal: string
  secondaries: readonly string[]
  mode: 'required' | 'judge'
  signal?: AbortSignal
  complete?: (opts: {
    messages: { role: 'system' | 'user'; content: string }[]
    signal?: AbortSignal
    temperature?: number
  }) => Promise<string>
}): Promise<
  { ok: true; title: string; goal: string } | { ok: false; reason: 'skip' | 'incomplete' }
> {
  const secondaries = opts.secondaries
    .map((row) => row.trim())
    .filter(Boolean)
  if (opts.mode === 'judge' && !secondaries.length) {
    return { ok: false, reason: 'skip' }
  }
  if (!opts.complete) return { ok: false, reason: 'skip' }

  const userLines =
    opts.locale === 'en'
      ? [
          `Title: ${opts.title.trim()}`,
          `Goal: ${opts.goal.trim()}`,
          secondaries.length
            ? `Direction labels: ${secondaries.join(', ')}`
            : '',
        ]
      : [
          `标题：${opts.title.trim()}`,
          `目标：${opts.goal.trim()}`,
          secondaries.length ? `方向词：${secondaries.join('、')}` : '',
        ]
  const user = userLines.filter(Boolean).join('\n')

  const raw = await opts.complete({
    messages: [
      { role: 'system', content: fuseSystem(opts.locale, opts.mode) },
      { role: 'user', content: user },
    ],
    signal: opts.signal,
    temperature: opts.mode === 'required' ? 0.7 : 0.5,
  })

  if (opts.mode === 'required') {
    let parsed: { title: string; goal: string }
    try {
      parsed = parseIdeaJson(raw)
    } catch {
      return { ok: false, reason: 'incomplete' }
    }
    if (!labelsPresent(parsed.title, parsed.goal, secondaries)) {
      return { ok: false, reason: 'incomplete' }
    }
    return { ok: true, title: parsed.title, goal: parsed.goal }
  }

  const judged = parseJudgeJson(raw)
  if (!judged || judged.fuse === false) {
    return { ok: false, reason: 'skip' }
  }
  const title = judged.title ?? ''
  const goal = judged.goal ?? ''
  const gain = judged.gain ?? ''
  if (!title || !goal || !gain) {
    return { ok: false, reason: 'skip' }
  }
  const already = new Set(
    countNewSecondariesInText(opts.title, opts.goal, secondaries).map((label) =>
      label.toLowerCase(),
    ),
  )
  const kept = countNewSecondariesInText(title, goal, secondaries).filter(
    (label) => !already.has(label.toLowerCase()),
  )
  if (kept.length !== 1) {
    return { ok: false, reason: 'skip' }
  }
  return { ok: true, title, goal }
}