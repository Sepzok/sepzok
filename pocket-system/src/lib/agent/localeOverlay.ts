import type { Locale } from '../i18n/types.ts'
import { isEnglishAgentLocale } from './agentLocale.ts'
import { CONSTRAINT_COPY_EN } from './constraints/constraintCopy.en.ts'
import { EN_WORKFLOWS } from './constraints/enWorkflows.generated.ts'
import { extraExampleEnBody } from './constraints/extraExamples.ts'
import { EN_PLATFORM_EXAMPLE_BODIES } from './platform-examples/enBodies.generated.ts'
import { PLATFORM_EXAMPLE_LOCALE_EN } from './platform-examples/localeMeta.ts'

/** Keep remote-upgraded text; compare to the shipped builtin pack, not catalog.js. */
export function keepRemoteUpgrade(
  current: string | undefined,
  builtin: string | undefined,
): boolean {
  return typeof current === 'string' && typeof builtin === 'string' && current !== builtin
}

export type OverlayBodyOpts = {
  builtinBody?: string
}

export type OverlayConstraintOpts = OverlayBodyOpts & {
  builtinSummary?: string
}

export function overlayExampleLocale<
  T extends { id: string; title: string; description: string; body?: string },
>(ex: T, locale: Locale, opts?: OverlayBodyOpts): T {
  if (!isEnglishAgentLocale(locale)) return ex
  const meta = PLATFORM_EXAMPLE_LOCALE_EN[ex.id]
  const enBody = EN_PLATFORM_EXAMPLE_BODIES[ex.id] || extraExampleEnBody(ex.id)
  const keepBody = keepRemoteUpgrade(ex.body, opts?.builtinBody)
  return {
    ...ex,
    title: meta?.title ?? ex.title,
    description: meta?.description ?? ex.description,
    ...(typeof ex.body === 'string' && enBody && !keepBody ? { body: enBody } : {}),
  }
}

export function overlayWorkflowLocale<
  T extends { id: string; title: string; body: string },
>(wf: T, locale: Locale, opts?: OverlayBodyOpts): T {
  if (!isEnglishAgentLocale(locale)) return wf
  const en = EN_WORKFLOWS[wf.id]
  if (!en) return wf
  const keepBody = keepRemoteUpgrade(wf.body, opts?.builtinBody)
  return { ...wf, title: en.title, body: keepBody ? wf.body : en.body }
}

export function overlayConstraintLocale<
  T extends { id: string; summary: string; body?: string },
>(constraint: T, locale: Locale, opts?: OverlayConstraintOpts): T {
  if (!isEnglishAgentLocale(locale)) return constraint
  const en = CONSTRAINT_COPY_EN[constraint.id]
  if (!en) return constraint
  const keepSummary = keepRemoteUpgrade(constraint.summary, opts?.builtinSummary)
  const keepBody = keepRemoteUpgrade(constraint.body, opts?.builtinBody)
  return {
    ...constraint,
    summary: keepSummary ? constraint.summary : en.summary,
    ...(typeof constraint.body === 'string' && en.body && !keepBody
      ? { body: en.body }
      : {}),
  }
}

export function constraintListIntro(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Constraint summaries:'
    : '约束摘要：'
}

export function constraintListLine(
  id: string,
  summary: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale) ? `- ${id}: ${summary}` : `- ${id}：${summary}`
}

export function platformExampleListHeader(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Platform capability code samples (read_platform_example on demand; list includes constraint-pack upgrades):'
    : '平台能力代码参考（按需 read_platform_example；列表含约束包升级项）：'
}

export function platformExampleUsageLine(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Usage: read_platform_example({ id: "remind-schedule" })'
    : '用法：read_platform_example({ id: "remind-schedule" })'
}

export function platformExampleFileComment(
  filename: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `// file platform-examples/${filename} (bridge from src/lib/runtime.ts)`
    : `// 文件 platform-examples/${filename}（以 src/lib/runtime.ts 注入桥为准）`
}

export function illegalPlatformExampleId(
  id: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Invalid example id: ${id}`
    : `非法示例 id：${id}`
}

export function unknownPlatformExampleId(
  id: string,
  known: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Unknown platform example: ${id}. Available: ${known}`
    : `未知平台示例：${id}。可用：${known}`
}

export function heavyPlatformExampleBlocked(
  id: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Example ${id} is a 3D-game sample. Open 3D games in Studio first, then read_platform_example`
    : `示例 ${id} 是立体游戏参考，请先在 Studio 打开「立体游戏」后再 read_platform_example`
}

export function platformExampleNeedsId(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Need id, for example remind-schedule or alert-call'
    : '需要 id，如 remind-schedule、alert-call'
}

export function workflowNeedsId(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Need id, for example app-mutate-preview-finish'
    : '需要 id，如 app-mutate-preview-finish'
}

export function platformExamplePackSource(
  packVersion: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `// source: constraint pack packVersion=${packVersion}`
    : `// 来源：约束包 packVersion=${packVersion}`
}

export function workflowPackBanner(
  id: string,
  title: string,
  packVersion: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `// workflow=${id} · ${title}\n// constraint pack packVersion=${packVersion}`
    : `// workflow=${id} · ${title}\n// 约束包 packVersion=${packVersion}`
}

export function workflowListIntro(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Workflow packs (read_agent_workflow on demand):'
    : '流程包（按需 read_agent_workflow）：'
}

export function constraintPackStatusPrefix(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale) ? 'Constraint pack' : '约束包'
}

export function officialTemplateListHeader(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Official templates (copy before use; whole-pack reference via read_official_template_file):'
    : '官方模板（复制后使用；整包参考用 read_official_template_file）：'
}

export function officialTemplateListEmpty(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'No matching official templates.'
    : '无匹配的官方模板。'
}

export function officialTemplateNeedsId(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale) ? 'Need templateId' : '需要 templateId'
}

export function officialTemplateNeedsPath(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Need path, for example main.js'
    : '需要 path，如 main.js'
}

export function officialTemplateBuiltinOnly(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? 'Whole-pack reference is builtin examples only. For short APIs use read_platform_example.'
    : '整包参考只认内置例子。短 API 用 read_platform_example。'
}

export function officialTemplateNotBuiltin(
  id: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Template ${id} is not a builtin example and cannot be Studio reference. Use read_platform_example.`
    : `模板 ${id} 不是内置例子，不能当 Studio 参考。请用 read_platform_example。`
}

export function officialTemplateMissingFile(
  templateId: string,
  filePath: string,
  keys: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Template ${templateId} has no file ${filePath}. Available: ${keys || '(empty)'}`
    : `模板 ${templateId} 无文件 ${filePath}。可用：${keys || '(空)'}`
}

export function officialTemplateFileBanner(
  id: string,
  filePath: string,
  locale: Locale = 'zh-CN',
): string {
  return isEnglishAgentLocale(locale)
    ? `Official template ${id} · ${filePath}`
    : `官方模板 ${id} · ${filePath}`
}

export function officialTemplateFileNote(locale: Locale = 'zh-CN'): string {
  return isEnglishAgentLocale(locale)
    ? '(Studio code reference; not user data; copy the app before editing)'
    : '（Studio 代码参考；非用户数据；应用须复制后编辑）'
}
