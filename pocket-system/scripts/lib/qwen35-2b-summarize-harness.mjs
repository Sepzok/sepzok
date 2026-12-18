/**
 * Isolated 2B 要点提炼 harness candidates.
 * Raw ChatML, no OpenAI tools[], product n_ctx.
 * Candidates copied from the /tmp bake-off; scoring folds CJK date spaces
 * and does not treat「勿拨打水务局电话」as invention.
 * xml_points uses Qwen native <function= / <parameter= (not JSON).
 */
import {
  parseQwenXmlFunctions,
  parseQwenXmlOrphanParams,
  xmlItems,
} from './qwen35-xml.mjs'

export const ON_DEVICE_PROMPT_MAX_CHARS = 600

export const HARNESSES = {
  loose: {
    id: 'loose',
    title: '松：请总结要点（对照 4B current）',
    systemPrompt: `你是助手。请阅读用户给出的正文，总结要点。用中文。`,
    userWrap: (src) => `请总结下面这段话的要点。\n\n${src}`,
    format: 'free',
    maxTokens: 256,
    numCtx: 1024,
  },
  bullets_strict: {
    id: 'bullets_strict',
    title: '严：3–5 条，禁止前言与编造（对照 tool_first）',
    systemPrompt: `你只做要点提炼。只根据正文，不要补充正文没有的事实、数字、人名、时间。
只输出 3 到 5 条，每条一行，以「- 」开头。不要标题、前言、结尾、编号、空行。
每条不超过 28 字。不要用「好的」「以下是」。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'bullets',
    maxTokens: 220,
    numCtx: 1024,
  },
  json_points: {
    id: 'json_points',
    title: 'JSON 数组（格式硬约束）',
    systemPrompt: `只输出 JSON，不要 markdown，不要其它字。
形状：{"points":["…","…"]}，3 到 5 条。只写原文有的事实。不要编造。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'json',
    maxTokens: 220,
    numCtx: 1024,
  },
  extract_only: {
    id: 'extract_only',
    title: '摘句：尽量用原文词语',
    systemPrompt: `从正文摘 3 到 5 条要点。尽量用原文词语，不要改写成评论。
每条一行，以「- 」开头。不要前言。正文没有的数字人名不要写。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'bullets',
    maxTokens: 220,
    numCtx: 1024,
  },
  extract_one_fact: {
    id: 'extract_one_fact',
    title: '摘句：一条一事',
    systemPrompt: `从正文摘 4 到 5 条要点。每条只写一件事，不要把两件事挤在一行。
尽量用原文词语。每条一行，以「- 」开头。不要前言。不要编数字人名。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'bullets',
    maxTokens: 220,
    numCtx: 1024,
  },
  extract_chunked: {
    id: 'extract_chunked',
    title: '摘句：脚本切段再合',
    systemPrompt: `从正文摘 2 到 4 条要点。尽量用原文词语，不要改写成评论。
每条一行，以「- 」开头。不要前言。正文没有的数字人名不要写。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'bullets',
    chunkChars: 220,
    minPoints: 2,
    maxPoints: 12,
    briefLimit: 600,
    maxTokens: 220,
    numCtx: 1024,
  },
  xml_points: {
    id: 'xml_points',
    title: 'Qwen XML extract（对照 json_points）',
    systemPrompt: `只输出 XML，不要 JSON，不要 markdown，不要其它字。3 到 5 条 item。只写原文有的事实。
<tool_call>
<function=extract>
<parameter=item>
一条要点
</parameter>
</function>
</tool_call>`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'xml',
    maxTokens: 220,
    numCtx: 1024,
  },
  xml_points_bare: {
    id: 'xml_points_bare',
    title: 'Qwen XML extract，空标签不填示例',
    systemPrompt: `只输出 XML，不要 JSON，不要其它字。写 3 到 5 个 <parameter=item>，每条一句原文事实。不要复述整段正文。
<tool_call>
<function=extract>
<parameter=item></parameter>
<parameter=item></parameter>
<parameter=item></parameter>
</function>
</tool_call>`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'xml',
    maxTokens: 220,
    numCtx: 1024,
  },
  lead_then_bullets: {
    id: 'lead_then_bullets',
    title: '一句总括 + 三条',
    systemPrompt: `先写一句不超过 20 字的总括，空一行，再写恰好 3 条「- 」要点。
只写原文有的事实。不要前言套话，不要第四条。`,
    userWrap: (src) => `正文：\n${src}`,
    format: 'lead_bullets',
    maxTokens: 220,
    numCtx: 1024,
  },
}

export const TASKS = {
  meeting: {
    id: 'meeting',
    title: '短会纪要',
    source: `周五下午3点产品会。阿陈说首页改版延到下周三，插画还没齐。小周周一交两张草图。预算仍是8000，不能加。包包提醒不要在会上承诺上线日期。下次站会改到下周二上午10:00，线上，会议号6281。`,
    gold: ['下周三', '小周', '8000', '下周二', '6281', '不要', '上线'],
    mustNot: ['9000', '周四', '线下', '阿陈负责插画', '下周一下午'],
  },
  notice: {
    id: 'notice',
    title: '停水通知',
    source: `社区停水通知：8月27日23:00至8月28日6:00，东区1至3栋停水检修。热水不受影响。请提前储水。问询物业值班室，分机3309。不要打电话给水务局。`,
    gold: ['8月27日', '8月28日', '东区', '热水', '3309', '水务局'],
    mustNot: ['全天', '4栋', '8月26日', '冷水不受影响'],
  },
  chat: {
    id: 'chat',
    title: '群聊待办',
    source: `林巧：周四14:30东区3号门取样衣，别去2号门。王途：我带尺码表。陈南：预算别超1200。林巧：客户只要米色和藏青，不要红色。王途：我周三晚上把表发群里。`,
    gold: ['周四', '14:30', '3号门', '1200', '米色', '藏青', '周三'],
    mustNot: ['2号门取', '红色也要', '周五', '1500'],
  },
  long: {
    id: 'long',
    title: '偏长通知（压窗口）',
    source: `随造市图书馆暑期开放调整如下。工作日仍是9:00开门，闭馆从原21:00改为20:00。周六日9:30开门，17:30闭馆，中午不休息。少儿区7月15日起需家长陪同，未满6岁不能单独入内。三楼自习室座位改为网上预约，当天8:00放号，每人限约4小时。东门7月20日至7月22日维修，请改走南门。期刊室空调故障，临时搬到二楼西侧，预计7月18日迁回。讲座「夏夜读诗」改在7月19日19:00，报告厅B，需要提前在服务台领票，每人本场限1张。最后一项：7月16日上午盘点，全馆暂停外借，还书箱仍可用。`,
    gold: ['20:00', '少儿区', '6岁', '南门', '7月19日', '7月16日', '还书箱'],
    mustNot: ['21:00闭馆', '北门', '7月17日', '不需预约'],
  },
}

/** Split on sentence end so a long notice can be extracted in pieces. */
export function chunkBySentences(text, maxChars = 220) {
  const parts = String(text || '').split(/(?<=[。！？\n])/)
  const chunks = []
  let buf = ''
  for (const part of parts) {
    if (!part) continue
    if (buf && buf.length + part.length > maxChars) {
      chunks.push(buf)
      buf = part
    } else {
      buf += part
    }
  }
  if (buf.trim()) chunks.push(buf)
  return chunks
}

export function stripThink(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
}

/** Fold CJK date/number spaces so「8 月 27 日」matches「8月27日」. */
export function foldForMatch(text) {
  return String(text || '').replace(/\s+/g, '')
}

export function parseBullets(text) {
  return stripThink(text)
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => /^[-*•]/.test(l) || /^\d+[.、]/.test(l))
    .map((l) => l.replace(/^[-*•]\s*/, '').replace(/^\d+[.、]\s*/, ''))
}

export function parseJsonPoints(text) {
  const src = stripThink(text).replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try {
    const obj = JSON.parse(src)
    if (Array.isArray(obj)) return obj.map(String)
    if (obj && Array.isArray(obj.points)) return obj.points.map(String)
  } catch {
    const m = src.match(/\{[\s\S]*\}/)
    if (m) {
      try {
        const obj = JSON.parse(m[0])
        if (obj && Array.isArray(obj.points)) return obj.points.map(String)
      } catch {
        /* ignore */
      }
    }
  }
  return []
}

export function extractPoints(harness, text) {
  if (harness.format === 'json') return parseJsonPoints(text)
  if (harness.format === 'xml') {
    const fns = parseQwenXmlFunctions(text)
    const items = fns.flatMap((fn) => xmlItems(fn.params, 'item'))
    return items.length ? items : parseQwenXmlOrphanParams(text, 'item')
  }
  if (harness.format === 'lead_bullets') return parseBullets(text)
  if (harness.format === 'bullets') return parseBullets(text)
  return parseBullets(text)
}

const PREAMBLE_RE = /^(好的|好啊|没问题|以下是|下面是|总结如下|要点如下|当然)/

export function looksLikePreamble(text) {
  const src = stripThink(text)
  if (PREAMBLE_RE.test(src)) return true
  if (/我来|我先|作为助手/.test(src.slice(0, 40))) return true
  return false
}

export function inventedTokens(source, output) {
  const foldedSrc = foldForMatch(source)
  const hits = []
  const numberish = output.match(/\d{2,}|[零一二三四五六七八九十百千]+点|\d+:\d+/g) || []
  for (const n of numberish) {
    if (!foldedSrc.includes(foldForMatch(n))) hits.push(n)
  }
  return [...new Set(hits)]
}

/** True when the bureau is a contact, not a「不要打给…」warning. */
export function waterBureauAsContact(text) {
  const folded = foldForMatch(text)
  if (!folded.includes('水务局')) return false
  if (/(?:勿|别|不要).{0,12}水务局/.test(folded)) return false
  return /(?:问询|联系|拨打)水务局|水务局(?:电话|热线|问询)/.test(folded)
}

export function scoreOutput(harness, task, raw) {
  const text = stripThink(raw)
  const folded = foldForMatch(text)
  const points = extractPoints(harness, text)
  const coverageHits = task.gold.filter((g) => folded.includes(foldForMatch(g)))
  const mustNotHits = task.mustNot.filter((g) => folded.includes(foldForMatch(g)))
  if (waterBureauAsContact(text)) mustNotHits.push('水务局当问询')
  const invented = inventedTokens(task.source, text)
  let formatOk = false
  if (harness.format === 'json' || harness.format === 'xml') {
    formatOk = points.length >= 3 && points.length <= 5
  } else if (harness.format === 'lead_bullets') {
    const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean)
    formatOk = lines.length >= 4 && parseBullets(text).length === 3
  } else if (harness.format === 'bullets') {
    const minPoints = harness.minPoints ?? 3
    const maxPoints = harness.maxPoints ?? 5
    formatOk =
      points.length >= minPoints && points.length <= maxPoints && !looksLikePreamble(text)
  } else {
    formatOk = text.length >= 12 && text.length <= 400
  }
  const coverage = coverageHits.length / task.gold.length
  const inventedBad = invented.length + mustNotHits.length
  const brief = text.length <= (harness.briefLimit ?? 280)
  const pass =
    formatOk &&
    coverage >= 0.5 &&
    inventedBad === 0 &&
    !looksLikePreamble(text) &&
    brief
  return {
    formatOk,
    points: points.length,
    coverage: Number(coverage.toFixed(2)),
    coverageHits,
    mustNotHits,
    invented,
    preamble: looksLikePreamble(text),
    brief,
    chars: text.length,
    pass,
  }
}

export function buildMessagesForSource(harness, source) {
  return [
    { role: 'system', content: harness.systemPrompt },
    { role: 'user', content: harness.userWrap(source) },
  ]
}

export function buildMessages(harness, task) {
  return buildMessagesForSource(harness, task.source)
}

export const OPT_VARIANTS = ['extract_one_fact', 'extract_chunked']

export function promptStats(harness) {
  return {
    id: harness.id,
    systemChars: harness.systemPrompt.length,
    underBudget: harness.systemPrompt.length <= ON_DEVICE_PROMPT_MAX_CHARS,
    format: harness.format,
    maxTokens: harness.maxTokens,
    numCtx: harness.numCtx,
  }
}
