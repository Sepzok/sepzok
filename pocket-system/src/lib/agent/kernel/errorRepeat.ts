import { getLocale } from '../../i18n/runtime.ts'
import type { Locale } from '../../i18n/types.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'

/** Same error fingerprint this many times with no tool success in between stops the turn. */
export const ERROR_REPEAT_LIMIT = 7
/** Stops a turn even when each failure text is different. */
export const ERROR_REPEAT_BUDGET = 12
/**
 * finish 仍卡在空白起始页时，再试也写不出文件；第 2 次同文案就停，
 * 避免「正在重试：完成本轮」空转。
 */
export const FINISH_EMPTY_STARTER_REPEAT_LIMIT = 2
/**
 * run_tests 是「改 → 测 → 再改」的验收闸门，测红是常态，不走 ERROR_REPEAT_LIMIT
 * 也不计入 ERROR_REPEAT_BUDGET。只有同一条失败连续出现这么多次才算空转，这时停轮。
 * 每轮总次数仍由 MAX_RUN_TESTS_PER_RUN 熔断。
 */
export const RUN_TESTS_SPIN_LIMIT = 6
const RUN_TESTS_TOOL = 'run_tests'
const FINISH_TOOL = 'finish'
const EMPTY_STARTER_FINISH_RE = /空白起始页|blank starter page/i

export type ErrorRepeatStop = 'same' | 'budget' | 'spin' | 'empty_finish'

export function isEmptyStarterFinishError(
  name: string,
  content: string,
): boolean {
  return name === FINISH_TOOL && EMPTY_STARTER_FINISH_RE.test(String(content || ''))
}

function repeatLimitFor(name: string, content: string): number {
  if (isEmptyStarterFinishError(name, content)) {
    return FINISH_EMPTY_STARTER_REPEAT_LIMIT
  }
  return ERROR_REPEAT_LIMIT
}

export type ErrorRepeatState = {
  counts: Map<string, number>
  totalErrors: number
  stop: ErrorRepeatStop | null
  /** Consecutive identical run_tests failures (reset by any run_tests success or a different failure). */
  runTestsSpin: { fingerprint: string; count: number } | null
}

export function createErrorRepeatState(): ErrorRepeatState {
  return { counts: new Map(), totalErrors: 0, stop: null, runTestsSpin: null }
}

function en(locale?: Locale): boolean {
  return isEnglishAgentLocale(locale ?? getLocale())
}

/** Drop chrome that changes across a no-op write (count, waitMs, srcdoc line/col, stacks). */
export function normalizeErrorText(content: string): string {
  let text = String(content || '')
  text = text.replace(/console\.error（不计失败，供参考）：[\s\S]*$/u, '')
  text = text.replace(/运行日志（不计失败，供参考）：[\s\S]*$/u, '')
  text = text.replace(
    /console\.error \(does not fail the check; for reference\):[\s\S]*$/i,
    '',
  )
  text = text.replace(
    /Runtime logs \(does not fail the check; for reference\):[\s\S]*$/i,
    '',
  )
  text = text.replace(/(?:^|\n)\s*(?:位置：|Location:)[^\n]*/gi, '')
  text = text.replace(
    /(?:^|\n)\s*(?:堆栈：|Stack:)\s*\n[\s\S]*?(?=\n\n|\n\s*\d+\.\s*\[|$)/gi,
    '\n',
  )
  text = text.replace(/本轮 check_preview 第 \d+ 次（无次数上限）/g, '')
  text = text.replace(/本轮 check_preview \d+\/\d+/g, '')
  text = text.replace(/check_preview #\d+ this run[^\n]*/gi, '')
  text = text.replace(/本轮 run_tests 第 \d+ 次（不限）/g, '')
  text = text.replace(/本轮 run_tests \d+\/\d+/g, '')
  text = text.replace(/run_tests #\d+ this run[^\n]*/gi, '')
  text = text.replace(/waitMs=\d+/g, 'waitMs')
  text = text.replace(/about:srcdoc:\d+:\d+/gi, 'about:srcdoc')

  const cores: string[] = []
  const numbered = /^\s*\d+\.\s*\[(\w+)\]\s*(.+)$/gm
  let match: RegExpExecArray | null
  while ((match = numbered.exec(text))) {
    cores.push(`[${match[1]}] ${match[2].trim()}`)
  }
  if (cores.length) {
    return cores.join(' | ').replace(/\s+/g, ' ').trim().slice(0, 240)
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 240)
}

export function errorFingerprint(name: string, content: string): string {
  return `${name}:${normalizeErrorText(content)}`
}

/** Record one tool result. Returns true when this run should stop. */
export function noteToolErrorRepeat(
  state: ErrorRepeatState,
  name: string,
  isError: boolean,
  content: string,
): boolean {
  if (!isError) {
    state.counts.clear()
    if (name === RUN_TESTS_TOOL) state.runTestsSpin = null
    return false
  }
  if (name === RUN_TESTS_TOOL) return noteRunTestsFailure(state, content)
  state.totalErrors += 1
  const fingerprint = errorFingerprint(name, content)
  const next = (state.counts.get(fingerprint) || 0) + 1
  state.counts.set(fingerprint, next)
  const limit = repeatLimitFor(name, content)
  if (next >= limit) {
    state.stop = isEmptyStarterFinishError(name, content)
      ? 'empty_finish'
      : 'same'
    return true
  }
  if (state.totalErrors >= ERROR_REPEAT_BUDGET) {
    state.stop = 'budget'
    return true
  }
  return false
}

/**
 * run_tests 失败单独计数：不进 counts / totalErrors，只看同一条失败是否连续空转。
 * run_tests 成功、或失败文案变了，连续计数就重置；改文件成功不重置。
 */
function noteRunTestsFailure(state: ErrorRepeatState, content: string): boolean {
  const fingerprint = errorFingerprint(RUN_TESTS_TOOL, content)
  const prev = state.runTestsSpin
  const count = prev && prev.fingerprint === fingerprint ? prev.count + 1 : 1
  state.runTestsSpin = { fingerprint, count }
  if (count >= RUN_TESTS_SPIN_LIMIT) {
    state.stop = 'spin'
    return true
  }
  return false
}

export function errorRepeatMessage(
  locale?: Locale,
  stop?: ErrorRepeatStop | null,
): string {
  if (stop === 'budget') {
    return en(locale)
      ? 'Stopped after 12 tool failures in this turn. This turn is incomplete.'
      : '这一轮工具失败已经很多，先停下。'
  }
  if (stop === 'spin') {
    return en(locale)
      ? `Stopped after the same test failure repeated ${RUN_TESTS_SPIN_LIMIT} times in a row. Fix the code before running tests again; finish stays blocked until tests pass. This turn is incomplete.`
      : `同一条测试失败连续 ${RUN_TESTS_SPIN_LIMIT} 次，这一轮先停下。先改代码再跑测试；测试没过不能 finish。`
  }
  if (stop === 'empty_finish') {
    return en(locale)
      ? 'The app is still blank, so this has paused. Tell the assistant in chat what you want and it will start writing again.'
      : '应用内容仍是空白，已暂停。请在对话里补充想做的内容，助手会重新开始写。'
  }
  return en(locale)
    ? `Stopped after the same error repeated ${ERROR_REPEAT_LIMIT} times in a row. This turn is incomplete.`
    : `同一处连续失败了 ${ERROR_REPEAT_LIMIT} 次，这一轮先停下。`
}
