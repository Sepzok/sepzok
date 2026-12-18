import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
import {
  checkIosAndroidVersionAlign,
  parseAndroidGradleVersion,
  parseIosPbxprojVersion,
  rewriteIosInfoPlistVersion,
  rewriteIosPbxprojVersion,
  applyIosShellVersion,
} from './ios-shell-version.mjs'

describe('ios-shell-version', () => {
  it('parses android and ios versions', () => {
    const android = parseAndroidGradleVersion(
      '    versionCode = 356\n    versionName = "1.0.356"\n',
    )
    assert.equal(android.versionCode, 356)
    assert.equal(android.versionName, '1.0.356')
    const ios = parseIosPbxprojVersion(
      'CURRENT_PROJECT_VERSION = 285;\nMARKETING_VERSION = 1.0.285;\n',
    )
    assert.equal(ios.versionCode, 285)
    assert.equal(ios.versionName, '1.0.285')
  })

  it('rewrites every MARKETING / CURRENT_PROJECT_VERSION in pbxproj', () => {
    const src = [
      'CURRENT_PROJECT_VERSION = 285;',
      'MARKETING_VERSION = 1.0.285;',
      'CURRENT_PROJECT_VERSION = 285;',
      'MARKETING_VERSION = 1.0.285;',
    ].join('\n')
    const out = rewriteIosPbxprojVersion(src, '1.0.356', 356)
    assert.equal((out.match(/CURRENT_PROJECT_VERSION = 356;/g) || []).length, 2)
    assert.equal((out.match(/MARKETING_VERSION = 1\.0\.356;/g) || []).length, 2)
    assert.doesNotMatch(out, /285/)
  })

  it('rewrites Info.plist short and build versions', () => {
    const src = `<?xml version="1.0"?>
<dict>
	<key>CFBundleShortVersionString</key>
	<string>1.0.285</string>
	<key>CFBundleVersion</key>
	<string>285</string>
</dict>
`
    const out = rewriteIosInfoPlistVersion(src, '1.0.356', 356)
    assert.match(out, /<string>1\.0\.356<\/string>/)
    assert.match(out, /<key>CFBundleVersion<\/key>\s*<string>356<\/string>/)
  })

  it('applyIosShellVersion writes pbxproj and plists', () => {
    const root = mkdtempSync(join(tmpdir(), 'ios-ver-'))
    try {
      const pbx = join(root, 'project.pbxproj')
      const plist = join(root, 'Info.plist')
      writeFileSync(
        pbx,
        'CURRENT_PROJECT_VERSION = 1;\nMARKETING_VERSION = 1.0.1;\n',
      )
      writeFileSync(
        plist,
        [
          '<key>CFBundleShortVersionString</key>',
          '<string>1.0.1</string>',
          '<key>CFBundleVersion</key>',
          '<string>1</string>',
        ].join('\n'),
      )
      applyIosShellVersion({
        versionName: '1.0.356',
        versionCode: 356,
        pbxprojPath: pbx,
        infoPlistPaths: [plist],
      })
      assert.match(readFileSync(pbx, 'utf8'), /CURRENT_PROJECT_VERSION = 356;/)
      assert.match(readFileSync(plist, 'utf8'), /<string>356<\/string>/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('shell:bump does not auto-apply iOS (versions need not match Android)', () => {
    const bump = readFileSync(
      join(repoRoot, 'scripts/bump-mobile-shell-version.sh'),
      'utf8',
    )
    assert.doesNotMatch(
      bump,
      /^\s*node "\$ROOT\/scripts\/apply-ios-shell-version\.mjs"/m,
    )
    assert.match(bump, /apply-ios-shell-version\.mjs/)
  })

  it('checkIosAndroidVersionAlign fails on drift', () => {
    const root = mkdtempSync(join(tmpdir(), 'ios-align-'))
    try {
      const gradle = join(root, 'build.gradle.kts')
      const pbx = join(root, 'project.pbxproj')
      writeFileSync(gradle, '    versionCode = 356\n    versionName = "1.0.356"\n')
      writeFileSync(
        pbx,
        'CURRENT_PROJECT_VERSION = 285;\nMARKETING_VERSION = 1.0.285;\n',
      )
      const bad = checkIosAndroidVersionAlign({
        gradlePath: gradle,
        pbxprojPath: pbx,
      })
      assert.equal(bad.ok, false)
      assert.match(bad.message, /不同/)

      writeFileSync(
        pbx,
        'CURRENT_PROJECT_VERSION = 356;\nMARKETING_VERSION = 1.0.356;\n',
      )
      const good = checkIosAndroidVersionAlign({
        gradlePath: gradle,
        pbxprojPath: pbx,
      })
      assert.equal(good.ok, true)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
