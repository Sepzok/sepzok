/**
 * When the model returns no tool_calls:
 * - already mutated workspace → end (code turn winding down)
 * - non-empty assistant text → end (pure Q&A / explanation)
 * - otherwise fail (avoid silent no-op on starter files with empty reply)
 */
export function resolveNoToolCallsOutcome(options: {
  workspaceMutated: boolean
  hasFiles: boolean
  hasAssistantText: boolean
}): 'end' | 'error_noop' | 'error_empty' {
  if (options.workspaceMutated) return 'end'
  if (options.hasAssistantText) return 'end'
  if (options.hasFiles) return 'error_noop'
  return 'error_empty'
}

/** 单页：方案/HTML 正文不是问答结束。 */
export function resolvePageNoToolCallsOutcome(options: {
  workspaceMutated: boolean
  hasAssistantText: boolean
  retried: boolean
}): 'end' | 'retry' | 'error_noop' | 'error_empty' {
  if (options.workspaceMutated) return 'end'
  if (options.hasAssistantText && !options.retried) return 'retry'
  if (options.hasAssistantText) return 'error_noop'
  return 'error_empty'
}
