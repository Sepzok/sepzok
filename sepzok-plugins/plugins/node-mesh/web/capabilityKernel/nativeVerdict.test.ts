import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const vectors = join(
  root,
  'plugins/node-mesh/web/capabilityKernel/conformance-vectors-v2.json',
)
const runner = join(root, 'plugins/node-mesh/verdict/main.swift')

const sources = [
  {
    name: 'ios',
    verdict: join(root, 'plugins/node-mesh/ios/CapabilityVerdict.swift'),
    registry: join(root, 'plugins/node-mesh/ios/CapabilityRegistry.swift'),
  },
  {
    name: 'macos',
    verdict: join(root, 'apps/macos-store/Sources/SepzokStoreReplica/CapabilityVerdict.swift'),
    registry: join(root, 'apps/macos-store/Sources/SepzokStoreReplica/CapabilityRegistry.swift'),
  },
]

describe('native capability verdict', () => {
  for (const source of sources) {
    it(`${source.name} runs every conformance vector`, () => {
      const dir = mkdtempSync(join(tmpdir(), 'mesh-verdict-'))
      const bin = join(dir, 'mesh-verdict')
      try {
        execFileSync(
          'swiftc',
          ['-o', bin, source.verdict, source.registry, runner],
          { stdio: 'pipe' },
        )
        const out = execFileSync(bin, [vectors], { encoding: 'utf8' })
        assert.match(out, /^ok \d+/)
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  }
})
