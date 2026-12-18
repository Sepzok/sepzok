import type { ChatToolDef } from '../chatClient.ts'
import { unknownToolMessage } from '../agent/tools/unknownTool.ts'
import { readPointsGate } from '../cloud/pointsGate.ts'
import { listApps } from '../db.ts'
import { formatPointCount } from '../formatPointCount.ts'
import { isHomeCustomizeAvailable } from '../homeCustomize/available.ts'
import { getLocale, t } from '../i18n/runtime.ts'
import { isSettingsPage } from '../settingsNav.ts'
import {
  FINISH_NEXT_STEP_ASK_ZH,
  normalizeFinishNextSteps,
} from '../agent/tools/finishNextSteps.ts'
import {
  parseMutationPlan,
  validateMutationsAgainstApps,
} from '../libraryAssistant/mutations.ts'
import {
  getHostAssistantActions,
  type HostAppSummary,
  type HostNavigateTarget,
} from './actions.ts'
import {
  HOST_CHAT_LEAVING_TOOLS,
  userWantsCreate,
  type HostChatActionRecord,
} from './history.ts'

function settingsNavigateTarget(
  settingsPage: string | undefined,
): HostNavigateTarget | { error: string } {
  const page = settingsPage?.trim() ?? ''
  if (!page) return { kind: 'settings', settingsPage: 'root' }
  if (!isSettingsPage(page)) return { error: `未知设置页：${page}` }
  return { kind: 'settings', settingsPage: page }
}

function runHostAction(fn: () => void): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

const HOST_ASSISTANT_TOOL_DEFS: ChatToolDef[] = [
  {
    type: 'function',
    function: {
      name: 'list_apps',
      description: '列出当前可打开的轻应用（id、名称、描述）。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'open_app',
      description:
        '打开指定轻应用来使用（运行）。要修改应用请用 edit_app。可用 appId，或用 name 在已安装应用中唯一匹配。',
      parameters: {
        type: 'object',
        properties: {
          appId: { type: 'string', description: '应用 id' },
          name: { type: 'string', description: '应用名称（须唯一）' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_app',
      description:
        '进入指定轻应用的修改对话（创作台）。仅在用户明确要修改、调整某个已有应用时使用，不要用于新建应用。当存在上一个应用、但用户请求或建议未明确是改上一个应用还是新建应用时，先向用户询问一次再决定，不要直接挂到上一个应用。可用 appId，或用 name 唯一匹配。用户已经说出要改的内容时，seedDraft 写原话，进入修改对话后自动发送。',
      parameters: {
        type: 'object',
        properties: {
          appId: { type: 'string', description: '应用 id' },
          name: { type: 'string', description: '应用名称（须唯一）' },
          seedDraft: {
            type: 'string',
            description: '用户要改什么。进入修改对话后自动发送',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'organize_apps',
      description:
        '进入首页整理对话（分类、改名、换图标、归档、恢复）。用户想整理或定制首页应用时用它；request 是用户的原话要求。整理对话里会给出可确认的变更。',
      parameters: {
        type: 'object',
        properties: {
          request: { type: 'string', description: '用户想怎么整理，尽量保留原话' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'navigate_host',
      description:
        '在宿主内跳转：home、manage_apps、discover、settings、points_manage、online_account、personalization、create。',
      parameters: {
        type: 'object',
        properties: {
          destination: {
            type: 'string',
            enum: [
              'home',
              'manage_apps',
              'discover',
              'settings',
              'points_manage',
              'online_account',
              'personalization',
              'create',
            ],
          },
          settingsPage: {
            type: 'string',
            description: 'destination 为 settings 时的设置子页 id',
          },
          seedDraft: {
            type: 'string',
            description: 'destination 为 create 时传给创作台的初始描述',
          },
          ideaHandoff: {
            type: 'boolean',
            description:
              '用户还没定要做什么、只要想法时为 true。创作台按 seedDraft 直接出想法卡。需求已经具体时不要传。',
          },
        },
        required: ['destination'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_account_quota',
      description:
        '只读查看当前账号额度摘要。返回 remainingDisplay / lastSpendDisplay（点）与 unitZh；对人只念这两个展示字段加「点」，不要编造存盘原值或万/K/M。无数据时看 hint 指引去设置。',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ask_user',
      description:
        '需要用户做选择或确认后再决定是否跳转/执行时调用（例如拿不准是修改已有应用还是新建一个应用，或用户点名要改的应用不在列表里）。会作为对话里的询问选项展示给用户，不会提前跳转。调用 ask_user 时禁止同轮调用 edit_app / navigate_host / open_app，也不要用 suggest_next_steps 代替询问。',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: '向用户提出的简短中文问题',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: '2–4 个供用户点击选择的选项标签',
          },
        },
        required: ['question', 'options'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'suggest_next_steps',
      description:
        `回复用户之后，给 2–3 条用户点一下就会原样发给你的下一句话（具体、能马上办，每条不超过 ${FINISH_NEXT_STEP_ASK_ZH} 个字，不重复回复正文，不含工具名）。与回复正文写在同一轮；已经跳转离开对话或正在调用 ask_user 询问用户时不要调用。`,
      parameters: {
        type: 'object',
        properties: {
          steps: {
            type: 'array',
            items: { type: 'string' },
            description: `最多 3 条。每条不超过 ${FINISH_NEXT_STEP_ASK_ZH} 个字，是用户会对你说的一句话`,
          },
        },
        required: ['steps'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_app_mutations',
      description:
        '提交轻应用整理变更供用户确认（改名、分类、图标、归档、恢复）。不会直接写入磁盘；确认界面在「管理应用」打开。',
      parameters: {
        type: 'object',
        properties: {
          rationale: { type: 'string', description: '简短中文理由' },
          mutations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                op: {
                  type: 'string',
                  enum: [
                    'set_category',
                    'set_meta',
                    'set_icon',
                    'archive',
                    'restore',
                  ],
                },
                id: { type: 'string' },
                category: { type: 'string' },
                name: { type: 'string' },
                description: {
                  anyOf: [{ type: 'string' }, { type: 'null' }],
                },
                clear: { type: 'boolean' },
                iconId: { type: 'string' },
                color: { type: 'string' },
                background: { type: 'string' },
              },
              required: ['op', 'id'],
            },
          },
        },
        required: ['mutations'],
      },
    },
  },
]

/** The tools that open the home customization conversation. */
const HOME_CUSTOMIZE_TOOLS: ReadonlySet<string> = new Set([
  'organize_apps',
  'propose_app_mutations',
])

const HOME_CUSTOMIZE_UNAVAILABLE = '当前版本没有首页整理对话，请改用手动方式。'

/** The tool list offered to the model: customization tools only where they run. */
export function hostAssistantTools(): ChatToolDef[] {
  const available = isHomeCustomizeAvailable()
  return HOST_ASSISTANT_TOOL_DEFS.filter(
    (def) => available || !HOME_CUSTOMIZE_TOOLS.has(def.function.name),
  )
}

export type ExecutedHostAction = HostChatActionRecord

export type HostAssistantAsk = {
  question: string
  options: string[]
}

export type HostToolResult = {
  content: string
  executed?: ExecutedHostAction
  /** ask_user: structured question with clickable choices rendered on the bubble. */
  ask?: HostAssistantAsk
  /** suggest_next_steps: cleaned follow-ups for the reply bubble. */
  nextSteps?: string[]
  error?: boolean
}

/** Tools whose success leaves the home conversation for another surface. */
export const HOST_ASSISTANT_LEAVING_TOOLS: ReadonlySet<ExecutedHostAction['tool']> =
  new Set<ExecutedHostAction['tool']>(HOST_CHAT_LEAVING_TOOLS)

function listAppsOrError(): { apps: HostAppSummary[] } | { error: string } {
  const actions = getHostAssistantActions()
  if (!actions) {
    return { error: '宿主操作未就绪，请稍后再试或手动点击界面。' }
  }
  return { apps: actions.listApps() }
}

function resolveAppByName(
  name: string,
  apps: HostAppSummary[],
  tool: string,
): { app: HostAppSummary } | { error: string } {
  const nameLower = name.trim().toLowerCase()
  if (!nameLower) return { error: `${tool} 需要 appId 或 name` }
  const hits = apps.filter((a) => a.name.trim().toLowerCase() === nameLower)
  if (hits.length === 0) {
    return { error: `未找到名为「${name.trim()}」的应用，请先 list_apps。` }
  }
  if (hits.length > 1) {
    return {
      error: `名称「${name.trim()}」对应多个应用，请用 appId 打开：${hits.map((h) => h.id).join(', ')}`,
    }
  }
  return { app: hits[0]! }
}

function navigateTargetFromDestination(
  destination: string,
  settingsPage?: string,
  seedDraft?: string,
  ideaHandoff?: boolean,
): HostNavigateTarget | { error: string } {
  switch (destination) {
    case 'home':
      return { kind: 'home' }
    case 'manage_apps':
      return { kind: 'manageApps' }
    case 'discover':
      return { kind: 'discover' }
    case 'settings':
      return settingsNavigateTarget(settingsPage)
    case 'points_manage':
      return { kind: 'settings', settingsPage: 'points-manage' }
    case 'online_account':
      return { kind: 'settings', settingsPage: 'online-account' }
    case 'personalization':
      return { kind: 'settings', settingsPage: 'personalization' }
    case 'create':
      return {
        kind: 'create',
        seedDraft: seedDraft?.trim() || undefined,
        fromHomeChat: true,
        ...(ideaHandoff ? { ideaHandoff: true } : {}),
      }
    default:
      return { error: `未知 destination：${destination}` }
  }
}

const EDIT_EXISTING_CUE_ZH =
  /改|修改|调整|优化|升级|更新|给它|帮它|在它|里面|里加|里做|原有|原来|这个应用|那个应用|刚才那个|上面那个/
const EDIT_EXISTING_CUE_EN =
  /\b(?:edit|modify|update|change|adjust|add to it|in it|for it|existing|this app|that app)\b/i
const EDIT_NAMED_TARGET_ZH =
  /^(?:帮我|请)?(?:修改|编辑|改一下|改一改|改改|改)(?:应用)?[「『"“]?([^，。！？,.!?\s]{2,16})[」』"”]?$/
const GENERIC_EDIT_TARGET_ZH =
  /颜色|字体|字号|大小|样式|布局|界面|页面|文案|文字|标题|按钮|背景|主题|图标|声音|音效|震动|时长|时间|逻辑|功能|问题|一下|这个|那个|刚才|上一个|当前|原来|原有|它|应用/

function editAppMismatchesUserAsk(
  latestUserText: string | undefined,
  appName: string | undefined,
): string | null {
  const ask = latestUserText?.trim() ?? ''
  if (!ask) return null
  const name = appName?.trim() ?? ''
  const targetLabel = name ? `「${name}」` : '已有应用'
  if (name) {
    const flat = ask.replace(/\s+/g, '')
    const named = EDIT_NAMED_TARGET_ZH.exec(flat)
    const target = named?.[1]?.trim() ?? ''
    if (
      target &&
      !GENERIC_EDIT_TARGET_ZH.test(target) &&
      !target.toLowerCase().includes(name.toLowerCase()) &&
      !name.toLowerCase().includes(target.toLowerCase())
    ) {
      return `用户本轮说的是「${ask}」，但命中的是${targetLabel}而不是「${target}」。不要擅自打开${targetLabel}；请调用 ask_user 询问用户是要修改${targetLabel}，还是新建一个「${target}」。`
    }
  }
  if (!userWantsCreate(ask)) return null
  if (name && ask.toLowerCase().includes(name.toLowerCase())) return null
  if (EDIT_EXISTING_CUE_ZH.test(ask.replace(/\s+/g, '')) || EDIT_EXISTING_CUE_EN.test(ask)) {
    return null
  }
  return `用户本轮说的是「${ask}」，未提及${targetLabel}或明确说明要修改已有应用。请调用 ask_user 向用户确认：是要在${targetLabel}里修改，还是新建一个轻应用（navigate_host destination=create）；不要未经确认直接挂到${targetLabel}。`
}

function normalizeAskOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const label = item.trim()
    if (!label || seen.has(label)) continue
    seen.add(label)
    out.push(label)
    if (out.length >= 4) break
  }
  return out
}

export async function executeHostAssistantTool(
  name: string,
  argsJson: string,
  options?: { latestUserText?: string },
): Promise<HostToolResult> {
  let args: Record<string, unknown> = {}
  try {
    args = argsJson ? (JSON.parse(argsJson) as Record<string, unknown>) : {}
  } catch {
    return { content: '工具参数不是合法 JSON', error: true }
  }

  if (name === 'ask_user') {
    const question =
      typeof args.question === 'string' ? args.question.trim() : ''
    const askOptions = normalizeAskOptions(args.options)
    if (!question) {
      return { content: 'ask_user 需要 question', error: true }
    }
    if (askOptions.length < 2) {
      return { content: 'ask_user 需要至少 2 个选项', error: true }
    }
    return {
      content: JSON.stringify({
        ok: true,
        awaitingUserChoice: true,
        options: askOptions.length,
      }),
      ask: { question, options: askOptions },
    }
  }

  if (name === 'suggest_next_steps') {
    const nextSteps = normalizeFinishNextSteps(args.steps, {
      locale: getLocale() === 'en' ? 'en' : 'zh-CN',
    })
    return {
      content: JSON.stringify({ ok: true, shown: nextSteps?.length ?? 0 }),
      nextSteps,
    }
  }

  if (name === 'list_apps') {
    const listed = listAppsOrError()
    if ('error' in listed) return { content: listed.error, error: true }
    return {
      content: JSON.stringify({ apps: listed.apps }),
      executed: { tool: 'list_apps', count: listed.apps.length },
    }
  }

  if (name === 'open_app' || name === 'edit_app') {
    const listed = listAppsOrError()
    if ('error' in listed) return { content: listed.error, error: true }
    const actions = getHostAssistantActions()
    if (!actions) {
      return { content: '宿主操作未就绪，请稍后再试或手动点击界面。', error: true }
    }
    let appId = typeof args.appId === 'string' ? args.appId.trim() : ''
    let matchedName: string | undefined
    if (!appId) {
      const nameArg = typeof args.name === 'string' ? args.name : ''
      const resolved = resolveAppByName(nameArg, listed.apps, name)
      if ('error' in resolved) return { content: resolved.error, error: true }
      appId = resolved.app.id
      matchedName = resolved.app.name
    } else {
      const hit = listed.apps.find((a) => a.id === appId)
      if (!hit) {
        return {
          content: `未找到 id 为 ${appId} 的应用，请先 list_apps。`,
          error: true,
        }
      }
      matchedName = hit.name
    }
    if (name === 'edit_app') {
      const mismatch = editAppMismatchesUserAsk(options?.latestUserText, matchedName)
      if (mismatch) return { content: mismatch, error: true }
    }
    const seedDraft =
      name === 'edit_app' &&
      typeof args.seedDraft === 'string' &&
      args.seedDraft.trim()
        ? args.seedDraft.trim()
        : undefined
    const failed =
      name === 'edit_app'
        ? runHostAction(() => actions.editApp(appId, seedDraft))
        : runHostAction(() => actions.openApp(appId))
    if (failed) return { content: failed, error: true }
    return {
      content: JSON.stringify({ ok: true, appId, name: matchedName ?? null }),
      executed:
        name === 'edit_app'
          ? {
              tool: 'edit_app',
              appId,
              name: matchedName,
              ...(seedDraft ? { seedDraft } : {}),
            }
          : { tool: 'open_app', appId, name: matchedName },
    }
  }

  if (name === 'organize_apps') {
    if (!isHomeCustomizeAvailable()) {
      return { content: HOME_CUSTOMIZE_UNAVAILABLE, error: true }
    }
    const actions = getHostAssistantActions()
    if (!actions) {
      return { content: '宿主操作未就绪，请稍后再试或手动点击界面。', error: true }
    }
    const request =
      typeof args.request === 'string' && args.request.trim()
        ? args.request.trim()
        : t('library.chats.voice.prompt.organize')
    const failed = runHostAction(() => actions.organizeApps(request))
    if (failed) return { content: failed, error: true }
    return {
      content: JSON.stringify({ ok: true, request }),
      executed: { tool: 'organize_apps', request },
    }
  }

  if (name === 'navigate_host') {
    const destination =
      typeof args.destination === 'string' ? args.destination.trim() : ''
    if (!destination) {
      return { content: 'navigate_host 需要 destination', error: true }
    }
    const settingsPage =
      typeof args.settingsPage === 'string' ? args.settingsPage : undefined
    const seedDraft =
      typeof args.seedDraft === 'string' ? args.seedDraft : undefined
    const ideaHandoff = args.ideaHandoff === true
    const target = navigateTargetFromDestination(
      destination,
      settingsPage,
      seedDraft,
      ideaHandoff,
    )
    if ('error' in target) return { content: target.error, error: true }
    const actions = getHostAssistantActions()
    if (!actions) {
      return { content: '宿主操作未就绪，请稍后再试或手动点击界面。', error: true }
    }
    const failed = runHostAction(() => actions.navigate(target))
    if (failed) return { content: failed, error: true }
    return {
      content: JSON.stringify({ ok: true, destination }),
      executed: {
        tool: 'navigate_host',
        destination,
        ...(destination === 'create' && target.kind === 'create' && target.seedDraft
          ? { seedDraft: target.seedDraft }
          : {}),
        ...(destination === 'create' && target.kind === 'create' && target.ideaHandoff
          ? { ideaHandoff: true }
          : {}),
      },
    }
  }

  if (name === 'propose_app_mutations') {
    if (!isHomeCustomizeAvailable()) {
      return { content: HOME_CUSTOMIZE_UNAVAILABLE, error: true }
    }
    let plan
    try {
      plan = parseMutationPlan(args)
    } catch (err) {
      return {
        content: err instanceof Error ? err.message : String(err),
        error: true,
      }
    }
    if (!plan.mutations.length) {
      return { content: 'propose_app_mutations 需要至少一条 mutation', error: true }
    }
    const actions = getHostAssistantActions()
    if (!actions) {
      return { content: '宿主操作未就绪，请稍后再试或手动点击界面。', error: true }
    }
    // Disk is the only truth; confirm validates against the same list.
    const { ok, errors } = validateMutationsAgainstApps(
      plan.mutations,
      await listApps(),
    )
    if (errors.length) {
      return { content: errors.join('；'), error: true }
    }
    const resolved = { mutations: ok, rationale: plan.rationale }
    actions.proposeAppMutations(resolved)
    return {
      content: JSON.stringify({
        ok: true,
        awaitingConfirm: true,
        count: resolved.mutations.length,
        rationale: resolved.rationale || '',
      }),
      executed: {
        tool: 'propose_app_mutations',
        count: resolved.mutations.length,
      },
    }
  }

  if (name === 'get_account_quota') {
    const gate = readPointsGate('chat')
    /** Only display fields — never put stored remaining/lastSpend in tool JSON. */
    const payload: Record<string, unknown> = {
      state: gate.state,
      remainingDisplay:
        gate.remaining == null ? null : formatPointCount(gate.remaining),
      lastSpendDisplay:
        gate.lastSpend == null ? null : formatPointCount(gate.lastSpend),
      unitZh: '点',
      unitEn: 'credits',
      suggestedSettingsPage:
        gate.remaining === null || gate.state === 'loggedOut'
          ? 'points-manage'
          : gate.action === 'getPoints'
            ? 'points-manage'
            : null,
    }
    if (gate.state === 'loggedOut') {
      payload.hint = '未登录随造账号，请在设置 → 账号登录后查看额度。'
    } else if (gate.remaining === null) {
      payload.hint = `额度暂不可用，请打开设置 → ${t('settings.nav.pointsManage')}查看。`
    } else {
      payload.hint =
        '对人说明时只念 remainingDisplay / lastSpendDisplay，单位写「点」；不要用万、K、M，也不要编造其它数字。'
    }
    return {
      content: JSON.stringify(payload),
      executed: { tool: 'get_account_quota' },
    }
  }

  return {
    content: unknownToolMessage(
      name,
      hostAssistantTools().map((tool) => tool.function.name),
    ),
    error: true,
  }
}