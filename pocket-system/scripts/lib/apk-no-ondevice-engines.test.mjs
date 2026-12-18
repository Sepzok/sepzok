import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  copyFileSync,
  readFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const libDir = dirname(fileURLToPath(import.meta.url))
const script = join(libDir, '..', 'check-apk-no-ondevice-engines.sh')
const py = join(libDir, 'apk-no-ondevice-engines.py')

function zipTree(root, outApk, paths) {
  for (const rel of paths) {
    const full = join(root, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, `payload:${rel}`)
  }
  execFileSync('zip', ['-qr', outApk, ...paths], { cwd: root })
}

function runCheck(apk) {
  try {
    return {
      code: 0,
      out: execFileSync('bash', [script, apk], { encoding: 'utf8' }),
    }
  } catch (err) {
    return {
      code: err.status ?? 1,
      out: `${err.stdout ?? ''}${err.stderr ?? ''}`,
    }
  }
}

describe('apk-no-ondevice-engines', () => {
  it('passes a clean APK', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-clean-'))
    try {
      const apk = join(dir, 'clean.apk')
      zipTree(dir, apk, ['assets/index.html', 'classes.dex'])
      const { code, out } = runCheck(apk)
      assert.equal(code, 0, out)
      assert.match(out, /ok: no on-device/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails on shipped engine .so and nested player-template', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-fat-'))
    try {
      const innerRoot = join(dir, 'inner')
      mkdirSync(innerRoot, { recursive: true })
      const inner = join(dir, 'player-template.apk')
      zipTree(innerRoot, inner, ['lib/arm64-v8a/libsepzok_llm.so'])

      const outerRoot = join(dir, 'outer')
      mkdirSync(join(outerRoot, 'lib/arm64-v8a'), { recursive: true })
      mkdirSync(join(outerRoot, 'assets'), { recursive: true })
      mkdirSync(join(outerRoot, 'native/lib/osx-aarch64/cpu'), { recursive: true })
      writeFileSync(join(outerRoot, 'lib/arm64-v8a/libsepzok_image.so'), 'x')
      copyFileSync(inner, join(outerRoot, 'assets/player-template.apk'))
      writeFileSync(join(outerRoot, 'native/lib/osx-aarch64/cpu/libtokenizers.dylib'), 'y')
      const outer = join(dir, 'fat.apk')
      execFileSync(
        'zip',
        [
          '-qr',
          outer,
          'lib/arm64-v8a/libsepzok_image.so',
          'assets/player-template.apk',
          'native/lib/osx-aarch64/cpu/libtokenizers.dylib',
        ],
        { cwd: outerRoot },
      )
      const { code, out } = runCheck(outer)
      assert.equal(code, 1, out)
      assert.match(out, /libsepzok_image\.so/)
      assert.match(out, /libsepzok_llm\.so/)
      assert.match(out, /libtokenizers\.dylib/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('flags any lib*_image.so without naming retired eng ids in the checker', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-legacy-'))
    try {
      const apk = join(dir, 'legacy.apk')
      zipTree(dir, apk, ['lib/arm64-v8a/liblegacy_image.so'])
      const { code, out } = runCheck(apk)
      assert.equal(code, 1, out)
      assert.match(out, /liblegacy_image\.so/)
      const checker = readFileSync(join(libDir, 'apk-no-ondevice-engines.py'), 'utf8')
      assert.doesNotMatch(checker, /zaoget|pocket/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('flags desktop JNA natives but not .class', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-jna-'))
    try {
      const apk = join(dir, 'jna.apk')
      zipTree(dir, apk, [
        'com/sun/jna/darwin-aarch64/libjnidispatch.jnilib',
        'com/sun/jna/Structure.class',
      ])
      const { code, out } = runCheck(apk)
      assert.equal(code, 1, out)
      assert.match(out, /libjnidispatch\.jnilib/)
      assert.doesNotMatch(out, /Structure\.class/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('prints usage when called without args', () => {
    let code = 0
    let out = ''
    try {
      out = execFileSync('python3', [py], { encoding: 'utf8' })
    } catch (err) {
      code = err.status ?? 1
      out = `${err.stdout ?? ''}${err.stderr ?? ''}`
    }
    assert.equal(code, 2)
    assert.match(out, /usage:/)
  })
})
