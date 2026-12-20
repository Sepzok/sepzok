import type { CapabilityRequest } from '../../../gateway/types.ts'
import { formatAppIconList } from '../../../appIcons/catalog.ts'
import { formatAppIconListWithPaintPresets } from '../../../appIcons/paintPresets.ts'
import {
  formatIconSearchResults,
  searchIconifyIcons,
} from '../../../appIcons/iconCache.ts'
import {
  normalizeCategoryName,
  rememberCategory,
} from '../../../libraryOrg.ts'
import { normalizeThemeColor } from '../../../statusBarTheme.ts'
import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { normalizeQuickActionsArg } from '../../../quickActions.ts'
import { normalizeHomeWidgetArg } from '../../../homeWidget.ts'
import type { AppQuickAction, HomeWidget } from '../../../../types.ts'
import type { PortDecl } from '../../../scene/types.ts'
import {
  HANDLER_SOURCE_MAX_BYTES,
  normalizePackageKey,
  normalizePackageVersion,
  normalizePortDecl,
} from '../../../scene/payloads.ts'
import {
  cleanPath,
  markMutated,
  normalizeAcceptKeyboardArg,
  normalizeAcceptScanArg,
  normalizeAcceptShareArg,
  normalizeRequestedCapabilitiesArg,
  parseArgs,
} from '../workspace.ts'
import { receiptMetaUpdatedJson } from '../toolReceipt.ts'
import { createPlanIdentityBlockMessage } from '../../../studio/createPlan.ts'
import { dropEmptyStarterOverlayFiles } from '../../../studio/emptyStarter.ts'
import { isVoxelWorldApp } from '../../../voxel/identity.ts'

export function execSetMeta(workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  const args = parseArgs<{
    name?: string
    description?: string
    entry?: string
    acceptShare?: { mimeTypes?: unknown } | null
    acceptScan?: { prefixes?: unknown } | null
    acceptKeyboard?: true | null
    quickActions?: AppQuickAction[] | null
    packageKey?: string | null
    packageVersion?: string | null
    ports?: PortDecl[] | null
    homeWidget?: HomeWidget | null
    requestedCapabilities?: CapabilityRequest[] | null
    preferredOrientation?: 'any' | 'landscape' | 'portrait' | null
    category?: string | null
    colorScheme?: 'light' | 'dark' | null
    themeColor?: string | null
  }>(call.arguments)
  if (args.name !== undefined || args.description !== undefined) {
    throw new Error(
      createPlanIdentityBlockMessage(
        workspace.locale === 'en' ? 'en' : 'zh-CN',
      ),
    )
  }
  if (args.entry?.trim()) {
    const entry = cleanPath(args.entry)
    if (!(entry in workspace.files) && !entry.endsWith('.html')) {
      throw new Error(`入口文件不存在：${entry}`)
    }
    workspace.meta.entry = entry
  }
  if (args.acceptShare === null) {
    workspace.meta.acceptShare = null
  } else if (args.acceptShare !== undefined) {
    workspace.meta.acceptShare = normalizeAcceptShareArg(args.acceptShare)
  }
  if (args.acceptScan === null) {
    workspace.meta.acceptScan = null
  } else if (args.acceptScan !== undefined) {
    workspace.meta.acceptScan = normalizeAcceptScanArg(args.acceptScan)
  }
  if (args.acceptKeyboard === null) {
    workspace.meta.acceptKeyboard = null
  } else if (args.acceptKeyboard !== undefined) {
    workspace.meta.acceptKeyboard = normalizeAcceptKeyboardArg(args.acceptKeyboard)
  }
  if (args.quickActions === null) {
    workspace.meta.quickActions = null
  } else if (args.quickActions !== undefined) {
    const next = normalizeQuickActionsArg(args.quickActions)
    workspace.meta.quickActions = next.length ? next : null
  }
  if (args.packageKey === null) {
    workspace.meta.packageKey = null
    workspace.meta.ports = null
  } else if (args.packageKey !== undefined) {
    const key = normalizePackageKey(args.packageKey)
    if (!key) throw new Error('packageKey 须为不含空格的短标识')
    workspace.meta.packageKey = key
    if (!workspace.meta.packageVersion) workspace.meta.packageVersion = '1.0.0'
  }
  if (args.packageVersion === null) {
    workspace.meta.packageVersion = null
  } else if (args.packageVersion !== undefined) {
    const ver = normalizePackageVersion(args.packageVersion)
    if (!ver) throw new Error('packageVersion 须为 semver，如 1.0.0')
    workspace.meta.packageVersion = ver
  }
  if (args.ports === null) {
    workspace.meta.ports = null
  } else if (args.ports !== undefined) {
    if (!Array.isArray(args.ports)) {
      throw new Error('ports 须为 { id, direction, payloadType }[]，或传 null 清除')
    }
    if (args.ports.length === 0) {
      workspace.meta.ports = null
    } else {
      const next: PortDecl[] = []
      for (let i = 0; i < args.ports.length; i += 1) {
        const decl = normalizePortDecl(args.ports[i])
        if (!decl) {
          throw new Error(
            `ports[${i}] 须为 { id, direction: input|output, payloadType }`,
          )
        }
        if (decl.handler) {
          const path = cleanPath(decl.handler)
          if (!(path in workspace.files)) {
            throw new Error(`ports[${i}].handler 文件不存在：${path}`)
          }
          const body = workspace.files[path] || ''
          if (new TextEncoder().encode(body).length > HANDLER_SOURCE_MAX_BYTES) {
            throw new Error(
              `ports[${i}].handler 过大（上限 ${HANDLER_SOURCE_MAX_BYTES} 字节）`,
            )
          }
          decl.handler = path
        }
        next.push(decl)
      }
      const key = workspace.meta.packageKey?.trim()
      if (!key) throw new Error('声明 ports 须同时 set_meta packageKey')
      workspace.meta.ports = next
      if (!workspace.meta.packageVersion) workspace.meta.packageVersion = '1.0.0'
    }
  }
  if (args.homeWidget === null) {
    workspace.meta.homeWidget = null
  } else if (args.homeWidget !== undefined) {
    workspace.meta.homeWidget = normalizeHomeWidgetArg(
      args.homeWidget,
      workspace.files,
    )
  }
  if (args.requestedCapabilities !== undefined && (workspace.files['db-schema.json'] || workspace.meta.recordDeclaration)) {
    workspace.meta.recordDeclaration = args.requestedCapabilities === null ? 'cleared' : 'explicit'
  }
  if (args.requestedCapabilities === null) {
    workspace.meta.requestedCapabilities = null
  } else if (args.requestedCapabilities !== undefined) {
    workspace.meta.requestedCapabilities = normalizeRequestedCapabilitiesArg(
      args.requestedCapabilities,
    )
  }
  if (args.preferredOrientation === null) {
    workspace.meta.preferredOrientation = null
  } else if (args.preferredOrientation !== undefined) {
    if (
      args.preferredOrientation !== 'any' &&
      args.preferredOrientation !== 'landscape' &&
      args.preferredOrientation !== 'portrait'
    ) {
      throw new Error(
        'preferredOrientation 须为 any | landscape | portrait 或 null',
      )
    }
    workspace.meta.preferredOrientation = args.preferredOrientation
  }
  if (args.category === null) {
    workspace.meta.category = null
  } else if (args.category !== undefined) {
    const cat = normalizeCategoryName(args.category)
    workspace.meta.category = cat || null
    if (cat) rememberCategory(cat)
  }
  if (args.colorScheme === null) {
    workspace.meta.colorScheme = null
  } else if (args.colorScheme !== undefined) {
    if (args.colorScheme !== 'light' && args.colorScheme !== 'dark') {
      throw new Error('colorScheme 须为 light | dark 或 null')
    }
    workspace.meta.colorScheme = args.colorScheme
  }
  if (args.themeColor === null) {
    workspace.meta.themeColor = null
  } else if (args.themeColor !== undefined) {
    const tc = normalizeThemeColor(args.themeColor)
    if (!tc) {
      throw new Error('themeColor 须为 #hex')
    }
    workspace.meta.themeColor = tc
  }
  if (
    isVoxelWorldApp({
      files: workspace.files,
      requestedCapabilities: workspace.meta.requestedCapabilities || undefined,
    })
  ) {
    const dropped = dropEmptyStarterOverlayFiles(workspace.files)
    if (dropped.length) markMutated(workspace)
  }
  return {
    toolCallId: call.id,
    name,
    content: receiptMetaUpdatedJson(
      JSON.stringify({
        name: workspace.meta.name,
        description: workspace.meta.description,
        entry: workspace.meta.entry,
        colorScheme: workspace.meta.colorScheme,
        themeColor: workspace.meta.themeColor,
        category: workspace.meta.category,
        requestedCapabilities: workspace.meta.requestedCapabilities,
        preferredOrientation: workspace.meta.preferredOrientation,
        quickActions: workspace.meta.quickActions,
        packageKey: workspace.meta.packageKey,
        packageVersion: workspace.meta.packageVersion,
        ports: workspace.meta.ports,
        homeWidget: workspace.meta.homeWidget,
        acceptScan: workspace.meta.acceptScan,
        acceptKeyboard: workspace.meta.acceptKeyboard,
      }),
      workspace.locale,
    ),
  }
}

export function execListIcons(_workspace: WorkspaceState, call: ToolCall): ToolResult {
  const name = call.name
  return {
    toolCallId: call.id,
    name,
    content: formatAppIconListWithPaintPresets(formatAppIconList()),
  }
}

export async function execSearchIcons(
  _workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const name = call.name
  const { query } = parseArgs<{ query: string }>(call.arguments)
  if (typeof query !== 'string' || !query.trim()) {
    throw new Error('search_icons 需要 query，如 alarm')
  }
  const hits = await searchIconifyIcons(query)
  return {
    toolCallId: call.id,
    name,
    content: formatIconSearchResults(hits, query.trim()),
  }
}

export async function execSetIcon(
  workspace: WorkspaceState,
  _call: ToolCall,
): Promise<ToolResult> {
  throw new Error(
    createPlanIdentityBlockMessage(
      workspace.locale === 'en' ? 'en' : 'zh-CN',
    ),
  )
}
