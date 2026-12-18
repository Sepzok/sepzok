import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assembly = resolveAssemblyRoot()
const assemblySkip = assembly
  ? false
  : 'Set SEPZOK_ASSEMBLY_ROOT to the assembly checkout (build-asset-kits lives in private scripts).'
const kitsPath = assembly ? join(assembly, 'private/scripts/build-asset-kits.mjs') : ''
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const kits = assemblySkip ? '' : readFileSync(kitsPath, 'utf8')
const stampRunner = readFileSync(join(root, 'scripts/run-packages-stamp.mjs'), 'utf8')
const spaBuild = readFileSync(join(root, 'scripts/run-android-spa-build.mjs'), 'utf8')
const gradle = readFileSync(
  join(root, 'apps/mobile-shell/android/app/build.gradle.kts'),
  'utf8',
)

describe('packages prebuild stamp', () => {
  it('stamps official packs without regenerating art kits', () => {
    const stamp = pkg.scripts['packages:stamp']
    assert.match(stamp, /build-packages\.mjs/)
    assert.match(stamp, /build-agent-constraints\.mjs/)
    assert.match(stamp, /build-asset-kits\.mjs --no-generate/)
    assert.doesNotMatch(stamp, /check-asset-kit-quality/)
    assert.doesNotMatch(stamp, /build-asset-kits\.mjs(?! --no-generate)/)
  })

  it('keeps packages:build as the explicit generate + quality path', () => {
    const full = pkg.scripts['packages:build']
    assert.match(full, /build-asset-kits\.mjs/)
    assert.doesNotMatch(full, /--no-generate/)
    assert.match(full, /check-asset-kit-quality\.mjs/)
  })

  it('vite and APK prebuilds stamp through the skip wrapper, not the generators', () => {
    for (const name of [
      'prebuild',
      'prebuild:android',
      'prebuild:android-player',
      'prebuild:ios',
    ]) {
      assert.equal(pkg.scripts[name], 'node scripts/run-packages-stamp.mjs', name)
      assert.doesNotMatch(pkg.scripts[name], /packages:build/)
      assert.doesNotMatch(pkg.scripts[name], /check-asset-kit-quality/)
    }
    assert.match(stampRunner, /POCKET_SKIP_PACKAGES_STAMP/)
    assert.match(stampRunner, /\['run', 'packages:stamp'\]/)
  })

  it('skips stamp when POCKET_SKIP_PACKAGES_STAMP=1 without running generators', () => {
    const out = execFileSync(process.execPath, [join(root, 'scripts/run-packages-stamp.mjs')], {
      encoding: 'utf8',
      env: { ...process.env, POCKET_SKIP_PACKAGES_STAMP: '1' },
    })
    assert.match(out, /Skipping packages:stamp/)
    assert.doesNotMatch(out, /Generating asset kit/)
  })

  it('android SPA build still typechecks unless release set the skip env', () => {
    assert.equal(pkg.scripts['build:android'], 'node scripts/run-android-spa-build.mjs android')
    assert.equal(
      pkg.scripts['build:android-player'],
      'node scripts/run-android-spa-build.mjs android-player',
    )
    assert.equal(pkg.scripts['build:android-player-cloud'], undefined)
    assert.match(spaBuild, /POCKET_SKIP_ANDROID_TSC/)
    assert.match(spaBuild, /tsc/)
    assert.match(spaBuild, /vite/)
    assert.match(spaBuild, /check-dist-spa-chunks/)
    const skipBranch = spaBuild.indexOf("POCKET_SKIP_ANDROID_TSC !== '1'")
    const tscCall = spaBuild.indexOf("['-b', '--pretty', 'false']")
    assert.ok(skipBranch >= 0 && tscCall > skipBranch)
  })

  it('current tree passes kit source preflight without generating', { skip: assemblySkip }, () => {
    const out = execFileSync(process.execPath, [kitsPath, '--check-sources'], { encoding: 'utf8' })
    assert.match(out, /Asset kit stamp sources OK/)
    assert.doesNotMatch(out, /Generating asset kit/)
  })

  it('checks stamp sources before generators and uses the shared preflight helper', {
    skip: assemblySkip,
  }, () => {
    const checkAt = kits.indexOf("process.argv.includes('--check-sources')")
    const generateAt = kits.indexOf("process.argv.includes('--no-generate')")
    const helperAt = kits.indexOf('collectStampPreflightProblems')
    assert.ok(checkAt > 0 && generateAt > checkAt)
    assert.ok(helperAt > 0 && helperAt < checkAt)
    assert.match(kits, /formatStampPreflightError/)
  })

  it('player-only Gradle assemble does not rebuild the full SPA', () => {
    assert.match(gradle, /playerOnly/)
    assert.match(gradle, /POCKET_SKIP_FULL_WEB_SYNC/)
    assert.match(gradle, /contains\("Player"/)
  })

  it('store flavor packages the store web bundle, not the sideload bundle', () => {
    const start = gradle.indexOf('getByName("store")')
    const end = gradle.indexOf('getByName("', start + 1)
    assert.ok(start > 0 && end > start)
    const block = gradle.slice(start, end)
    assert.match(block, /src\/store\/assets/)
    assert.doesNotMatch(block, /src\/full\/assets/)
  })
})
