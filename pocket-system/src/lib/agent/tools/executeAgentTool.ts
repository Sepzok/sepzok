import type { ExecuteToolOptions, ToolCall, ToolResult, WorkspaceState } from './types.ts'
import { canonicalAgentToolName } from './aliases.ts'
import { executeTool } from '../tools.ts'

/**
 * Studio / agent loop entry: includes direction-catalog tools kept out of
 * `executeTool` so lazy project surfaces do not preload the full taxonomy.
 */
export async function executeAgentTool(
  workspace: WorkspaceState,
  rawCall: ToolCall,
  options?: ExecuteToolOptions,
): Promise<ToolResult> {
  const name = canonicalAgentToolName(rawCall.name)
  if (name === 'list_direction_nodes') {
    const { execListDirectionNodes } = await import(
      './execute/directionCatalogTools.ts'
    )
    return await execListDirectionNodes(workspace, rawCall)
  }
  if (name === 'expand_direction_node') {
    const { execExpandDirectionNode } = await import(
      './execute/directionCatalogTools.ts'
    )
    return await execExpandDirectionNode(workspace, rawCall)
  }
  return executeTool(workspace, rawCall, options)
}