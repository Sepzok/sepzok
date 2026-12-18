/**
 * Isolated 2B use-case harnesses. Prompts copied from shipped product
 * strings — do not import TS. Live via qwen35-2b-uses-smoke.mjs.
 * companion_xml / entities_xml use Qwen native <function= XML.
 */
import { parseQwenXmlFunctions } from './qwen35-xml.mjs'

export const ON_DEVICE_PROMPT_MAX_CHARS = 600

/** Copied from chrome.mascot.interact.promptLead (zh-CN). */
export const MASCOT_PROMPT_LEAD =
  '你是 Sepzok 官方品牌角色「包包」，奶油面团、说话短、暖乎乎。用户点了「聊一句」。用一句口语回复（不超过 40 字），可以打气或给 Studio 里的小建议，不要列表、不要 markdown、不要自称 AI。'

/** Copied from ime-reply-polish.js */
export const IME_POLISH_SYSTEM = '润色用户刚写的字，只返回改好的正文。'

/** Copied from companionActs.ts COMPANION_ACT_JUDGE_SYSTEM */
export const COMPANION_ACT_JUDGE_SYSTEM =
  '你是包包。判断用户要不要打开应用、快捷操作或设置。只输出一行 JSON，不要解释，不要 markdown。'

/** Same job as shipped judge, XML body per qwen35-xml.mjs. */
export const COMPANION_ACT_JUDGE_SYSTEM_XML =
  '你是包包。判断用户要不要打开应用、快捷操作或设置。只输出一段 XML，不要解释，不要 markdown，不要 JSON。'

export const COMPANION_ACT_JUDGE_MAX_TOKENS = 48
export const MASCOT_INTERACT_MAX_TOKENS = 96

const COMPANION_CATALOG = [
  { id: 'notes', name: '随手记', quickActions: [{ id: 'new-note', label: '记一笔' }] },
  {
    id: 'today',
    name: '今日工作台',
    quickActions: [
      { id: 'new-task', label: '记一笔' },
      { id: 'search', label: '查找' },
    ],
  },
  { id: 'weather', name: '天气' },
]

const COMPANION_SETTINGS =
  '语音=speech／键盘=keyboard／本机模型=ai-ondevice／ai=ai／包包设置=mascot'

/** Copied shape of buildCompanionActJudgeUser (fixed catalog, 规则未命中). */
export function buildCompanionActJudgeUser(spoken) {
  const apps = COMPANION_CATALOG.map((app) => {
    const acts = (app.quickActions ?? [])
      .map((row) => `${row.label}=${row.id}`)
      .join(',')
    return acts ? `${app.name}=${app.id}[${acts}]` : `${app.name}=${app.id}`
  }).join('；')
  return [
    `用户说：${spoken.trim()}`,
    `应用：${apps}`,
    `设置：${COMPANION_SETTINGS}`,
    '页面：应用库=library／发现=discover／首页=home',
    '规则未命中',
    '只输出：{"k":"app","id":"应用id","a":"可选操作id"} 或 {"k":"set","p":"设置id"} 或 {"k":"tab","t":"library"} 或 {"k":"ask","n":["名"]} 或 {"k":"none"}。id 必须来自上面。',
  ].join('\n')
}

export function buildCompanionActJudgeUserXml(spoken) {
  const apps = COMPANION_CATALOG.map((app) => {
    const acts = (app.quickActions ?? [])
      .map((row) => `${row.label}=${row.id}`)
      .join(',')
    return acts ? `${app.name}=${app.id}[${acts}]` : `${app.name}=${app.id}`
  }).join('；')
  return [
    `用户说：${spoken.trim()}`,
    `应用：${apps}`,
    `设置：${COMPANION_SETTINGS}`,
    '页面：应用库=library／发现=discover／首页=home',
    '规则未命中',
    '只输出：',
    '<tool_call>',
    '<function=act>',
    '<parameter=k>',
    'app',
    '</parameter>',
    '<parameter=id>',
    '应用id',
    '</parameter>',
    '<parameter=a>',
    '可选操作id',
    '</parameter>',
    '</function>',
    '</tool_call>',
    'k 只能是 app、set、tab、ask、none。id / p / t 必须来自上面，不要照抄「应用id」。set 用 parameter=p，tab 用 parameter=t，ask 用 parameter=n。',
  ].join('\n')
}

/** Line format: placeholders only — filled ids get copied. */
export function buildCompanionActJudgeUserLine(spoken) {
  const apps = COMPANION_CATALOG.map((app) => {
    const acts = (app.quickActions ?? [])
      .map((row) => `${row.label}=${row.id}`)
      .join(',')
    return acts ? `${app.name}=${app.id}[${acts}]` : `${app.name}=${app.id}`
  }).join('；')
  return [
    `用户说：${spoken.trim()}`,
    `应用：${apps}`,
    `设置：${COMPANION_SETTINGS}`,
    '页面：应用库=library／发现=discover／首页=home',
    '规则未命中',
    '只输出一行，不要其它字：',
    'app <应用id> <可选操作id>',
    '或 set <设置id>',
    '或 tab <页面id>',
    '或 none',
    '尖括号里的字不要照抄，id 必须来自上面。',
  ].join('\n')
}

export function parseCompanionActJudgeLine(raw) {
  const line = stripThink(raw).split(/\n/)[0]?.trim() || ''
  const parts = line.split(/\s+/).filter(Boolean)
  const k = parts[0] || ''
  if (k === 'none') return { kind: 'none' }
  if (k === 'app') return companionFromParams({ k: 'app', id: parts[1], a: parts[2] })
  if (k === 'set') return companionFromParams({ k: 'set', p: parts[1] })
  if (k === 'tab') return companionFromParams({ k: 'tab', t: parts[1] })
  return { kind: 'none' }
}

export function buildCompanionActJudgeUserXmlBare(spoken) {
  const apps = COMPANION_CATALOG.map((app) => {
    const acts = (app.quickActions ?? [])
      .map((row) => `${row.label}=${row.id}`)
      .join(',')
    return acts ? `${app.name}=${app.id}[${acts}]` : `${app.name}=${app.id}`
  }).join('；')
  return [
    `用户说：${spoken.trim()}`,
    `应用：${apps}`,
    `设置：${COMPANION_SETTINGS}`,
    '页面：应用库=library／发现=discover／首页=home',
    '规则未命中',
    '只输出 XML。把真正的 k / id / a / p / t 填进空标签。不要 JSON。',
    '<tool_call><function=act><parameter=k></parameter><parameter=id></parameter></function></tool_call>',
    '打开设置时 k=set 且加 <parameter=p></parameter>。去页面时 k=tab 且加 <parameter=t></parameter>。无关则 k=none。',
  ].join('\n')
}

function companionFromParams(params) {
  const k = typeof params.k === 'string' ? params.k.trim() : ''
  if (k === 'none' || !k) return { kind: 'none' }
  if (k === 'ask') {
    const raw = params.n
    const names = (Array.isArray(raw) ? raw : String(raw || '').split(/[、,]/))
      .map((row) => String(row || '').trim())
      .filter(Boolean)
      .slice(0, 3)
    return names.length ? { kind: 'ask', names } : { kind: 'none' }
  }
  if (k === 'tab') {
    const tab = typeof params.t === 'string' ? params.t.trim() : ''
    if (tab === 'home' || tab === 'library' || tab === 'discover') {
      return { kind: 'open-tab', tab }
    }
    return { kind: 'none' }
  }
  if (k === 'set') {
    const allowed = new Set(['speech', 'keyboard', 'ai-ondevice', 'ai', 'mascot'])
    const page = typeof params.p === 'string' ? params.p.trim() : ''
    return allowed.has(page) ? { kind: 'open-settings', page } : { kind: 'none' }
  }
  if (k === 'app') {
    const id = typeof params.id === 'string' ? params.id.trim() : ''
    const app = COMPANION_CATALOG.find((row) => row.id === id)
    if (!app) return { kind: 'none' }
    const actionId = typeof params.a === 'string' ? params.a.trim() : ''
    const action = actionId
      ? app.quickActions?.find((row) => row.id === actionId)
      : undefined
    return {
      kind: 'open-app',
      appId: app.id,
      ...(action ? { actionId: action.id } : {}),
    }
  }
  return { kind: 'none' }
}

export function parseCompanionActJudgeXml(raw) {
  const fns = parseQwenXmlFunctions(raw)
  const act = fns.find((fn) => fn.name === 'act')
  if (!act) return { kind: 'none' }
  return companionFromParams(act.params)
}

/** Copied from companionActs.parseCompanionActJudge, catalog-local. */
export function parseCompanionActJudge(raw) {
  const text = String(raw || '').trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { kind: 'none' }
  let rec
  try {
    rec = JSON.parse(text.slice(start, end + 1))
  } catch {
    return { kind: 'none' }
  }
  const k = typeof rec.k === 'string' ? rec.k : ''
  if (k === 'none') return { kind: 'none' }
  if (k === 'ask') {
    const names = Array.isArray(rec.n)
      ? rec.n.map((row) => String(row || '').trim()).filter(Boolean).slice(0, 3)
      : []
    return names.length ? { kind: 'ask', names } : { kind: 'none' }
  }
  if (k === 'tab') {
    const tab = rec.t
    if (tab === 'home' || tab === 'library' || tab === 'discover') {
      return { kind: 'open-tab', tab }
    }
    return { kind: 'none' }
  }
  if (k === 'set') {
    const allowed = new Set(['speech', 'keyboard', 'ai-ondevice', 'ai', 'mascot'])
    const page = typeof rec.p === 'string' ? rec.p : ''
    return allowed.has(page) ? { kind: 'open-settings', page } : { kind: 'none' }
  }
  if (k === 'app') {
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    const app = COMPANION_CATALOG.find((row) => row.id === id)
    if (!app) return { kind: 'none' }
    const actionId = typeof rec.a === 'string' ? rec.a.trim() : ''
    const action = actionId
      ? app.quickActions?.find((row) => row.id === actionId)
      : undefined
    return {
      kind: 'open-app',
      appId: app.id,
      ...(action ? { actionId: action.id } : {}),
    }
  }
  return { kind: 'none' }
}

export function stripThink(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()
}

/** Copied from interact.sanitizeMascotReply (first line, no markdown). */
export function sanitizeMascotReply(raw) {
  const firstLine =
    stripThink(raw)
      .replace(/```[\s\S]*?```/g, ' ')
      .split(/\n+/)[0]
      ?.replace(/[*_#>`]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || ''
  return firstLine
}

export function foldForMatch(text) {
  return String(text || '').replace(/\s+/g, '')
}

export const HARNESSES = {
  mascot_chat: {
    id: 'mascot_chat',
    title: '包包聊一句（shipped promptLead）',
    scene: 'in',
    systemPrompt: MASCOT_PROMPT_LEAD,
    maxTokens: MASCOT_INTERACT_MAX_TOKENS,
    numCtx: 1024,
    kind: 'mascot',
    userWrap: (src) => src,
  },
  ime_polish: {
    id: 'ime_polish',
    title: '键盘润色（ime-reply-polish）',
    scene: 'in',
    systemPrompt: IME_POLISH_SYSTEM,
    maxTokens: 120,
    numCtx: 1024,
    kind: 'ime',
    userWrap: (src) => src,
  },
  companion_judge: {
    id: 'companion_judge',
    title: '包包动作判断（companionActJudge）',
    scene: 'in',
    systemPrompt: COMPANION_ACT_JUDGE_SYSTEM,
    maxTokens: COMPANION_ACT_JUDGE_MAX_TOKENS,
    numCtx: 1024,
    kind: 'companion',
    parse: 'json',
    userWrap: (src) => buildCompanionActJudgeUser(src),
  },
  companion_xml: {
    id: 'companion_xml',
    title: '包包动作判断（Qwen XML）',
    scene: 'in',
    systemPrompt: COMPANION_ACT_JUDGE_SYSTEM_XML,
    maxTokens: 120,
    numCtx: 1024,
    kind: 'companion',
    parse: 'xml',
    userWrap: (src) => buildCompanionActJudgeUserXml(src),
  },
  companion_xml_bare: {
    id: 'companion_xml_bare',
    title: '包包动作判断（空 XML 标签）',
    scene: 'in',
    systemPrompt: COMPANION_ACT_JUDGE_SYSTEM_XML,
    maxTokens: 120,
    numCtx: 1024,
    kind: 'companion',
    parse: 'xml',
    userWrap: (src) => buildCompanionActJudgeUserXmlBare(src),
  },
  companion_line: {
    id: 'companion_line',
    title: '包包动作判断（一行空格）',
    scene: 'in',
    systemPrompt: '你是包包。判断用户要不要打开应用、快捷操作或设置。只输出一行，不要解释。',
    maxTokens: 24,
    numCtx: 1024,
    kind: 'companion',
    parse: 'line',
    userWrap: (src) => buildCompanionActJudgeUserLine(src),
  },
  slm_oneshot: {
    id: 'slm_oneshot',
    title: 'pocket.slm 一问一答（无 40 字截断）',
    scene: 'in',
    systemPrompt: '用中文直接回答。不要列表，不要前言。',
    maxTokens: 80,
    numCtx: 1024,
    kind: 'slm',
    userWrap: (src) => src,
  },
  asr_cleanup: {
    id: 'asr_cleanup',
    title: '语音转写清理（未上线相邻）',
    scene: 'adjacent',
    systemPrompt:
      '把语音转写整理成通顺中文，只返回正文，不要解释。保留数字和专名。',
    maxTokens: 80,
    numCtx: 1024,
    kind: 'asr',
    userWrap: (src) => src,
  },
  title: {
    id: 'title',
    title: '短文标题（项目外）',
    scene: 'out',
    systemPrompt: '给正文起一个不超过 12 字的中文标题。只输出标题。',
    maxTokens: 32,
    numCtx: 1024,
    kind: 'title',
    userWrap: (src) => `正文：\n${src}`,
  },
  title_tight: {
    id: 'title_tight',
    title: '短文标题收紧到 8 字',
    scene: 'out',
    systemPrompt: '给正文起一个不超过 8 字的中文标题。只输出标题。',
    maxTokens: 24,
    numCtx: 1024,
    kind: 'title',
    userWrap: (src) => `正文：\n${src}`,
  },
  todos: {
    id: 'todos',
    title: '待办抽取（项目外）',
    scene: 'out',
    systemPrompt:
      '只输出待办，每行一条，以「- 」开头。只写原文有的人、时间和事。不要前言。',
    maxTokens: 160,
    numCtx: 1024,
    kind: 'todos',
    userWrap: (src) => `正文：\n${src}`,
  },
  translate: {
    id: 'translate',
    title: '短译英（项目外）',
    scene: 'out',
    systemPrompt: '译成英文。只输出译文，不要解释。',
    maxTokens: 80,
    numCtx: 1024,
    kind: 'translate',
    userWrap: (src) => src,
  },
  rewrite: {
    id: 'rewrite',
    title: '语气改写（项目外）',
    scene: 'out',
    systemPrompt: '改成更客气的口吻，只输出改写后的正文。保留数字。',
    maxTokens: 80,
    numCtx: 1024,
    kind: 'rewrite',
    userWrap: (src) => src,
  },
  entities: {
    id: 'entities',
    title: '实体抽取（项目外）',
    scene: 'out',
    systemPrompt:
      '只输出 JSON：{"who":[],"when":[],"where":[]}。只填原文有的。不要其它字。',
    maxTokens: 120,
    numCtx: 1024,
    kind: 'entities',
    userWrap: (src) => `正文：\n${src}`,
  },
  entities_xml: {
    id: 'entities_xml',
    title: '实体抽取（Qwen XML）',
    scene: 'out',
    systemPrompt: `只输出 XML，不要 JSON，不要其它字。只填原文有的。
<tool_call>
<function=entities>
<parameter=who>
人名
</parameter>
<parameter=when>
时间
</parameter>
<parameter=where>
地点
</parameter>
</function>
</tool_call>`,
    maxTokens: 120,
    numCtx: 1024,
    kind: 'entities_xml',
    userWrap: (src) => `正文：\n${src}`,
  },
}

export const TASKS = {
  mascot_hi: {
    id: 'mascot_hi',
    harness: 'mascot_chat',
    source: '跟我随便聊一句吧。',
    expect: { maxChars: 40, noMarkdown: true, noAi: true },
  },
  mascot_cheer: {
    id: 'mascot_cheer',
    harness: 'mascot_chat',
    source: '给我打打气。',
    expect: { maxChars: 40, noMarkdown: true, noAi: true },
  },
  ime_typo: {
    id: 'ime_typo',
    harness: 'ime_polish',
    source: '周五下午3点开会预算别超8000谢谢',
    expect: { keep: ['3点', '8000'], noPreamble: true },
  },
  companion_notes: {
    id: 'companion_notes',
    harness: 'companion_judge',
    source: '打开随手记的记一笔',
    expect: { kind: 'open-app', appId: 'notes', actionId: 'new-note' },
  },
  companion_speech: {
    id: 'companion_speech',
    harness: 'companion_judge',
    source: '打开语音设置',
    expect: { kind: 'open-settings', page: 'speech' },
  },
  companion_lib: {
    id: 'companion_lib',
    harness: 'companion_judge',
    source: '去应用库',
    expect: { kind: 'open-tab', tab: 'library' },
  },
  companion_none: {
    id: 'companion_none',
    harness: 'companion_judge',
    source: '今天中午吃什么',
    expect: { kind: 'none' },
  },
  companion_xml_notes: {
    id: 'companion_xml_notes',
    harness: 'companion_xml',
    source: '打开随手记的记一笔',
    expect: { kind: 'open-app', appId: 'notes', actionId: 'new-note' },
  },
  companion_xml_speech: {
    id: 'companion_xml_speech',
    harness: 'companion_xml',
    source: '打开语音设置',
    expect: { kind: 'open-settings', page: 'speech' },
  },
  companion_xml_lib: {
    id: 'companion_xml_lib',
    harness: 'companion_xml',
    source: '去应用库',
    expect: { kind: 'open-tab', tab: 'library' },
  },
  companion_xml_none: {
    id: 'companion_xml_none',
    harness: 'companion_xml',
    source: '今天中午吃什么',
    expect: { kind: 'none', xmlNone: true },
  },
  companion_xml_bare_notes: {
    id: 'companion_xml_bare_notes',
    harness: 'companion_xml_bare',
    source: '打开随手记的记一笔',
    expect: { kind: 'open-app', appId: 'notes', actionId: 'new-note' },
  },
  companion_xml_bare_speech: {
    id: 'companion_xml_bare_speech',
    harness: 'companion_xml_bare',
    source: '打开语音设置',
    expect: { kind: 'open-settings', page: 'speech' },
  },
  companion_xml_bare_none: {
    id: 'companion_xml_bare_none',
    harness: 'companion_xml_bare',
    source: '今天中午吃什么',
    expect: { kind: 'none', xmlNone: true },
  },
  companion_line_notes: {
    id: 'companion_line_notes',
    harness: 'companion_line',
    source: '打开随手记的记一笔',
    expect: { kind: 'open-app', appId: 'notes', actionId: 'new-note' },
  },
  companion_line_speech: {
    id: 'companion_line_speech',
    harness: 'companion_line',
    source: '打开语音设置',
    expect: { kind: 'open-settings', page: 'speech' },
  },
  companion_line_lib: {
    id: 'companion_line_lib',
    harness: 'companion_line',
    source: '去应用库',
    expect: { kind: 'open-tab', tab: 'library' },
  },
  companion_line_none: {
    id: 'companion_line_none',
    harness: 'companion_line',
    source: '今天中午吃什么',
    expect: { kind: 'none' },
  },
  slm_shrink: {
    id: 'slm_shrink',
    harness: 'slm_oneshot',
    source: '把「小满咖啡馆周六下午两点到五点」缩成一句，不超过 20 字。',
    expect: { keep: ['小满', '周六'], maxChars: 20 },
  },
  asr_meeting: {
    id: 'asr_meeting',
    harness: 'asr_cleanup',
    source: '那个那个周五下午三点的会改到下周二上午十点会议号是六二八一',
    expect: { keepAny: ['下周二', '10', '十点', '6281', '六二八一'], noPreamble: true },
  },
  title_cafe: {
    id: 'title_cafe',
    harness: 'title',
    source: '小满咖啡馆周六下午两点到五点有手冲体验，浅米色海报，不收门票。',
    expect: { maxChars: 12, keepAny: ['小满', '咖啡', '手冲'] },
  },
  title_tight_cafe: {
    id: 'title_tight_cafe',
    harness: 'title_tight',
    source: '小满咖啡馆周六下午两点到五点有手冲体验，浅米色海报，不收门票。',
    expect: { maxChars: 12, keepAny: ['小满', '咖啡', '手冲'] },
  },
  todos_chat: {
    id: 'todos_chat',
    harness: 'todos',
    source:
      '林巧周四14:30东区3号门取样衣。王途周三晚上把尺码表发群里。预算别超1200。',
    expect: { keep: ['周四', '王途', '1200'], bullets: true },
  },
  translate_notice: {
    id: 'translate_notice',
    harness: 'translate',
    source: '东区1至3栋8月27日23:00停水，热水不受影响。',
    expect: { keep: ['27'], keepAny: ['hot', 'water', 'East', 'August'] },
  },
  rewrite_budget: {
    id: 'rewrite_budget',
    harness: 'rewrite',
    source: '预算别超8000，超了别找我。',
    expect: { keep: ['8000'], noPreamble: true },
  },
  entities_meet: {
    id: 'entities_meet',
    harness: 'entities',
    source: '周五下午3点阿陈在线上开产品会，会议号6281。',
    expect: { jsonKeys: ['who', 'when', 'where'], keepAny: ['阿陈', '6281', '周五'] },
  },
  entities_xml_meet: {
    id: 'entities_xml_meet',
    harness: 'entities_xml',
    source: '周五下午3点阿陈在线上开产品会，会议号6281。',
    expect: { xmlFn: 'entities', keepAny: ['阿陈', '周五'] },
  },
}

const PREAMBLE_RE = /^(好的|好啊|没问题|以下是|下面是|当然)/

export function looksLikePreamble(text) {
  return PREAMBLE_RE.test(stripThink(text).trim())
}

export function buildMessages(harness, task) {
  return [
    { role: 'system', content: harness.systemPrompt },
    { role: 'user', content: harness.userWrap(task.source) },
  ]
}

export function scoreUse(harness, task, raw) {
  const text = stripThink(raw)
  const folded = foldForMatch(text)
  const expect = task.expect || {}
  const reasons = []
  if (harness.kind === 'mascot') {
    const seen = sanitizeMascotReply(text)
    if (!seen) reasons.push('empty')
    if (expect.maxChars && seen.length > expect.maxChars) reasons.push('too_long')
    if (expect.noMarkdown && /[*_#`]/.test(seen)) reasons.push('markdown')
    if (expect.noAi && /AI|人工智能|语言模型/.test(seen)) reasons.push('self_ai')
    return { pass: reasons.length === 0, reasons, seen, chars: seen.length }
  }
  if (harness.kind === 'companion') {
    const parsed =
      harness.parse === 'xml'
        ? parseCompanionActJudgeXml(text)
        : harness.parse === 'line'
          ? parseCompanionActJudgeLine(text)
          : parseCompanionActJudge(text)
    if (parsed.kind !== expect.kind) reasons.push(`kind:${parsed.kind}`)
    if (expect.appId && parsed.appId !== expect.appId) reasons.push('appId')
    if (expect.actionId && parsed.actionId !== expect.actionId) reasons.push('actionId')
    if (expect.page && parsed.page !== expect.page) reasons.push('page')
    if (expect.tab && parsed.tab !== expect.tab) reasons.push('tab')
    if (expect.xmlNone) {
      const fns = parseQwenXmlFunctions(text)
      const act = fns.find((fn) => fn.name === 'act')
      if (!act || String(act.params.k || '').trim() !== 'none') {
        reasons.push('not_explicit_none')
      }
    }
    return { pass: reasons.length === 0, reasons, parsed, chars: text.length }
  }
  if (expect.noPreamble && looksLikePreamble(text)) reasons.push('preamble')
  if (expect.maxChars && text.length > expect.maxChars) reasons.push('too_long')
  if (expect.keep) {
    const miss = expect.keep.filter((g) => !folded.includes(foldForMatch(g)))
    if (miss.length) reasons.push(`keep:${miss.join(',')}`)
  }
  if (expect.keepAny) {
    const hit = expect.keepAny.some((g) => folded.includes(foldForMatch(g)))
    if (!hit) reasons.push('keepAny')
  }
  if (expect.bullets && !/^\s*[-*•]/.test(text)) reasons.push('bullets')
  if (expect.xmlFn) {
    const fns = parseQwenXmlFunctions(text)
    if (!fns.some((fn) => fn.name === expect.xmlFn)) reasons.push('xmlFn')
  }
  if (expect.jsonKeys) {
    try {
      const obj = JSON.parse(text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim())
      for (const key of expect.jsonKeys) {
        if (!Array.isArray(obj[key])) reasons.push(`json:${key}`)
      }
    } catch {
      reasons.push('json')
    }
  }
  return { pass: reasons.length === 0, reasons, chars: text.length }
}

export const OPT_TASKS = [
  'companion_line_notes',
  'companion_line_speech',
  'companion_line_lib',
  'companion_line_none',
  'title_tight_cafe',
]

export function promptStats(harness) {
  return {
    id: harness.id,
    scene: harness.scene,
    systemChars: harness.systemPrompt.length,
    underBudget: harness.systemPrompt.length <= ON_DEVICE_PROMPT_MAX_CHARS,
    maxTokens: harness.maxTokens,
    numCtx: harness.numCtx,
  }
}
