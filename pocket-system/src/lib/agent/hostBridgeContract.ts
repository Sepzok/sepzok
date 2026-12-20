/**
 * Finish-time host-bridge contracts for light-app create.
 * Twin: apps/mobile-shell/.../studio/StudioHostBridgeContract.kt
 *
 * Examples already show the right APIs. This gate rejects a first version that
 * still ships consume-without-set_meta, oneshot chat without the OpenAI envelope,
 * a declared light-app invoke without sepzok.capability.invoke in app JS, or app JS
 * that calls a host capability the app never declared (runtime reads declarations only).
 */

import { isLightAppConnectionId } from '../capability/lightAppInvoke.ts'
import { detectHostCapabilityUse, undeclaredHostCapabilityUse } from '../hostCapabilityDeclaration.ts'
import { parseIdeaAppActionKey } from '../createGuide/ideaAppActions.ts'

const RUNTIME_FILE = /\.(?:js|mjs|cjs|html?)$/i

const QUICK_ACTION_CONSUME = /\.quickAction\.consume\s*\(/

/** Oneshot only — do not match chatStream. */
const ONESHOT_CHAT = /\bsepzok\.(?:ai|reply)\.chat\s*\(/

const CHAT_ENVELOPE_EXTRACT =
  /choices\s*(?:\?\.\[|\[)\s*0\s*\]\s*(?:\?\.|\.)\s*message\s*(?:\?\.|\.)\s*content/

const CAPABILITY_INVOKE = /\.capability\.invoke\s*\(/
const LIST_CAPABILITIES = /\.listCapabilities\s*\(/

export type HostBridgeQuickAction = { id?: string; label?: string }

export function hasDeclaredQuickActions(
  quickActions: HostBridgeQuickAction[] | null | undefined,
): boolean {
  if (!Array.isArray(quickActions) || !quickActions.length) return false
  return quickActions.some(
    (row) =>
      !!row &&
      typeof row.id === 'string' &&
      row.id.trim() !== '' &&
      typeof row.label === 'string' &&
      row.label.trim() !== '',
  )
}

export function runtimeHostBridgeSource(files: Record<string, string>): string {
  const parts: string[] = []
  for (const [path, body] of Object.entries(files)) {
    const lower = path.toLowerCase().replace(/^\.\//, '')
    if (lower.startsWith('plans/')) continue
    if (!RUNTIME_FILE.test(lower)) continue
    parts.push(typeof body === 'string' ? body : '')
  }
  return parts.join('\n')
}

/** Strip HTML / block / line comments so quoted APIs in comments cannot pass the gate. */
export function stripRuntimeComments(source: string): string {
  return source
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
}

export type HostBridgeInvokeAction = { connectionId?: string }
export type HostBridgeRequestedCapability = {
  connectionId?: string
  capabilities?: string[]
  optional?: boolean
}

export function declaredLightAppConnectionIds(opts: {
  invokeActions?: HostBridgeInvokeAction[] | null
  requestedCapabilities?: HostBridgeRequestedCapability[] | null
  invokeActionKeys?: readonly string[] | null
}): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  const add = (raw: string | null | undefined) => {
    const id = (raw || '').trim()
    if (!id || !isLightAppConnectionId(id) || seen.has(id)) return
    seen.add(id)
    ids.push(id)
  }
  for (const row of opts.invokeActions ?? []) add(row?.connectionId)
  for (const row of opts.requestedCapabilities ?? []) add(row?.connectionId)
  for (const key of opts.invokeActionKeys ?? []) {
    add(parseIdeaAppActionKey(key)?.connectionId)
  }
  return ids
}

function lightAppInvokeFinishBlockReason(
  source: string,
  opts: {
    invokeActions?: HostBridgeInvokeAction[] | null
    requestedCapabilities?: HostBridgeRequestedCapability[] | null
    invokeActionKeys?: readonly string[] | null
    locale?: string
  },
): string | null {
  const declared = declaredLightAppConnectionIds(opts)
  if (!declared.length) return null
  const scanned = stripRuntimeComments(source)
  const english = opts.locale === 'en'
  if (!CAPABILITY_INVOKE.test(scanned)) {
    return english
      ? 'This app plans or selected installed-app actions, but app JS has no sepzok.capability.invoke. set_meta requestedCapabilities is not enough. read_platform_example light-app-action-invoke, then call invoke (connectionId in code, or listCapabilities then invoke).'
      : '本应用计划或已勾要调用已装动作，但应用 JS 里没有 sepzok.capability.invoke。只 set_meta requestedCapabilities 不够。请 read_platform_example light-app-action-invoke，再写出 invoke（把 connectionId 写进代码，或先 listCapabilities 再 invoke）。'
  }
  const hasList = LIST_CAPABILITIES.test(scanned)
  const matched = declared.some((id) => scanned.includes(id))
  if (!hasList && !matched) {
    return english
      ? 'This app calls capability.invoke, but none of the declared pkg:/light: connectionIds are in app JS, and there is no listCapabilities. Put the id in code, or listCapabilities then invoke. read_platform_example light-app-action-invoke.'
      : '本应用有 capability.invoke，但已声明的 pkg: / light: connectionId 都没有出现在应用 JS 里，也没有 listCapabilities。请把要调的应用 id 写进代码，或先 listCapabilities 再 invoke。read_platform_example light-app-action-invoke。'
  }
  if (swallowsCapabilityInvoke(scanned)) {
    return english
      ? 'capability.invoke is swallowed by an empty catch. Surface the error to the user. Call invoke on every add path (not only speech). read_platform_example light-app-action-invoke.'
      : 'capability.invoke 被空 catch 吞掉了。失败要提示用户。每加一条都要 invoke（不要只走语音）。read_platform_example light-app-action-invoke。'
  }
  const required = (opts.requestedCapabilities ?? []).filter(
    (row) =>
      !!row &&
      isLightAppConnectionId((row.connectionId || '').trim()) &&
      row.optional !== true,
  )
  if (required.length) {
    const list = required.map((row) => row.connectionId).join(', ')
    return english
      ? `Installed-app connections are optional: this app must open and work with those apps absent, and a missing app must not trigger a grant sheet at open. Mark every pkg:/light: row in set_meta requestedCapabilities with optional: true (now required: ${list}). read_platform_example light-app-action-invoke.`
      : `互联是增强：对方应用没装时本应用也要能打开、正常使用，打开时不能弹授权。请把 set_meta requestedCapabilities 里所有 pkg: / light: 行都写 optional: true（目前未标：${list}）。read_platform_example light-app-action-invoke。`
  }
  if (!NOT_INSTALLED_HANDLED.test(scanned)) {
    return english
      ? 'The other app may not be installed. When capability.invoke rejects with error.code === "not_installed", handle it in app code: keep the app’s own feature working and hide or soften the linked part, with no error toast and no retry loop. read_platform_example light-app-action-invoke.'
      : '对方应用可能没装。capability.invoke 以 error.code === "not_installed" 失败时，应用代码要自己处理：本应用的功能照常可用，联动部分隐藏或弱化，不弹错误提示、不反复重试。read_platform_example light-app-action-invoke。'
  }
  return null
}

/** App code that branches on the not-installed rejection code. */
const NOT_INSTALLED_HANDLED = /\.code\s*===?\s*['"]not_installed['"]/

const EMPTY_CATCH_FN =
  /(?:function\s*\([^)]*\)\s*\{\s*\}|\([^)]*\)\s*=>\s*\{\s*\})/

/** Same-expression `invoke(...).catch(function () {})`. */
const INVOKE_CHAIN_EMPTY_CATCH = new RegExp(
  String.raw`\.capability\.invoke\s*\([^)]*\)\s*\.catch\s*\(\s*` +
    EMPTY_CATCH_FN.source +
    String.raw`\s*\)`,
)

/** `var p = invoke(...); p.catch(function () {})` (this example's speech path). */
const INVOKE_ASSIGN_EMPTY_CATCH = new RegExp(
  String.raw`(?:(?:var|let|const)\s+)?(\w+)\s*=\s*(?:await\s+)?[^\n;]{0,80}?\.capability\.invoke\s*\([^)]*\)[\s\S]{0,300}?\1\.catch\s*\(\s*` +
    EMPTY_CATCH_FN.source +
    String.raw`\s*\)`,
)

function swallowsCapabilityInvoke(source: string): boolean {
  return INVOKE_CHAIN_EMPTY_CATCH.test(source) || INVOKE_ASSIGN_EMPTY_CATCH.test(source)
}

function undeclaredHostCapabilityBlockReason(
  files: Record<string, string>,
  declared: HostBridgeRequestedCapability[] | null | undefined,
  locale: string | undefined,
): string | null {
  const scanned: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    scanned[path] =
      typeof body === 'string' && RUNTIME_FILE.test(path)
        ? stripRuntimeComments(body)
        : body
  }
  const missing = undeclaredHostCapabilityUse(
    scanned,
    (declared ?? []).map((row) => ({
      connectionId: row.connectionId,
      capabilities: row.capabilities ?? [],
    })),
  )
  if (!missing.length) return null
  const list = missing
    .map((row) => `${row.connectionId} (${row.capabilities.join(', ')})`)
    .join('; ')
  return locale === 'en'
    ? `App code calls host capabilities that set_meta requestedCapabilities does not declare: ${list}. The host grants and injects only what is declared and never infers from code. Call set_meta({ requestedCapabilities: [...] }) with the full list (it replaces the old one) and add these. Needed when the app opens: omit optional. Used only after the user turns on a switch or feature: optional: true (asked at the first real call).`
    : `应用代码调用了宿主能力，但 set_meta 的 requestedCapabilities 没有声明：${list}。宿主只按声明授权与注入，不会从代码里推断。请 set_meta({ requestedCapabilities: [...] }) 传完整列表（会整体替换旧列表），把这些补进去：打开应用就要用的不写 optional；只在用户点开某个开关或功能后才用的写 optional: true（首次真正调用时才询问授权）。`
}

/** A common generation mistake: an IndexedDB manifest with models instead of collections. */
export function storeSchemaRepair(raw: string | undefined, locale?: string): string | null {
  if (!raw) return null
  let schema
  try {
    schema = JSON.parse(raw)
  } catch {
    return null // Invalid JSON has its own diagnostics.
  }
  if (!schema?.models || schema.collections != null) return null
  return locale === 'en'
    ? 'Use db-schema.json with version:1 and collections.<name>.fields instead of models. Read read_platform_example sepzok-store. Replace indexedDB.open with window.sepzok.store.search({model}) (page.records) and window.sepzok.store.create({model,values}) for inserts.'
    : '请把 db-schema.json 中的 models 改为 collections，每个集合写 fields，新库版本为 1。请用 read_platform_example 查看 sepzok-store，用 window.sepzok.store.search({model}) 读取 page.records，新增用 window.sepzok.store.create({model,values})，不要用 indexedDB.open。'
}

export function hostBridgeFinishBlockReason(opts: {
  startedUsable?: boolean
  files: Record<string, string>
  quickActions?: HostBridgeQuickAction[] | null
  provideActions?: boolean
  invokeActions?: HostBridgeInvokeAction[] | null
  requestedCapabilities?: HostBridgeRequestedCapability[] | null
  invokeActionKeys?: readonly string[] | null
  locale?: string
}): string | null {
  const source = runtimeHostBridgeSource(opts.files)
  const declared = hasDeclaredQuickActions(opts.quickActions)
  const english = opts.locale === 'en'
  if ((QUICK_ACTION_CONSUME.test(source) || opts.provideActions === true) && !declared) {
    return english
      ? 'This app consumes or offers callable actions, but set_meta has no quickActions. Other apps cannot see them. read_platform_example light-app-action-provide, then set_meta({ quickActions: [{ id, label }] }) (at most 6).'
      : '本应用消费或提供可调用动作，但还没有 set_meta({ quickActions: [...] })。其它应用看不到这些动作。请 read_platform_example light-app-action-provide，再 set_meta 写出 id 与 label（最多 6 项）。'
  }
  if (ONESHOT_CHAT.test(source) && !CHAT_ENVELOPE_EXTRACT.test(source)) {
    return english
      ? 'Oneshot sepzok.ai.chat / sepzok.reply.chat returns a chat-completions envelope, not {text}. Read choices[0].message.content. read_platform_example ai-chat-oneshot (or reply-chat-oneshot).'
      : '一次性 sepzok.ai.chat / sepzok.reply.chat 返回的是对话补全信封，不是 {text}。请从 choices[0].message.content 取正文。先 read_platform_example ai-chat-oneshot（或 reply-chat-oneshot）。'
  }
  if (opts.startedUsable === false) {
    const repair = storeSchemaRepair(opts.files['db-schema.json'], opts.locale)
    if (repair && (opts.requestedCapabilities?.some(row => row.connectionId === 'sepzok-store') ||
        detectHostCapabilityUse(opts.files).some(row => row.connectionId === 'sepzok-store'))) {
      return repair
    }
  }
  const undeclared = undeclaredHostCapabilityBlockReason(
    opts.files,
    opts.requestedCapabilities,
    opts.locale,
  )
  if (undeclared) return undeclared
  return lightAppInvokeFinishBlockReason(source, opts)
}
