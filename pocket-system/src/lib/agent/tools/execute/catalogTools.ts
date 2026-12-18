import {
  formatPlatformExample,
  formatMergedPlatformExampleList,
} from '../../platform-examples/catalog.ts'
import {
  constraintListIntro,
  constraintListLine,
  overlayConstraintLocale,
  overlayExampleLocale,
  overlayWorkflowLocale,
  officialTemplateBuiltinOnly,
  officialTemplateFileBanner,
  officialTemplateFileNote,
  officialTemplateListEmpty,
  officialTemplateListHeader,
  officialTemplateMissingFile,
  officialTemplateNeedsId,
  officialTemplateNeedsPath,
  officialTemplateNotBuiltin,
  platformExampleNeedsId,
  platformExamplePackSource,
  workflowListIntro,
  workflowNeedsId,
  workflowPackBanner,
  heavyPlatformExampleBlocked,
} from '../../localeOverlay.ts'
import { officialTemplateCopy } from '../../officialTemplateLocale.ts'
import {
  findExample,
  formatConstraintPackStatus,
  getActiveConstraintPack,
  getBuiltinConstraintPack,
  listWorkflows,
  readWorkflow,
} from '../../constraints/index.ts'
import {
  ensureWorkspaceAssetModule,
  formatAssetKitStatus,
  getActiveAssetKitCatalog,
  listAssetKitModules,
} from '../../../assetKits/index.ts'
import { ensureWorkspaceArtMedia } from '../../../artMedia/ensure.ts'
import { listArtMedia as listArtMediaCloud } from '../../../cloud/index.ts'
import { prefersOfficialCloud } from '../../../cloud/preferOfficialCloud.ts'
import { getLocale } from '../../../i18n/runtime.ts'
import type {
  PlatformOpts,
  ToolCall,
  ToolResult,
  WorkspaceState,
} from '../types.ts'
import { markMutated, noteTurnBodies, parseArgs } from '../workspace.ts'
import { exploreReadonlySummary } from '../../kernel/exploreReadonly.ts'

export async function execListPlatformExamples(
  _workspace: WorkspaceState,
  call: ToolCall,
  platformOpts: PlatformOpts,
): Promise<ToolResult> {
  const name = call.name
  let packExamples:
    | Awaited<ReturnType<typeof getActiveConstraintPack>>['examples']
    | undefined
  try {
    const pack = await getActiveConstraintPack()
    packExamples = pack.examples
  } catch {
    packExamples = undefined
  }
  return {
    toolCallId: call.id,
    name,
    content: formatMergedPlatformExampleList(
      platformOpts,
      packExamples,
      getLocale(),
    ),
  }
}

export async function execListAssetKits(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const catalog = await getActiveAssetKitCatalog()
  const modules = await listAssetKitModules()
  const lines = modules.map(
    (m) =>
      `- ${m.id}：${m.title} → ${m.workspacePath}（${m.global}，${m.bytes} bytes${m.builtin ? '，builtin' : ''}）`,
  )
  return {
    toolCallId: call.id,
    name,
    content: [
      formatAssetKitStatus(catalog),
      '用 ensure_asset_module({ id }) 写入工作区；勿臆造相对路径资源。',
      '',
      ...lines,
    ].join('\n'),
  }
}

export async function execEnsureAssetModule(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { id, overwrite } = parseArgs<{
    id: string
    overwrite?: boolean
  }>(call.arguments)
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error(
      '需要 id（来自 list_asset_kits），如 textures-core、sfx-core',
    )
  }
  const result = await ensureWorkspaceAssetModule(
    workspace.files,
    id,
    { overwrite: overwrite === true, preferCloud: prefersOfficialCloud() },
  )
  if (result.written || result.htmlPatched) markMutated(workspace)
  if (result.written) {
    noteTurnBodies(
      workspace,
      result.workspacePath,
      result.previousBody ?? null,
      workspace.files[result.workspacePath] ?? null,
    )
  }
  if (result.htmlPatched) {
    noteTurnBodies(
      workspace,
      result.htmlPath,
      result.previousHtml ?? null,
      workspace.files[result.htmlPath] ?? null,
    )
  }
  return {
    toolCallId: call.id,
    name,
    content: [
      result.written
        ? `已写入 ${result.workspacePath}`
        : `工作区已有 ${result.workspacePath}（未覆盖）`,
      result.htmlPatched
        ? `已在 ${result.htmlPath} 于 main.js 前插入 <script src="./${result.workspacePath}">`
        : `${result.htmlPath} 已含该脚本（未改 HTML）`,
      `module=${result.id} source=${result.source} bytes=${result.bytes} sha256=${result.sha256.slice(0, 12)}…`,
      '按 list_asset_kits 返回的模块选择素材。embedded 角色用 createHeroAsync。',
    ].join('\n'),
  }
}

export async function execListArtMedia(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const items = await listArtMediaCloud()
  if (!items.length) {
    return {
      toolCallId: call.id,
      name,
      content:
        '暂无 Ops 美术资源。请运营在 /ops 或 /admin「美术资源」上传后重试。asset-kit 仍用 list_asset_kits。',
    }
  }
  const lines = items.map(
    (m) =>
      `- ${m.id}：${m.title || m.id}（${m.kind} · ${m.mime} · ${m.bytes} bytes）→ assets/${m.id}.${m.ext}`,
  )
  return {
    toolCallId: call.id,
    name,
    content: [
      'Ops 散美术资源（ensure_art_media 写入 data URL；srcdoc 勿用相对 ./assets/）：',
      '',
      ...lines,
      '',
      '用法：ensure_art_media({ id }) → read_file(assets/…) → 赋给 img.src。示例 art-media-ensure。',
    ].join('\n'),
  }
}

export async function execEnsureArtMedia(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { id, overwrite } = parseArgs<{
    id: string
    overwrite?: boolean
  }>(call.arguments)
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('需要 id（来自 list_art_media）')
  }
  const result = await ensureWorkspaceArtMedia(workspace.files, id, {
    overwrite: overwrite === true,
  })
  if (result.written) {
    markMutated(workspace)
    noteTurnBodies(
      workspace,
      result.workspacePath,
      result.previousBody ?? null,
      workspace.files[result.workspacePath] ?? null,
    )
  }
  return {
    toolCallId: call.id,
    name,
    content: [
      result.written
        ? `已写入 ${result.workspacePath}（data URL）`
        : `工作区已有 ${result.workspacePath}（未覆盖）`,
      `id=${result.id} mime=${result.mime} bytes=${result.bytes} sha256=${result.sha256.slice(0, 12)}…`,
      'srcdoc 禁相对路径：请 read_file 该路径，把 data URL 赋给 img.src / TextureLoader / GLTFLoader。',
    ].join('\n'),
  }
}

export async function execReadPlatformExample(
  _workspace: WorkspaceState,
  call: ToolCall,
  platformOpts: PlatformOpts,
): Promise<ToolResult> {
  const name = call.name
  const { id } = parseArgs<{ id: string }>(call.arguments)
  const locale = getLocale()
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error(platformExampleNeedsId(locale))
  }
  try {
    const pack = await getActiveConstraintPack()
    const fromPack = findExample(pack, id)
    if (fromPack) {
      if (fromPack.heavy && platformOpts?.allowHeavy !== true) {
        throw new Error(heavyPlatformExampleBlocked(fromPack.id, locale))
      }
      const builtinEx = findExample(getBuiltinConstraintPack(), id)
      const localized = overlayExampleLocale(fromPack, locale, {
        builtinBody: builtinEx?.body,
      })
      return {
        toolCallId: call.id,
        name,
        content: [
          `// id=${localized.id} · ${localized.title}`,
          `// ${localized.description}`,
          platformExamplePackSource(pack.packVersion, locale),
          '',
          localized.body,
        ].join('\n'),
      }
    }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('立体游戏') || err.message.includes('3D-game'))
    ) {
      throw err
    }
    // fall through to builtin catalog
  }
  return {
    toolCallId: call.id,
    name,
    content: formatPlatformExample(id, platformOpts, locale),
  }
}

export async function execListAgentWorkflows(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const locale = workspace.locale || getLocale()
  const pack = await getActiveConstraintPack()
  const builtin = getBuiltinConstraintPack()
  const lines = listWorkflows(pack).map((w) => {
    const builtinWf = builtin.workflows.find((row) => row.id === w.id)
    const localized = overlayWorkflowLocale(w, locale, {
      builtinBody: builtinWf?.body,
    })
    return constraintListLine(localized.id, localized.title, locale)
  })
  const constraintLines = pack.constraints.map((c) => {
    const builtinC = builtin.constraints.find((row) => row.id === c.id)
    const localized = overlayConstraintLocale(c, locale, {
      builtinSummary: builtinC?.summary,
      builtinBody: builtinC?.body,
    })
    return constraintListLine(localized.id, localized.summary, locale)
  })
  return {
    toolCallId: call.id,
    name,
    content: [
      formatConstraintPackStatus(pack, locale),
      workflowListIntro(locale),
      ...lines,
      '',
      constraintListIntro(locale),
      ...constraintLines,
    ].join('\n'),
  }
}

export async function execReadAgentWorkflow(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { id } = parseArgs<{ id: string }>(call.arguments)
  const locale = getLocale()
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error(workflowNeedsId(locale))
  }
  const pack = await getActiveConstraintPack()
  const builtinWf = getBuiltinConstraintPack().workflows.find(
    (row) => row.id === id.trim(),
  )
  const wf = overlayWorkflowLocale(readWorkflow(pack, id), locale, {
    builtinBody: builtinWf?.body,
  })
  return {
    toolCallId: call.id,
    name,
    content: [
      workflowPackBanner(wf.id, wf.title, pack.packVersion, locale),
      '',
      wf.body,
    ].join('\n'),
  }
}

export async function execListOfficialTemplates(
  _workspace: WorkspaceState,
  call: ToolCall,
  platformOpts: PlatformOpts,
): Promise<ToolResult> {
  const name = call.name
  const args = parseArgs<{
    kind?: string
    tier?: string
    domain?: string
    query?: string
  }>(call.arguments)
  const { listOfficialTemplates } = await import(
    '../../../officialTemplates/index.ts'
  )
  const locale = getLocale()
  const kind = args.kind?.trim() as
    | 'app'
    | 'home'
    | 'skin'
    | 'scene'
    | 'domain'
    | undefined
  const tier = args.tier?.trim() as
    | 'simple'
    | 'standard'
    | 'complex'
    | undefined
  const query = args.query?.trim().toLowerCase()
  const list = listOfficialTemplates({
    kind: kind || undefined,
    tier: tier || undefined,
    source: 'builtin',
    domain: args.domain?.trim() || undefined,
    includeHeavy: platformOpts.allowHeavy,
  })
  const lines = list
    .map((x) => {
      const copy = officialTemplateCopy(x.id, locale, {
        name: x.name,
        description: x.description,
      })
      return { x, copy }
    })
    .filter(({ x, copy }) => {
      if (!query) return true
      const hay = `${x.id} ${x.name} ${x.description} ${copy.name} ${copy.description}`
      return hay.toLowerCase().includes(query)
    })
    .map(
      ({ x, copy }) =>
        `- ${x.id} [${x.tier}/${x.source}/${x.kind}] ${copy.name} — ${copy.description}`,
    )
  return {
    toolCallId: call.id,
    name,
    content:
      lines.length > 0
        ? `${officialTemplateListHeader(locale)}\n${lines.join('\n')}`
        : officialTemplateListEmpty(locale),
  }
}

export async function execReadOfficialTemplateFile(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { templateId, path } = parseArgs<{
    templateId: string
    path: string
  }>(call.arguments)
  const locale = getLocale()
  if (typeof templateId !== 'string' || !templateId.trim()) {
    throw new Error(officialTemplateNeedsId(locale))
  }
  if (typeof path !== 'string' || !path.trim()) {
    throw new Error(officialTemplateNeedsPath(locale))
  }
  const { getOfficialTemplate } = await import(
    '../../../officialTemplates/catalog.ts'
  )
  const {
    isOfficialTemplateCloudOnlyError,
    resolveOfficialTemplateFiles,
  } = await import('../../../officialTemplates/resolve.ts')
  const meta = getOfficialTemplate(templateId.trim())
  if (!meta || meta.source !== 'builtin') {
    throw new Error(officialTemplateBuiltinOnly(locale))
  }
  let resolved
  try {
    resolved = resolveOfficialTemplateFiles(templateId.trim())
  } catch (err) {
    if (!isOfficialTemplateCloudOnlyError(err)) throw err
    throw new Error(officialTemplateNotBuiltin(meta.id, locale))
  }
  const filePath = path.trim().replace(/^\.\//, '')
  const body = resolved.files[filePath]
  if (typeof body !== 'string') {
    const keys = Object.keys(resolved.files).slice(0, 40).join(', ')
    throw new Error(
      officialTemplateMissingFile(templateId, filePath, keys, locale),
    )
  }
  const max = 14_000
  const truncated = body.length > max
  return {
    toolCallId: call.id,
    name,
    content: [
      officialTemplateFileBanner(resolved.meta.id, filePath, locale),
      officialTemplateFileNote(locale),
      truncated ? `truncated=${body.length}` : `bytes=${body.length}`,
      '',
      truncated ? body.slice(0, max) : body,
    ].join('\n'),
  }
}

export async function execSearchHarnessRules(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { query, limit } = parseArgs<{ query: string; limit?: number }>(
    call.arguments,
  )
  if (typeof query !== 'string' || !query.trim()) {
    throw new Error('需要 query')
  }
  const { listHarnessRules, listHarnessSessions } = await import(
    '../../../harness/store.ts'
  )
  const { searchHarnessRules } = await import('../../../harness/search.ts')
  const [rules, sessions] = await Promise.all([
    listHarnessRules(),
    listHarnessSessions(),
  ])
  const hits = searchHarnessRules({
    query: query.trim(),
    audience: 'studio',
    limit: typeof limit === 'number' && limit > 0 ? limit : 5,
    rules,
    sessions,
  })
  return {
    toolCallId: call.id,
    name,
    content: JSON.stringify(
      {
        count: hits.length,
        hits,
        note: '摘要仅供检索；需要全文时 read_harness_rule(id)。',
      },
      null,
      2,
    ),
  }
}

export async function execReadHarnessRule(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { id } = parseArgs<{ id: string }>(call.arguments)
  if (typeof id !== 'string' || !id.trim()) {
    throw new Error('需要 id（来自 search_harness_rules）')
  }
  const { getHarnessRule, listHarnessSessions } = await import(
    '../../../harness/store.ts'
  )
  const { normalizeRuleAudience, ruleMatchesAudience } = await import(
    '../../../harness/search.ts'
  )
  const rule = await getHarnessRule(id.trim())
  if (!rule) {
    throw new Error(`规则不存在：${id}`)
  }
  if (!rule.enabled) {
    throw new Error(`规则已停用：${id}`)
  }
  const sessions = await listHarnessSessions()
  if (!ruleMatchesAudience(rule, 'studio', sessions)) {
    throw new Error(
      `规则 ${id} 不属于 Studio/共用域（audience=${normalizeRuleAudience(rule, sessions)}）`,
    )
  }
  return {
    toolCallId: call.id,
    name,
    content: JSON.stringify(
      {
        id: rule.id,
        title: rule.title,
        body: rule.body,
        audience: normalizeRuleAudience(rule, sessions),
        category: rule.category,
        updatedAt: rule.updatedAt,
      },
      null,
      2,
    ),
  }
}

async function loadCurrentAppHistory(workspace: WorkspaceState): Promise<{
  appId: string
  live: import('../../appHistory.ts').AppHistoryRow[]
  sessions: import('../../../harness/types.ts').HarnessChatSession[]
}> {
  const appId = workspace.currentAppId.trim()
  if (!appId) {
    throw new Error('缺少当前应用')
  }
  const { getApp } = await import('../../../db.ts')
  const { listHarnessSessions } = await import('../../../harness/store.ts')
  const { rowsFromLiveMessages } = await import('../../appHistory.ts')
  const [app, sessions] = await Promise.all([
    getApp(appId).catch(() => undefined),
    listHarnessSessions(),
  ])
  return {
    appId,
    live: rowsFromLiveMessages(app?.messages),
    sessions,
  }
}

export async function execSearchAppHistory(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { query, limit } = parseArgs<{ query?: string; limit?: number }>(
    call.arguments,
  )
  const { searchAppHistory } = await import('../../appHistory.ts')
  const loaded = await loadCurrentAppHistory(workspace)
  const result = searchAppHistory({
    appId: loaded.appId,
    query: typeof query === 'string' ? query : '',
    live: loaded.live,
    sessions: loaded.sessions,
    limit: typeof limit === 'number' ? limit : undefined,
  })
  return {
    toolCallId: call.id,
    name,
    content: JSON.stringify(result, null, 2),
  }
}

export async function execReadAppHistory(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { sessionId, offset, limit } = parseArgs<{
    sessionId?: string
    offset?: number
    limit?: number
  }>(call.arguments)
  const { readAppHistory } = await import('../../appHistory.ts')
  const loaded = await loadCurrentAppHistory(workspace)
  const result = readAppHistory({
    appId: loaded.appId,
    sessionId: typeof sessionId === 'string' ? sessionId : undefined,
    live: loaded.live,
    sessions: loaded.sessions,
    offset: typeof offset === 'number' ? offset : undefined,
    limit: typeof limit === 'number' ? limit : undefined,
  })
  return {
    toolCallId: call.id,
    name,
    content: JSON.stringify(result, null, 2),
  }
}

export async function execListInstalledApps(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { listInstalledAppSummaries } = await import(
    '../../../appAccess/summarizer.ts'
  )
  const apps = await listInstalledAppSummaries()
  return {
    toolCallId: call.id,
    name,
    content: JSON.stringify(
      {
        count: apps.length,
        apps,
        note: '仅元数据。参考其它应用代码须 summarize_installed_app（用户授权后返回脱敏摘要，无原文）。',
      },
      null,
      2,
    ),
  }
}

export async function execSummarizeInstalledApp(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { targetAppId } = parseArgs<{ targetAppId: string }>(
    call.arguments,
  )
  if (typeof targetAppId !== 'string' || !targetAppId.trim()) {
    throw new Error('需要 targetAppId（来自 list_installed_apps）')
  }
  const { summarizeInstalledApp } = await import(
    '../../../appAccess/summarizer.ts'
  )
  const result = await summarizeInstalledApp({
    targetAppId: targetAppId.trim(),
    currentAppId: workspace.currentAppId,
  })
  if (result.ok === false) {
    return {
      toolCallId: call.id,
      name,
      content: JSON.stringify(result.error, null, 2),
      isError: true,
    }
  }
  return {
    toolCallId: call.id,
    name,
    content: result.wrapper,
  }
}

export async function execExploreReadonly(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const args = parseArgs<{ query?: string }>(call.arguments)
  return {
    toolCallId: call.id,
    name: call.name,
    content: exploreReadonlySummary(
      workspace.files,
      typeof args.query === 'string' ? args.query : '',
    ),
  }
}

