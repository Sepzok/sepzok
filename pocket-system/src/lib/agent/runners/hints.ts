import {
  formatCreatePlanHint,
  waitingForCreatePlanConfirm,
} from '../../studio/createPlan.ts'
import { hydrateCreatePlanFromFiles } from '../../studio/planSync.ts'
import { isEmptyStarterApp } from '../../studio/emptyStarter.ts'
import { parseIdeaAppActionKey } from '../../createGuide/ideaAppActions.ts'
import { isEnglishAgentLocale } from '../agentLocale.ts'
import { workspaceFileSummary } from '../contextBudget.ts'
import type { WorkspaceState } from '../tools/types.ts'

function suiteCurrentFilesBlock(files: Record<string, string>, en: boolean): string {
  return en
    ? `Current files: ${workspaceFileSummary(files)}. Re-paste the full files you change.`
    : `当前文件：${workspaceFileSummary(files)}。请重贴要改的那几份全文。`
}

function planBlock(workspace: WorkspaceState): string {
  const en = isEnglishAgentLocale()
  const plan = hydrateCreatePlanFromFiles(
    workspace.files,
    workspace.meta.createPlan,
  )
  const hint = workspace.meta.createIdeaHint
  const invokeActions = (hint?.invokeActionKeys ?? [])
    .map((raw) => parseIdeaAppActionKey(raw))
    .filter((row): row is NonNullable<typeof row> => Boolean(row))
  return formatCreatePlanHint(plan, en ? 'en' : 'zh-CN', {
    provideActions: (hint?.capabilityIds ?? []).includes('provide_actions'),
    invokeActions,
    actionHints: hint?.actionHints,
  })
}

function outputBlock(outputTokenCap: number): string {
  return isEnglishAgentLocale()
    ? `\nOne model reply is capped at about ${outputTokenCap} tokens (including write_file JSON). Split long files, or continue with write_file append=true; do not dump a whole file in one shot.`
    : `\n单次模型输出上限约 ${outputTokenCap} tokens（含 write_file JSON）。超长文件拆模块，或 write_file append=true 续写；勿一次整文件灌满。`
}

function ideaDiscussWorkLine(en: boolean): string {
  return en
    ? 'Still discussing the idea. Call update_idea to revise the card. Do not write files. To build this idea, call update_create_plan. When the plan is usable, stop — the host starts making from your preference. Do not ask_user whether to start. Do not write app files first. adopt_idea does not replace a making request.'
    : '还在讨论想法。改想法用 update_idea，不要写文件。要做这条就 update_create_plan。计划可勾后停下，由宿主按偏好自动开始做；不要 ask_user 问要不要开始，不要先写应用文件。'
}

function unconfirmedPlanWorkLine(en: boolean): string {
  return en
    ? 'The plan is on the card and not confirmed. If the user comments on an item, call update_create_plan for that id and stop. Do not write app files. Do not ask_user whether to start — the host starts making from your preference. Do not ask on a discussion turn.'
    : '计划在卡片上，还没确定。用户在改某一条：用 update_create_plan 改那一条（按 id），然后停，不要写应用文件。不要 ask_user 问要不要开始，宿主会按偏好自动开始做。还在讨论时不要主动问。'
}

export function minicpmWorkHint(
  workspace: WorkspaceState,
  _outputTokenCap: number,
): string {
  const en = isEnglishAgentLocale()
  if (workspace.ideaDiscussActive) {
    return en
      ? `[Standalone page] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
${ideaDiscussWorkLine(true)}`
      : `【独立网页】文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
${ideaDiscussWorkLine(false)}`
  }
  if (en) {
    return `[Standalone page] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
write_file index.html / styles.css / main.js (one file per turn). Do not dump CSS/JS into one HTML. Do not paste HTML in the chat. Then check_preview, then finish.`
  }
  return `【独立网页】文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
用 write_file 写 index.html / styles.css / main.js（每次一份）。不要把样式和脚本塞进同一份 HTML。不要在对话里贴 HTML。写完 check_preview 再 finish。`
}

export function minicpm2bWorkHint(
  workspace: WorkspaceState,
  _outputTokenCap: number,
): string {
  if (workspace.ideaDiscussActive) {
    const en = isEnglishAgentLocale()
    return en
      ? `[Standalone page] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
${ideaDiscussWorkLine(true)}`
      : `【独立网页】文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
${ideaDiscussWorkLine(false)}`
  }
  const empty = isEmptyStarterApp(workspace.files)
  if (isEnglishAgentLocale()) {
    if (empty) {
      return `[Standalone page] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
Paste fenced index.html / styles.css / main.js (linked CSS and JS must be in the same reply). Do not call tools.`
    }
    return `[Standalone page] ${suiteCurrentFilesBlock(workspace.files, true)}
Change only what the user asked. Re-paste those files. Do not rebuild the whole page. Do not call tools.`
  }
  if (empty) {
    return `【独立网页】文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
用围栏贴出 index.html / styles.css / main.js（外链的样式和脚本必须一起贴齐）。不要调工具。`
  }
  return `【独立网页】${suiteCurrentFilesBlock(workspace.files, false)}
只改用户要的那一处，重贴要改的文件。不要整页重做。不要调工具。`
}

export function appWorkHint(
  workspace: WorkspaceState,
  outputTokenCap: number,
): string {
  if (workspace.ideaDiscussActive) {
    if (isEnglishAgentLocale()) {
      return `[Workspace] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
${ideaDiscussWorkLine(true)}${outputBlock(outputTokenCap)}`
    }
    return `【工作区提示】当前文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
${ideaDiscussWorkLine(false)}${outputBlock(outputTokenCap)}`
  }
  if (
    waitingForCreatePlanConfirm(workspace.files, workspace.meta.createPlan)
  ) {
    if (isEnglishAgentLocale()) {
      return `[Workspace] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
${unconfirmedPlanWorkLine(true)}${outputBlock(outputTokenCap)}${planBlock(workspace)}`
    }
    return `【工作区提示】当前文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
${unconfirmedPlanWorkLine(false)}${outputBlock(outputTokenCap)}${planBlock(workspace)}`
  }
  if (isEnglishAgentLocale()) {
    return `[Workspace] files: ${workspaceFileSummary(workspace.files)}; entry: ${workspace.meta.entry}.
Q&A only: answer in the user-visible language, then finish (summary = the answer). Do not edit files.
To change the app: use tools (prefer grep_file to locate; read with offset when you need context; do not page through whole files; small edits use edit_file; read before overwrite; tick each plan item, host ticks Preview, then finish). On an empty app, ship a usable first version in one pass (default index.html + styles.css + main.js, not one HTML) — do not stop after layout to ask.${outputBlock(outputTokenCap)}${planBlock(workspace)}`
  }
  return `【工作区提示】当前文件：${workspaceFileSummary(workspace.files)}；入口：${workspace.meta.entry}。
若只需问答/解释：用用户可见语言回答，然后 finish（summary 写结论），不要改文件。
若要改应用：用工具读写（定位优先 grep_file；需要上下文再 read，可带 offset；勿通读翻页；小改 edit_file；覆盖前须先 read；做成一条就勾完成，预览由宿主勾，全部完成或跳过再 finish）。空应用一轮做完可用的第一版（默认 index.html + styles.css + main.js，不要只写一份 HTML），不要先只做版面再停下来问。${outputBlock(outputTokenCap)}${planBlock(workspace)}`
}

