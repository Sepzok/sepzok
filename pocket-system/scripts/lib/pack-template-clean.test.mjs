import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { scanApkAttribution } from './pack-template-clean.mjs'
import { loadPlayerRuntimePackage } from './player-attribution-rewrite.mjs'

function zipWith(name, text) {
  const dir = mkdtempSync(join(tmpdir(), 'pack-clean-'))
  const file = join(dir, name)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
  const apk = join(dir, 'sample.apk')
  execFileSync('zip', ['-q', apk, name], { cwd: dir })
  return apk
}

const spec = loadPlayerRuntimePackage()

describe('pack template attribution scan', () => {
  it('allows the api, the open-source host, and a download hostname', { skip: spec.hostedHosts.length ? false : 'Set SEPZOK_ASSEMBLY_ROOT: official download hosts come from the assembly shelf' }, () => {
    const apk = zipWith(
      'classes.dex',
      `window.sepzok.ai.chat ${spec.hostSharePackage} ${spec.hostedHosts[0]}`,
    )
    assert.deepEqual(scanApkAttribution(apk), [])
  })

  it('allows the light-app format and connection id', () => {
    const apk = zipWith('classes.dex', 'sepzok-app sepzok-llm .sepzok.json')
    assert.deepEqual(scanApkAttribution(apk), [])
  })

  it('fails when the template package name comes back', () => {
    const apk = zipWith('classes.dex', 'app.sepzok.runtime.MainActivity')
    const hits = scanApkAttribution(apk)
    assert.ok(hits.some((row) => row.includes('sepzok')))
  })

  it('fails a stray publisher word that is not the api', () => {
    const apk = zipWith('assets/note.txt', '由随造发布')
    const hits = scanApkAttribution(apk)
    assert.ok(hits.some((row) => row.includes('随造')))
  })

  it('keeps the unique source and the host BuildConfig on the same names', () => {
    const spec = loadPlayerRuntimePackage()
    const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
    const gradle = readFileSync(
      join(root, 'apps/mobile-shell/android/app/build.gradle.kts'),
      'utf8',
    )
    const rewriter = readFileSync(
      join(
        root,
        'plugins/pack-apk/android/src/main/kotlin/app/sepzok/plugin/pack/PackageRewriter.kt',
      ),
      'utf8',
    )
    const ignore = readFileSync(join(root, '.gitignore'), 'utf8')
    assert.match(gradle, /PLAYER_ALERT_ACTION/)
    assert.match(rewriter, /BuildConfig\.PLAYER_ALERT_ACTION/)
    assert.match(ignore, /player-template\/build\//)
    assert.equal(`${spec.alarmActionPrefix}.alert.FIRE`, 'app.packrun.runtime.alert.FIRE')
    assert.doesNotMatch(gradle, /create\("player"\)/)
  })
})
