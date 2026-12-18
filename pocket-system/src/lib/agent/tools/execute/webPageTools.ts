import {
  formatPageFetchError,
  formatSharedPageBlock,
  type SharedPageSnapshot,
} from '../../../webPage.ts'
import type { ExecuteToolOptions, ToolCall, ToolResult, WorkspaceState } from '../types.ts'
import { parseArgs } from '../workspace.ts'

export async function execFetchWebPage(
  _workspace: WorkspaceState,
  call: ToolCall,
  options?: ExecuteToolOptions,
): Promise<ToolResult> {
  const { url } = parseArgs<{ url?: string }>(call.arguments)
  const raw = String(url || '').trim()
  if (!raw) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: '需要 url（http 或 https 链接）',
      isError: true,
    }
  }
  try {
    const fetchPage =
      options?.fetchWebPage ??
      (await import('../../../cloud/webPage.ts')).fetchSharedPage
    const page: SharedPageSnapshot = await fetchPage(raw)
    const block = formatSharedPageBlock(page)
    const lines = [
      `链接：${page.finalUrl || page.url || raw}`,
      block || '页面没有可读正文。',
    ]
    return {
      toolCallId: call.id,
      name: call.name,
      content: lines.join('\n').trim(),
    }
  } catch (err) {
    return {
      toolCallId: call.id,
      name: call.name,
      content: formatPageFetchError(err),
      isError: true,
    }
  }
}
