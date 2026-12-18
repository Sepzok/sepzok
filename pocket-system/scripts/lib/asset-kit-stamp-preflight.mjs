/**
 * Existence gate for `build-asset-kits --no-generate`.
 * Same rules as the stamp loop: required sources + prepends must be on disk;
 * hosted / packedOnly kits may omit the local body when a catalog skip row exists.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function collectStampPreflightProblems({
  modules,
  sharedDir,
  prevCatalog = { modules: [] },
  hostedMetaForId = () => null,
  isHostedId,
  hostedSkipRow,
}) {
  const problems = []
  const prevById = new Map(
    (prevCatalog.modules || []).filter((row) => row && row.id).map((row) => [row.id, row]),
  )
  for (const m of modules) {
    const sourcePath = join(sharedDir, m.source)
    const sourceExists = existsSync(sourcePath)
    const hosted = isHostedId(m.id)
    if (m.packedOnly || hosted) {
      if (!sourceExists) {
        const row = hostedSkipRow(m, prevById.get(m.id), hostedMetaForId(m.id))
        if (!row) {
          problems.push({
            kind: 'hosted',
            id: m.id,
            path: sourcePath,
            hint: 'npm run asset-kits:fetch',
          })
        }
      }
      continue
    }
    if (!sourceExists) {
      problems.push({
        kind: 'source',
        id: m.id,
        path: sourcePath,
        hint: 'npm run packages:build',
      })
    }
    const parts = m.prepend ? (Array.isArray(m.prepend) ? m.prepend : [m.prepend]) : []
    for (const rel of parts) {
      const prePath = join(sharedDir, rel)
      if (!existsSync(prePath)) {
        problems.push({
          kind: 'prepend',
          id: m.id,
          path: prePath,
          hint: 'npm run packages:build',
        })
      }
    }
  }
  return problems
}

export function formatStampPreflightError(problems) {
  const lines = [
    '缺源：发版树缺已生成的 kit 源文件（托管大包不算）。',
    '先在该树跑：npm run packages:build',
    '不要等到打完安装包或上传后才发现。',
  ]
  for (const p of problems) {
    lines.push(`- ${p.kind} ${p.id}: ${p.path}（${p.hint}）`)
  }
  return lines.join('\n')
}
