import { isReadOnlyName } from './toolSchedule.ts'
import { fileIndexForJob, jobPayloadHasFileBody } from './jobs.ts'
import { grepWorkspaceFiles } from '../tools/workspace.ts'

export const EXPLORE_READONLY_MAX = 2

export function assertReadonlyChildTool(name: string): void {
  if (!isReadOnlyName(name)) {
    throw new Error(`只读探索不能调用 ${name}`)
  }
}

export function exploreReadonlySummary(
  files: Record<string, string>,
  query: string,
): string {
  const q = query.trim()
  const index = fileIndexForJob(files)
  const grep = q
    ? grepWorkspaceFiles(files, q, { maxMatches: 8 }).slice(0, 2400)
    : ''
  return [
    `只读摘要${q ? `（${q}）` : ''}：${index.length} 个文件。`,
    index.map((row) => `${row.path} (${row.chars})`).join('\n') || '（空）',
    grep,
  ]
    .filter(Boolean)
    .join('\n')
}

export function explorePayloadHasFilesBody(
  payload: unknown,
  fixtureBody: string,
): boolean {
  return jobPayloadHasFileBody(payload, fixtureBody)
}
