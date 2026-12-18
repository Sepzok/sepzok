/** Installed light-app actions as create-time chips (invoke) plus 可供调用. */

import type { CapabilityRequest, PocketApp } from '../../types.ts'
import {
  isLightAppCapabilitySource,
  isLightAppConnectionId,
  lightAppConnectionId,
  portRouteName,
} from '../capability/lightAppInvoke.ts'
import { isHomeApp } from '../homes.ts'
import { isArchived } from '../libraryOrg.ts'
import { PROVIDE_ACTIONS_ID, type IdeaCapabilityId } from './ideaCapabilities.ts'

export const IDEA_APP_ACTION_PREFIX = 'action:' as const
export const IDEA_APP_ACTION_KEY_SEP = '::'

export type IdeaAppActionKind = 'quickAction' | 'port'

export type IdeaAppAction = {
  key: string
  connectionId: string
  name: string
  appId: string
  appName: string
  label: string
  /** Model-facing description; picker chips use `label`. */
  detail?: string
  kind: IdeaAppActionKind
}

export type IdeaAppActionGroup = {
  appId: string
  appName: string
  actions: IdeaAppAction[]
}

export type CreatePlanInvokeAction = {
  connectionId: string
  name: string
  label?: string
}

export function ideaAppActionKey(connectionId: string, name: string): string {
  return `${connectionId.trim()}${IDEA_APP_ACTION_KEY_SEP}${name.trim()}`
}

export function parseIdeaAppActionKey(
  key: string,
): { connectionId: string; name: string } | null {
  const raw = key.trim()
  const sep = raw.indexOf(IDEA_APP_ACTION_KEY_SEP)
  if (sep <= 0) return null
  const connectionId = raw.slice(0, sep).trim()
  const name = raw.slice(sep + IDEA_APP_ACTION_KEY_SEP.length).trim()
  if (!isLightAppConnectionId(connectionId) || !name) return null
  return { connectionId, name }
}

export function ideaAppActionChipId(key: string): string {
  return `${IDEA_APP_ACTION_PREFIX}${key}`
}

export function parseIdeaAppActionChipId(actionId: string): string | null {
  const id = actionId.trim()
  if (!id.startsWith(IDEA_APP_ACTION_PREFIX)) return null
  const key = id.slice(IDEA_APP_ACTION_PREFIX.length).trim()
  return parseIdeaAppActionKey(key) ? key : null
}

export function listIdeaAppActions(
  apps: readonly PocketApp[],
  excludeAppId?: string | null,
): IdeaAppAction[] {
  const byConnection = new Map<string, PocketApp>()
  for (const app of apps) {
    if (excludeAppId && app.id === excludeAppId) continue
    if (isArchived(app) || isHomeApp(app)) continue
    if (!isLightAppCapabilitySource(app)) continue
    const id = lightAppConnectionId(app)
    const prev = byConnection.get(id)
    if (!prev || app.updatedAt > prev.updatedAt) byConnection.set(id, app)
  }
  const eligible = [...byConnection.values()]
  const out: IdeaAppAction[] = []
  for (const app of eligible) {
    const connectionId = lightAppConnectionId(app)
    const appName = app.name.trim() || app.id
    for (const qa of app.quickActions ?? []) {
      const label = (qa.label || qa.id).trim() || qa.id
      const detail = qa.description?.trim() || ''
      out.push({
        key: ideaAppActionKey(connectionId, qa.id),
        connectionId,
        name: qa.id,
        appId: app.id,
        appName,
        label,
        ...(detail && detail !== label ? { detail } : {}),
        kind: 'quickAction',
      })
    }
    for (const port of app.ports ?? []) {
      if (port.direction !== 'input') continue
      const name = portRouteName(app, port.id)
      const label = (port.label || port.id).trim() || port.id
      out.push({
        key: ideaAppActionKey(connectionId, name),
        connectionId,
        name,
        appId: app.id,
        appName,
        label,
        kind: 'port',
      })
    }
  }
  return out
}

export function groupIdeaAppActions(
  actions: readonly IdeaAppAction[],
): IdeaAppActionGroup[] {
  const groups: IdeaAppActionGroup[] = []
  const index = new Map<string, IdeaAppActionGroup>()
  for (const action of actions) {
    let group = index.get(action.appId)
    if (!group) {
      group = { appId: action.appId, appName: action.appName, actions: [] }
      index.set(action.appId, group)
      groups.push(group)
    }
    group.actions.push(action)
  }
  return groups
}

export function invokeActionKeysFromDraft(opts: {
  invokeActionKeys?: readonly string[] | null
}): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of opts.invokeActionKeys ?? []) {
    const parsed = parseIdeaAppActionKey(raw)
    if (!parsed) continue
    const key = ideaAppActionKey(parsed.connectionId, parsed.name)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(key)
  }
  return out
}

export function applyInvokeActionPick(
  keys: readonly string[],
  key: string,
  multi: boolean,
): string[] {
  const parsed = parseIdeaAppActionKey(key)
  if (!parsed) return invokeActionKeysFromDraft({ invokeActionKeys: keys })
  const nextKey = ideaAppActionKey(parsed.connectionId, parsed.name)
  if (!multi) {
    const current = invokeActionKeysFromDraft({ invokeActionKeys: keys })
    if (current.length === 1 && current[0] === nextKey) return []
    return [nextKey]
  }
  const current = invokeActionKeysFromDraft({ invokeActionKeys: keys })
  const at = current.indexOf(nextKey)
  if (at >= 0) return current.filter((row) => row !== nextKey)
  return [...current, nextKey]
}

function foldActionText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function matchIdeaAppAction(
  text: string,
  actions: readonly IdeaAppAction[],
): IdeaAppAction | null {
  const raw = text.trim()
  if (!raw) return null
  const folded = foldActionText(raw)
  for (const action of actions) {
    if (action.key === raw || ideaAppActionChipId(action.key) === raw) {
      return action
    }
    if (foldActionText(action.label) === folded) return action
    if (action.detail && foldActionText(action.detail) === folded) return action
    const compound = `${action.appName} ${action.label}`
    if (foldActionText(compound) === folded) return action
    if (foldActionText(`${action.appName}/${action.label}`) === folded) {
      return action
    }
  }
  return null
}

export function formatIdeaAppActionHints(opts: {
  locale: 'zh-CN' | 'en'
  provideActions: boolean
  invokeKeys: readonly string[]
  catalog: readonly IdeaAppAction[]
}): string {
  const lines: string[] = []
  if (opts.provideActions) {
    lines.push(
      opts.locale === 'en'
        ? 'Callable: this app should expose actions other apps can invoke (set_meta quickActions / input ports). Put that on the plan, and pass provideActions:true on update_create_plan.'
        : '可供调用：本应用要暴露给其它应用调用的动作（set_meta quickActions / 接收口）。写进计划验收句，并在 update_create_plan 传 provideActions:true。',
    )
  }
  const byKey = new Map(opts.catalog.map((row) => [row.key, row]))
  const selected = invokeActionKeysFromDraft({ invokeActionKeys: opts.invokeKeys })
    .map((key) => byKey.get(key))
    .filter((row): row is IdeaAppAction => Boolean(row))
  if (selected.length) {
    const labels = selected.map((row) => `${row.appName} / ${row.label}`)
    lines.push(
      opts.locale === 'en'
        ? `Invoke actions: ${labels.join('; ')}. Write them as checkable plan items, pass invokeActions, and call sepzok.capability.invoke in app JS for those pkg:/light: routes. set_meta requestedCapabilities alone is not done.`
        : `调用动作：${labels.join('；')}。写成计划验收句，传 invokeActions，应用 JS 里必须 sepzok.capability.invoke 打这些 pkg:/light: 路线。只 set_meta requestedCapabilities 不算做完。`,
    )
  }
  if (opts.catalog.length) {
    const listed = opts.catalog
      .slice(0, 24)
      .map((row) => `${row.appName}/${row.label}`)
      .join(opts.locale === 'en' ? '; ' : '；')
    lines.push(
      opts.locale === 'en'
        ? `Installed actions (user-facing labels): ${listed}. Match typed requests to these; do not invent pkg ids.`
        : `已装动作（用户看见的名称）：${listed}。用户口述时对上这些，不要自造 pkg id。`,
    )
  }
  return lines.join('\n')
}

export function requestedCapabilitiesFromInvokeKeys(
  keys: readonly string[],
  catalog: readonly IdeaAppAction[] = [],
): CapabilityRequest[] {
  const byKey = new Map(catalog.map((row) => [row.key, row]))
  const out: CapabilityRequest[] = []
  const seen = new Set<string>()
  for (const key of invokeActionKeysFromDraft({ invokeActionKeys: keys })) {
    const parsed = parseIdeaAppActionKey(key)
    if (!parsed) continue
    const token = `${parsed.connectionId}|${parsed.name}`
    if (seen.has(token)) continue
    seen.add(token)
    const row = byKey.get(key)
    const description = row
      ? `${row.appName} · ${row.label}`
      : parsed.name
    out.push({
      connectionId: parsed.connectionId,
      capabilities: [parsed.name],
      description,
    })
  }
  return out
}

export function parseCreatePlanInvokeActions(
  raw: unknown,
): CreatePlanInvokeAction[] | undefined {
  if (raw === undefined) return undefined
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: CreatePlanInvokeAction[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
    const rec = row as Record<string, unknown>
    const connectionId =
      typeof rec.connectionId === 'string' ? rec.connectionId.trim() : ''
    const name = typeof rec.name === 'string' ? rec.name.trim() : ''
    if (!isLightAppConnectionId(connectionId) || !name) continue
    const token = ideaAppActionKey(connectionId, name)
    if (seen.has(token)) continue
    seen.add(token)
    const label = typeof rec.label === 'string' ? rec.label.trim() : ''
    out.push({
      connectionId,
      name,
      ...(label ? { label } : {}),
    })
  }
  return out
}

export function invokeKeysFromPlanActions(
  actions: readonly CreatePlanInvokeAction[] | undefined,
): string[] {
  if (!actions?.length) return []
  return invokeActionKeysFromDraft({
    invokeActionKeys: actions.map((row) =>
      ideaAppActionKey(row.connectionId, row.name),
    ),
  })
}

export function draftPatchFromCreatePlan(
  plan:
    | {
        provideActions?: boolean
        invokeActions?: CreatePlanInvokeAction[]
      }
    | null
    | undefined,
  current: {
    capabilityIds?: readonly string[] | null
    invokeActionKeys?: readonly string[] | null
  },
): { capabilityIds?: IdeaCapabilityId[]; invokeActionKeys?: string[] } | null {
  if (!plan) return null
  const caps = [...(current.capabilityIds ?? [])].filter(
    (id): id is IdeaCapabilityId => Boolean(id && id.trim()),
  )
  let nextCaps = caps
  if (plan.provideActions === true && !caps.includes(PROVIDE_ACTIONS_ID)) {
    nextCaps = [...caps, PROVIDE_ACTIONS_ID]
  } else if (plan.provideActions === false) {
    nextCaps = caps.filter((id) => id !== PROVIDE_ACTIONS_ID)
  }
  const nextKeys =
    plan.invokeActions !== undefined
      ? invokeKeysFromPlanActions(plan.invokeActions)
      : invokeActionKeysFromDraft({ invokeActionKeys: current.invokeActionKeys })
  const capsChanged =
    nextCaps.length !== caps.length || nextCaps.some((id, i) => id !== caps[i])
  const keysNow = invokeActionKeysFromDraft({
    invokeActionKeys: current.invokeActionKeys,
  })
  const keysChanged =
    nextKeys.length !== keysNow.length ||
    nextKeys.some((key, i) => key !== keysNow[i])
  if (!capsChanged && !keysChanged) return null
  return {
    ...(capsChanged ? { capabilityIds: nextCaps } : {}),
    ...(keysChanged ? { invokeActionKeys: nextKeys } : {}),
  }
}

export function hasProvideActions(
  capabilityIds: readonly string[] | null | undefined,
): boolean {
  return (capabilityIds ?? []).includes(PROVIDE_ACTIONS_ID)
}

export function invokeActionsFromDraft(
  keys: readonly string[] | null | undefined,
  catalog: readonly IdeaAppAction[] = [],
): CreatePlanInvokeAction[] {
  const byKey = new Map(catalog.map((row) => [row.key, row]))
  const out: CreatePlanInvokeAction[] = []
  for (const key of invokeActionKeysFromDraft({ invokeActionKeys: keys })) {
    const parsed = parseIdeaAppActionKey(key)
    if (!parsed) continue
    const row = byKey.get(key)
    out.push({
      connectionId: parsed.connectionId,
      name: parsed.name,
      ...(row?.label ? { label: row.label } : {}),
    })
  }
  return out
}

export type VisiblePlanAction = {
  key: string
  label: string
}

export type VisiblePlanActionScope = {
  provide: boolean
  invoke: VisiblePlanAction[]
}

export function listVisiblePlanActionScope(opts: {
  plan?:
    | {
        provideActions?: boolean
        invokeActions?: CreatePlanInvokeAction[]
      }
    | null
  capabilityIds?: readonly string[] | null
  invokeActionKeys?: readonly string[] | null
  catalog?: readonly IdeaAppAction[]
}): VisiblePlanActionScope {
  const catalog = opts.catalog ?? []
  const byKey = new Map(catalog.map((row) => [row.key, row]))
  const provide =
    opts.plan?.provideActions === true || hasProvideActions(opts.capabilityIds)
  const merged = new Map<string, CreatePlanInvokeAction>()
  for (const row of opts.plan?.invokeActions ?? []) {
    merged.set(ideaAppActionKey(row.connectionId, row.name), row)
  }
  for (const row of invokeActionsFromDraft(opts.invokeActionKeys, catalog)) {
    const key = ideaAppActionKey(row.connectionId, row.name)
    const prev = merged.get(key)
    merged.set(key, {
      connectionId: row.connectionId,
      name: row.name,
      label: row.label || prev?.label,
    })
  }
  const invoke: VisiblePlanAction[] = []
  for (const [key, row] of merged) {
    const catalogRow = byKey.get(key)
    const labeled =
      row.label?.trim() || catalogRow?.label.trim() || `${row.connectionId} ${row.name}`
    const withApp =
      catalogRow?.appName.trim() && catalogRow.appName.trim() !== labeled
        ? `${catalogRow.appName.trim()} / ${labeled}`
        : labeled
    invoke.push({ key, label: withApp })
  }
  return { provide, invoke }
}

export function createPlanActionFlagPatch(opts: {
  plan: {
    provideActions?: boolean
    invokeActions?: CreatePlanInvokeAction[]
  }
  capabilityIds?: readonly string[] | null
  invokeActionKeys?: readonly string[] | null
  catalog?: readonly IdeaAppAction[]
  mode: 'replace' | 'fill'
}): { provideActions: boolean; invokeActions: CreatePlanInvokeAction[] } | null {
  const fromDraft = invokeActionsFromDraft(
    opts.invokeActionKeys,
    opts.catalog,
  )
  const nextProvide =
    opts.mode === 'fill' && opts.plan.provideActions === false
      ? false
      : opts.mode === 'fill'
        ? opts.plan.provideActions === true ||
          hasProvideActions(opts.capabilityIds)
        : hasProvideActions(opts.capabilityIds)
  const nextInvoke =
    opts.mode === 'fill' && (opts.plan.invokeActions?.length ?? 0) > 0
      ? opts.plan.invokeActions ?? []
      : fromDraft
  const prevProvide = Boolean(opts.plan.provideActions)
  const prevKeys = invokeKeysFromPlanActions(opts.plan.invokeActions)
  const nextKeys = invokeKeysFromPlanActions(nextInvoke)
  if (
    prevProvide === nextProvide &&
    prevKeys.length === nextKeys.length &&
    prevKeys.every((key, i) => key === nextKeys[i])
  ) {
    return null
  }
  return { provideActions: nextProvide, invokeActions: nextInvoke }
}
