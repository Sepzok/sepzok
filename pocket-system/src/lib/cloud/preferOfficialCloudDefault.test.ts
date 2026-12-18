import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_AI_PRIORITY,
  PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT,
  parsePreferOfficialCloudEnv,
  resolvePreferOfficialCloudBake,
} from './preferOfficialCloudDefault.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('DEFAULT_AI_PRIORITY pack switch', () => {
  it('keeps official packages on 随造云优先', () => {
    assert.equal(DEFAULT_AI_PRIORITY, 'cloud')
    assert.equal(PREFER_OFFICIAL_CLOUD_BUILD_DEFAULT, true)
  })

  it('env 0/1/own/cloud overrides the constant, including on commercial bakes', () => {
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: '0',
        isCommercial: true,
        defaultPriority: 'cloud',
      }),
      false,
    )
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: 'own',
        isCommercial: true,
        defaultPriority: 'cloud',
      }),
      false,
    )
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: '1',
        isCommercial: true,
        defaultPriority: 'own',
      }),
      true,
    )
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: 'cloud',
        isCommercial: false,
        defaultPriority: 'own',
      }),
      true,
    )
  })

  it('rejects unknown pack-time tokens instead of keeping the repo default', () => {
    assert.equal(parsePreferOfficialCloudEnv(undefined), null)
    assert.equal(parsePreferOfficialCloudEnv(''), null)
    assert.equal(parsePreferOfficialCloudEnv(' own '), false)
    assert.equal(parsePreferOfficialCloudEnv('CLOUD'), true)
    assert.throws(
      () => parsePreferOfficialCloudEnv('local'),
      /VITE_PREFER_OFFICIAL_CLOUD must be 0\|1\|own\|cloud/,
    )
    assert.throws(
      () =>
        resolvePreferOfficialCloudBake({
          env: 'yes',
          isCommercial: true,
        }),
      /VITE_PREFER_OFFICIAL_CLOUD/,
    )
  })

  it('unset env follows the constant only on commercial bakes', () => {
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: undefined,
        isCommercial: true,
        defaultPriority: 'cloud',
      }),
      true,
    )
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: undefined,
        isCommercial: true,
        defaultPriority: 'own',
      }),
      false,
    )
    assert.equal(
      resolvePreferOfficialCloudBake({
        env: undefined,
        isCommercial: false,
        defaultPriority: 'cloud',
      }),
      false,
    )
  })

  it('does not treat a local stub bake as 随造云优先 even if the constant stays cloud', () => {
    assert.equal(
      resolvePreferOfficialCloudBake({
        isCommercial: false,
        defaultPriority: 'cloud',
      }),
      false,
    )
  })
})

describe('vite bake uses the same helper', () => {
  it('vite.config.ts imports resolvePreferOfficialCloudBake', () => {
    const vite = readFileSync(join(here, '../../../vite.config.ts'), 'utf8')
    assert.match(vite, /preferOfficialCloudDefault/)
    assert.match(vite, /resolvePreferOfficialCloudBake/)
    assert.match(vite, /process\.env\.VITE_PREFER_OFFICIAL_CLOUD/)
    assert.doesNotMatch(
      vite,
      /preferOfficialCloudEnv === '0'[\s\S]*\? false[\s\S]*isCommercial/,
    )
    const readme = readFileSync(
      join(here, '../../../apps/mobile-shell/README.md'),
      'utf8',
    )
    const local = readFileSync(
      join(here, '../../../docs/LOCAL_VS_CLOUD.md'),
      'utf8',
    )
    assert.doesNotMatch(
      readme,
      /VITE_PREFER_OFFICIAL_CLOUD=own npm run sync:android/,
    )
    assert.match(readme, /shell:release:ops/)
    assert.match(local, /shell:release:ops/)
  })

  it('android and ios sync keep the pack env and print it', {
    skip:
      !process.env.SEPZOK_ASSEMBLY_ROOT?.trim() ||
      !existsSync(join(here, '../../../scripts/sync-mobile-shell-assets.sh')) ||
      !existsSync(
        join(
          process.env.SEPZOK_ASSEMBLY_ROOT,
          'private/scripts/sync-ios-shell-assets.sh',
        ),
      ),
  }, () => {
    const android = readFileSync(
      join(here, '../../../scripts/sync-mobile-shell-assets.sh'),
      'utf8',
    )
    const ios = readFileSync(
      join(
        process.env.SEPZOK_ASSEMBLY_ROOT!,
        'private/scripts/sync-ios-shell-assets.sh',
      ),
      'utf8',
    )
    assert.match(android, /VITE_PREFER_OFFICIAL_CLOUD/)
    assert.match(ios, /VITE_PREFER_OFFICIAL_CLOUD/)
    assert.doesNotMatch(android, /unset VITE_PREFER_OFFICIAL_CLOUD/)
    assert.doesNotMatch(ios, /unset VITE_PREFER_OFFICIAL_CLOUD/)
  })

})
