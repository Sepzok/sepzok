/**
 * 首页语音对话的系统提示：人设 + 回答方式 + 边界 + 随造产品须知。
 * 须知直接复用帮助正文（同一份文案，按安装包的合规版本取），不另写一套，避免与设置里的说明跑偏。
 *
 * 本机模型的上下文只有几百到一千个 token，放不下完整须知，改用精简版：
 * 规则一段 + 三个高频问题的要点。要点里的界面名称由测试对照帮助正文，改名时会红。
 */
import type { HelpArticleId } from '../help/catalog.ts'
import { helpArticleBodyKeyForPack } from '../help/packBody.ts'
import { t } from '../i18n/runtime.ts'

export type VoiceChatPromptTier = 'official' | 'ondevice'

/**
 * 完整须知：创建应用、首页与管理应用、额度、隐私与数据去向、AI 生成内容说明。
 * 隐私和 AI 内容说明放进来，是为了被问到时按官方说法答，而不是模型自己编。
 */
export const VOICE_CHAT_PRODUCT_NOTE_ARTICLE_IDS = [
  'start-first',
  'home-inuse',
  'library-open',
  'account-quota',
  'support-ai',
  'account-privacy',
  'account-ai-content',
] as const satisfies readonly HelpArticleId[]

/** 精简版要点所依据的帮助文章（测试用来核对界面名称）。 */
export const VOICE_CHAT_COMPACT_FACT_ARTICLE_IDS = [
  'start-first',
  'home-inuse',
  'library-open',
  'account-quota',
  'support-ai',
] as const satisfies readonly HelpArticleId[]

/** 本机模型路线保留的最近对话条数；上下文小，系统提示之外要给回复留位置。 */
export const VOICE_CHAT_ONDEVICE_HISTORY_TURNS = 4

/**
 * `carryOver`：上一段对话的要点（已由 `carryOverPromptText` 排好）。
 * 只附在系统提示末尾；没有就不加，保持原来的提示词。
 */
export function buildVoiceChatSystemPrompt(
  tier: VoiceChatPromptTier = 'official',
  carryOver = '',
): string {
  const tail = carryOver.trim() ? [carryOver.trim()] : []
  if (tier === 'ondevice') {
    return [t('voiceChat.compact.rules'), t('voiceChat.compact.facts'), ...tail].join('\n\n')
  }
  const notes = VOICE_CHAT_PRODUCT_NOTE_ARTICLE_IDS.map(
    (id) => `【${t(`help.article.${id}.title`)}】\n${t(helpArticleBodyKeyForPack(id))}`,
  ).join('\n\n')
  return [
    t('voiceChat.systemPrompt'),
    t('voiceChat.rules.style'),
    t('voiceChat.rules.safety'),
    t('voiceChat.productNotes.intro'),
    notes,
    ...tail,
  ].join('\n\n')
}
