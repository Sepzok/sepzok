/**
 * 首页对话空态的引导：按用户当下的真实情景选问法，而不是给所有人同一排按钮。
 *
 * - none：没有可用的对话路线，输入已禁用，引导交给底部的登录 / 下载提示。
 * - ondevice：本机对话只能文字回答，不能跳转或操作，所以只给「怎么做」类问法；
 *   答案都在精简须知里（创建、管理应用、额度）。
 * - official：助手能执行；没有应用的新用户先帮他想清楚做什么，已有应用再给修改、整理。
 */
import type { PointsGateState } from '../cloud/pointsGate.ts'
import type { VoiceChatRoute } from './routeMatrix.ts'

/** 空态最多几条，再多就成了没人读的菜单。 */
export const HOME_GUIDANCE_MAX_PROMPTS = 4

/** 首页对话输入框上默认可见的建议问法条数；其余通过「更多」展开。 */
export const HOME_VOICE_GUIDANCE_CHIP_VISIBLE = 2

/** 整理应用要有几个应用才有意义（默认值，少于它不提供「整理」问法）。 */
export const HOME_GUIDANCE_ORGANIZE_MIN_APPS = 3

/** 问法 id → 文案键。键写成字面量，未使用键检查才看得见。 */
const PROMPT_KEYS = {
  editLastApp: 'library.chats.voice.prompt.editLastApp',
  organize: 'library.chats.voice.prompt.organize',
  moreIdeas: 'library.chats.voice.prompt.moreIdeas',
  discover: 'library.chats.voice.prompt.discover',
  capabilities: 'library.chats.voice.prompt.capabilities',
  createExample: 'library.chats.voice.prompt.createExample',
  quota: 'library.chats.voice.prompt.quota',
  howCreate: 'library.chats.voice.prompt.howCreate',
  howManage: 'library.chats.voice.prompt.howManage',
  quotaOut: 'library.chats.voice.prompt.quotaOut',
} as const

export type HomeGuidancePromptId = keyof typeof PROMPT_KEYS

/** 只有这几条文字问法适合本机对话（精简须知里有答案）。 */
export const HOME_GUIDANCE_ONDEVICE_PROMPT_IDS = [
  'howCreate',
  'howManage',
  'quotaOut',
] as const satisfies readonly HomeGuidancePromptId[]

export type HomeGuidancePrompt = {
  id: HomeGuidancePromptId
  labelKey: (typeof PROMPT_KEYS)[HomeGuidancePromptId]
  /** 有值时作为文案插值（也是发出的正文）。 */
  labelParams?: { name: string }
  /**
   * 目标已知的问法：直接执行宿主动作进入对应对话（与助手工具同一入口），
   * 不交给模型挑工具。没有 action 的问法作为一句话发给助手。
   */
  action?:
    | { tool: 'edit_app'; appId: string }
    | { tool: 'organize_apps' }
    | { tool: 'navigate_host'; destination: 'create'; ideaHandoff?: boolean }
}

export type HomeGuidance = {
  greetingKey:
    | 'library.chats.voice.greeting'
    | 'library.chats.voice.greeting.ondevice'
    | null
  prompts: HomeGuidancePrompt[]
}

export type HomeGuidanceInput = {
  route: VoiceChatRoute
  gateState: PointsGateState
  /** 首页上能看到的应用个数（与助手 list_apps 同一口径）。 */
  launcherAppCount: number
  /** 这个渠道有首页整理对话（`isHomeCustomizeAvailable`）；没有就不提整理。 */
  organizeAvailable: boolean
  lastAppId?: string | null
  lastAppName?: string | null
}

function prompt(id: HomeGuidancePromptId): HomeGuidancePrompt {
  return { id, labelKey: PROMPT_KEYS[id] }
}

/** 目标已是创作台：直接 navigate_host，不交给模型挑工具。 */
function createAsk(ideaHandoff: boolean): NonNullable<HomeGuidancePrompt['action']> {
  return ideaHandoff
    ? { tool: 'navigate_host', destination: 'create', ideaHandoff: true }
    : { tool: 'navigate_host', destination: 'create' }
}

export function resolveHomeGuidance(input: HomeGuidanceInput): HomeGuidance {
  if (input.route === 'none') return { greetingKey: null, prompts: [] }

  if (input.route === 'ondevice') {
    const ids: HomeGuidancePromptId[] = [...HOME_GUIDANCE_ONDEVICE_PROMPT_IDS]
    // 官方额度用完才落到本机：额度是眼前最要紧的问题。
    if (input.gateState === 'exhausted') {
      ids.splice(0, ids.length, 'quotaOut', 'howCreate', 'howManage')
    }
    return {
      greetingKey: 'library.chats.voice.greeting.ondevice',
      prompts: ids.map(prompt),
    }
  }

  const next: HomeGuidancePrompt[] = []
  const lastName = input.lastAppName?.trim()
  if (input.launcherAppCount <= 0) {
    next.push(
      { ...prompt('discover'), action: createAsk(true) },
      prompt('capabilities'),
      { ...prompt('createExample'), action: createAsk(false) },
    )
  } else {
    const lastId = input.lastAppId?.trim()
    if (lastName && lastId) {
      next.push({
        ...prompt('editLastApp'),
        labelParams: { name: lastName },
        action: { tool: 'edit_app', appId: lastId },
      })
    }
    if (
      input.organizeAvailable &&
      input.launcherAppCount >= HOME_GUIDANCE_ORGANIZE_MIN_APPS
    ) {
      next.push({ ...prompt('organize'), action: { tool: 'organize_apps' } })
    }
    next.push(
      { ...prompt('moreIdeas'), action: createAsk(true) },
      prompt('quota'),
    )
  }
  return {
    greetingKey: 'library.chats.voice.greeting',
    prompts: next.slice(0, HOME_GUIDANCE_MAX_PROMPTS),
  }
}

/**
 * 输入框上方只放一排建议。
 * 这一轮助手留在对话里，并且写出了合格的下一句：用这几句换掉默认问法。
 * 否则有首页问法就画问法（非新对话也保留）。没有可用问法：不画（没有路线时由底部提示接手）。
 * 回复在途、失败或没有路线时不展示模型追加，问法仍可画。
 */
export type HomeSuggestionRow = 'nextSteps' | 'guidance' | 'none'

export function homeSuggestionRow(input: {
  promptCount: number
  nextStepCount: number
  nextStepsHeld: boolean
}): HomeSuggestionRow {
  if (!input.nextStepsHeld && input.nextStepCount > 0) return 'nextSteps'
  if (input.promptCount > 0) return 'guidance'
  return 'none'
}
