import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { undeclaredHostCapabilityUse } from '../hostCapabilityDeclaration.ts'
import { OFFICIAL_TEMPLATES, resolveOfficialTemplateFiles } from './index.ts'

/**
 * Runtime reads declarations only, so every bundled template must declare each
 * host capability its code calls (use `optional: true` for first-use asks).
 */
describe('official templates declare the host capabilities they call', () => {
  it('has no undeclared host-capability use in any bundled template', () => {
    const gaps: string[] = []
    let checked = 0
    for (const meta of OFFICIAL_TEMPLATES) {
      let resolved: ReturnType<typeof resolveOfficialTemplateFiles>
      try {
        resolved = resolveOfficialTemplateFiles(meta.id)
      } catch {
        continue
      }
      checked += 1
      const missing = undeclaredHostCapabilityUse(
        resolved.files,
        resolved.requestedCapabilities,
      )
      if (missing.length) {
        gaps.push(
          `${meta.id}: ${missing
            .map((row) => `${row.connectionId}[${row.capabilities.join(',')}]`)
            .join(' ')}`,
        )
      }
    }
    assert.ok(checked > 0, 'no template resolved; the guard would pass vacuously')
    assert.deepEqual(gaps, [])
  })
})
