import type { ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { parseArgs } from '../workspace.ts'

export async function execListDirectionNodes(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const {
    formatDirectionNodesForAgent,
    listDirectionNodes,
  } = await import('../../../createGuide/directionTaxonomy/index.ts')
  const args = parseArgs<{
    parentId?: string
    tree?: 'app' | 'game'
    limit?: number
  }>(call.arguments)
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  const listed = listDirectionNodes({
    parentId: typeof args.parentId === 'string' ? args.parentId : null,
    tree: args.tree === 'app' || args.tree === 'game' ? args.tree : null,
    locale,
    limit: typeof args.limit === 'number' ? args.limit : undefined,
  })
  const header =
    locale === 'en'
      ? listed.parent
        ? `Children of ${listed.parent.id} (${listed.parent.labelEn}):`
        : 'L0 roots (app | game are siblings; game is not under app):'
      : listed.parent
        ? `「${listed.parent.labelZh}」下层：`
        : 'L0 根（应用 | 游戏并列；游戏不是应用下层）：'
  const body = formatDirectionNodesForAgent(listed.nodes, locale)
  const tip =
    locale === 'en'
      ? 'Use these labels as idea seeds. Do not invent six-kind feeling/occasion parts.'
      : '用这些标签当点子种子。禁止场合/感觉等六类零件。'
  return {
    toolCallId: call.id,
    name: call.name,
    content: `${header}\n${body}\n${tip}`,
  }
}

export async function execExpandDirectionNode(
  workspace: WorkspaceState,
  call: ToolCall,
): Promise<ToolResult> {
  const {
    expandDirectionNode,
    formatDirectionNodesForAgent,
  } = await import('../../../createGuide/directionTaxonomy/index.ts')
  const args = parseArgs<{
    parentId?: string
    labels?: string[]
    limit?: number
  }>(call.arguments)
  const parentId = typeof args.parentId === 'string' ? args.parentId.trim() : ''
  if (!parentId) throw new Error('expand_direction_node 需要 parentId')
  const locale = workspace.locale === 'en' ? 'en' : 'zh-CN'
  const labels = Array.isArray(args.labels)
    ? args.labels.filter((row): row is string => typeof row === 'string')
    : undefined
  const expanded = expandDirectionNode({
    parentId,
    labels,
    locale,
    limit: typeof args.limit === 'number' ? args.limit : undefined,
  })
  const header =
    locale === 'en'
      ? `${expanded.ephemeral ? 'Session expansion under' : 'Children of'} ${expanded.parent.id}:`
      : expanded.ephemeral
        ? `已在「${expanded.parent.labelZh}」下登记当次更低一层：`
        : `「${expanded.parent.labelZh}」下层：`
  const tip =
    locale === 'en'
      ? expanded.ephemeral
        ? 'Session-only labels (not written to the fixed catalog). Still no six-kind feeling parts.'
        : 'Pass labels to register a session-only lower layer. Do not invent six-kind feeling parts.'
      : expanded.ephemeral
        ? '当次种子，不进固定目录。仍禁止六类感觉零件。'
        : '可传 labels 写出当次更低一层。禁止六类感觉零件。'
  return {
    toolCallId: call.id,
    name: call.name,
    content: `${header}\n${formatDirectionNodesForAgent(expanded.nodes, locale)}\n${tip}`,
  }
}