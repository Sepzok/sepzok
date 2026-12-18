import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { extractHostBundleIds } from '../../../scripts/lib/extract-host-bundle-ids.mjs'

const root = fileURLToPath(new URL('../../..', import.meta.url))

describe('hostPluginBundleIds', () => {
  it('hostPluginBundle.ts does not statically import hostPlugins.assembled.ts', () => {
    const src = readFileSync(join(root, 'src/lib/capability/hostPluginBundle.ts'), 'utf8')
    assert.doesNotMatch(src, /hostPlugins\.assembled/)
    assert.match(src, /hostPluginBundleIds\.assembled\.ts/)
  })

  it('static open hostPluginBundleIds.assembled.ts matches hostPlugins.assembled.ts', () => {
    const assembled = readFileSync(join(root, 'src/lib/capability/hostPlugins.assembled.ts'), 'utf8')
    const idsFile = readFileSync(join(root, 'src/lib/capability/hostPluginBundleIds.assembled.ts'), 'utf8')
    const extracted = extractHostBundleIds(assembled, 'hostPlugins.assembled.ts')
    const staticIds = [...idsFile.matchAll(/^\s*'([^']+)'|"([^"]+)",$/gm)]
      .map((m) => m[1] ?? m[2])
      .filter(Boolean)
    assert.deepEqual(staticIds, extracted.unitIds)
  })

  it('extractHostBundleIds parses null and array channel lists and rejects missing export', () => {
    const withArray = extractHostBundleIds(
      [
        `import { hostPlugin as a, hostRegistration as aReg } from './units/foo-bar.ts'`,
        `export const BUNDLED_CHANNEL_PLUGINS: readonly string[] | null = ["p1", "p2"]`,
      ].join('\n'),
    )
    assert.deepEqual(withArray, { unitIds: ['foo-bar'], bundledChannelPlugins: ['p1', 'p2'] })

    const withNull = extractHostBundleIds(
      [
        `import { hostPlugin as b, hostRegistration as bReg } from '../../../plugins/x/web/host-units/node-base.ts'`,
        `export const BUNDLED_CHANNEL_PLUGINS: readonly string[] | null = null`,
      ].join('\n'),
    )
    assert.deepEqual(withNull, { unitIds: ['node-base'], bundledChannelPlugins: null })

    assert.throws(() => extractHostBundleIds(`export const HOST_PLUGIN_UNITS = []`), /Missing BUNDLED_CHANNEL_PLUGINS/)
  })
})
