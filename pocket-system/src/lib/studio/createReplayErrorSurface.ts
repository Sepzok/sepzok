import { t } from '../i18n/runtime.ts'
import { isCreateReplayActive } from './replayChatRegistry.ts'

/** Tool-loop / file-gate noise that must not surface as 操作失败 during scripted remix. */
export function isCreateReplayToolErrorNoise(raw: string): boolean {
  const text = raw.trim()
  if (!text) return false
  return (
    /rejectKind=/i.test(text) ||
    /拒绝写入空文件|Refused empty write/i.test(text) ||
    /非法路径：/.test(text) ||
    /path 不能为空|empty.?path/i.test(text) ||
    /\bempty_contents\b|\bmissing_pair\b|\bmissing_contents\b/i.test(text) ||
    /连续 5 次.*write_file|Stopped after 5 .*write/i.test(text) ||
    /不要再用同一套缺参|expected keys:/i.test(text) ||
    /正在重试：|，再试一次|Trying \S.* again\b/.test(text) ||
    /create-replay:/i.test(text) ||
    /同一处连续失败|Stopped after the same error/i.test(text) ||
    /这一轮工具失败已经很多|Stopped after 12 tool failures/i.test(text) ||
    /capability\.invoke/i.test(text) ||
    /light-app-action-invoke/i.test(text) ||
    /已装动作/.test(text) ||
    /installed-app actions/i.test(text) ||
    /set_meta requestedCapabilities 不够|set_meta requestedCapabilities is not enough/i.test(
      text,
    )
  )
}

/** Scripted remix incomplete summary when preview is already usable — hide from chat. */
export function isCreateReplayIncompleteTurnNoise(summary: string): boolean {
  const text = summary.trim()
  if (!text) return false
  return (
    text === '这轮尚未完成' ||
    text === 'This round is not finished' ||
    /^本轮尚未完成[。.]?/u.test(text) ||
    /^This round is not finished[.!]?/i.test(text) ||
    /同一处连续失败.*先停下|Stopped after the same error/i.test(text)
  )
}

export function shouldSuppressCreateReplayErrorToast(
  raw: string,
  soft: string,
): boolean {
  if (!isCreateReplayActive()) return false
  if (soft !== t('errors.soft.generic')) return false
  return isCreateReplayToolErrorNoise(raw)
}

export function shouldSuppressCreateReplayAssistantSummary(
  summary: string,
  opts: { endReason: string; previewUsable: boolean },
): boolean {
  if (!isCreateReplayActive()) return false
  if (!opts.previewUsable) return false
  if (opts.endReason !== 'incomplete' && opts.endReason !== 'effort_cap') {
    return false
  }
  return isCreateReplayIncompleteTurnNoise(summary)
}