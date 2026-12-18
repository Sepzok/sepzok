import type { CloudFnBackend } from './cloudApiContract.ts'

const sources = new Map<string, () => CloudFnBackend | null>()

export function addCloudFnBackendSource(
  id: string,
  source: () => CloudFnBackend | null,
): void {
  sources.set(id, source)
}

export function listCloudFnBackendExtras(): CloudFnBackend[] {
  const rows: CloudFnBackend[] = []
  for (const source of sources.values()) {
    const row = source()
    if (row) rows.push(row)
  }
  return rows
}

export function resetCloudFnBackendSourcesForTests(): void {
  sources.clear()
}
