import { getLocale } from '../../i18n/runtime.ts'
import type { Locale } from '../../i18n/types.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'

function en(locale?: Locale): boolean {
  return isEnglishAgentLocale(locale ?? getLocale())
}

export function receiptWrote(
  path: string,
  opts?: { append?: boolean; existed?: boolean; locale?: Locale },
): string {
  if (opts?.append && opts.existed) {
    return en(opts.locale) ? `Appended ${path}` : `已追加 ${path}`
  }
  return en(opts?.locale) ? `Wrote ${path}` : `已写入 ${path}`
}

export function receiptWrotePartial(
  path: string,
  chars: number,
  locale?: Locale,
): string {
  return en(locale)
    ? `Wrote a partial ${path} (output was truncated; now ${chars} characters). Immediately write_file path="${path}" append=true for the rest. Do not rewrite what is already there, and do not emit the whole file again.`
    : `已写入 ${path} 的部分内容（输出被截断，现 ${chars} 字符）。请立刻 write_file path="${path}" append=true 续写剩余代码，不要重写已写入部分，也不要再一次写出整个文件。`
}

export function receiptMustAppendAfterTruncate(
  path: string,
  locale?: Locale,
): string {
  return en(locale)
    ? `Output was truncated earlier for ${path}. Continue with write_file path="${path}" append=true, or edit_file a local change / write a new module. Do not overwrite the whole file.`
    : `此前 ${path} 因输出过长只落下了前缀。请 write_file path="${path}" append=true 续写，或用 edit_file 局部修改 / 写到新模块；不要整文件覆盖。`
}

export function receiptAppendedSyntaxFail(
  path: string,
  reason: string,
  locale?: Locale,
): string {
  return en(locale)
    ? `Appended ${path}. Syntax not yet valid: ${reason}. Keep write_file append=true to finish; do not rewrite what is already there.`
    : `已追加 ${path}。语法尚未通过：${reason}。请继续 write_file append=true 补全，不要重写已写入部分。`
}

export function receiptEdited(
  path: string,
  count: number,
  locale?: Locale,
): string {
  return en(locale)
    ? `Replaced ${count} occurrence(s) in ${path}`
    : `已在 ${path} 完成 ${count} 处替换`
}

export function receiptDeleted(path: string, locale?: Locale): string {
  return en(locale) ? `Deleted ${path}` : `已删除 ${path}`
}

export function receiptTaskBriefCleared(locale?: Locale): string {
  return en(locale) ? 'Cleared the task brief' : '已清除任务计划'
}

export function receiptTaskBriefKept(locale?: Locale): string {
  return en(locale)
    ? 'Kept the current plan. A one-line brief does not replace a checklist.'
    : '已保留当前计划。一行说明不会盖掉已有清单。'
}

export function receiptTaskBriefUpdated(
  chars: number,
  truncatedTo?: number,
  locale?: Locale,
): string {
  const note =
    truncatedTo != null
      ? en(locale)
        ? ` (truncated to ${truncatedTo} chars)`
        : `（已截断至 ${truncatedTo} 字）`
      : ''
  return en(locale)
    ? `Updated the task brief (${chars} chars)${note}`
    : `已更新任务计划（${chars} 字）${note}`
}

export function receiptMetaUpdated(locale?: Locale): string {
  return en(locale) ? 'Updated metadata' : '已更新元数据'
}

export function receiptMetaUpdatedJson(json: string, locale?: Locale): string {
  return en(locale) ? `Metadata updated: ${json}` : `元数据已更新：${json}`
}

export function receiptNoted(locale?: Locale): string {
  return en(locale) ? 'Noted.' : '已记下。'
}

export function receiptPlanAskIgnored(locale?: Locale): string {
  return en(locale)
    ? 'A pausing question is already open; this plan question was ignored.'
    : '已有须暂停的提问，本条计划问已忽略。'
}

export function receiptPlanAskContinue(
  assumption: string,
  locale?: Locale,
): string {
  return en(locale)
    ? `Asked the user; this turn continues. Until they answer, proceed with: ${assumption}`
    : `已向用户提问，本轮继续；未答前按假设继续：${assumption}`
}

export function receiptAskPaused(
  question: string,
  extra: string,
  locale?: Locale,
): string {
  return en(locale)
    ? `Asked the user; this turn pauses for an answer: ${question}${extra}`
    : `已向用户提问，本轮暂停等待回答：${question}${extra}`
}

export function receiptAskFeedbackSuffix(locale?: Locale): string {
  return en(locale)
    ? ' (feedback: host offers finish/continue)'
    : '（反馈：宿主提供结束/继续改）'
}

export function receiptAskOptionsSuffix(
  options: string[],
  locale?: Locale,
): string {
  const joined = options.join(' / ')
  return en(locale) ? ` (options: ${joined})` : `（选项：${joined}）`
}

export function receiptFinishIgnoredForAsk(locale?: Locale): string {
  return en(locale)
    ? 'Asked the user; this turn follows ask_user and ignores finish.'
    : '已向用户提问，本轮以 ask_user 为准，忽略 finish。'
}

export function receiptDefaultFinished(locale?: Locale): string {
  return en(locale) ? 'Done' : '已完成'
}

export function receiptFinished(summary: string, locale?: Locale): string {
  return en(locale) ? `Marked finished: ${summary}` : `已标记完成：${summary}`
}

export function receiptNoGrepMatch(locale?: Locale): string {
  return en(locale) ? 'No matches' : '无匹配'
}

export function receiptFileMissing(path: string, locale?: Locale): string {
  return en(locale) ? `File not found: ${path}` : `文件不存在：${path}`
}
