/**
 * 16 KB ELF gate applies to 64-bit ABIs only (arm64-v8a / x86_64).
 * 32-bit vendor libs in a CN store fat APK must not fail the check.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  copyFileSync,
  existsSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const libDir = dirname(fileURLToPath(import.meta.url))
const root = join(libDir, '../..')
const script = join(root, 'scripts/check-apk-elf-16kb.sh')

function zipPaths(dir, outApk, paths) {
  execFileSync('zip', ['-qr', outApk, ...paths], { cwd: dir })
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

function findCachedSo(abi, name) {
  const base = join(homedir(), '.gradle/caches')
  if (!existsSync(base)) return ''
  try {
    return execFileSync(
      'find',
      [base, '-path', `*/jni/${abi}/${name}`, '-type', 'f'],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    )
      .trim()
      .split('\n')
      .find(Boolean) || ''
  } catch {
    return ''
  }
}

describe('check-apk-elf-16kb 64-bit scope', () => {
  it('script only scans arm64-v8a and x86_64 paths', () => {
    const src = execFileSync('cat', [script], { encoding: 'utf8' })
    assert.match(src, /lib\/arm64-v8a/)
    assert.match(src, /lib\/x86_64/)
    assert.match(src, /armeabi-v7a \/ x86 stay/)
  })

  it('passes when APK only has armeabi-v7a libs (ignored)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'elf16k-v7a-'))
    const apk = join(dir, 'app.apk')
    try {
      mkdirSync(join(dir, 'lib/armeabi-v7a'), { recursive: true })
      writeFileSync(join(dir, 'lib/armeabi-v7a/libdummy.so'), 'not-checked')
      zipPaths(dir, apk, ['lib/armeabi-v7a/libdummy.so'])
      const { code, out } = runCheck(apk)
      assert.equal(code, 0, out)
      assert.match(out, /0 64-bit libraries/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fat APK: unaligned v7a does not fail when arm64 libs are aligned', () => {
    const arm64 = findCachedSo('arm64-v8a', 'libumeng-spy.so')
    const v7a = findCachedSo('armeabi-v7a', 'libumeng-spy.so')
    assert.ok(arm64, 'need gradle-cache arm64 libumeng-spy.so')
    assert.ok(v7a, 'need gradle-cache armeabi-v7a libumeng-spy.so')

    const dir = mkdtempSync(join(tmpdir(), 'elf16k-fat-'))
    const apk = join(dir, 'app.apk')
    try {
      mkdirSync(join(dir, 'lib/arm64-v8a'), { recursive: true })
      mkdirSync(join(dir, 'lib/armeabi-v7a'), { recursive: true })
      copyFileSync(arm64, join(dir, 'lib/arm64-v8a/libumeng-spy.so'))
      copyFileSync(v7a, join(dir, 'lib/armeabi-v7a/libumeng-spy.so'))
      zipPaths(dir, apk, [
        'lib/arm64-v8a/libumeng-spy.so',
        'lib/armeabi-v7a/libumeng-spy.so',
      ])
      const { code, out } = runCheck(apk)
      assert.equal(code, 0, out)
      assert.match(out, /16 KB aligned/)
      assert.doesNotMatch(out, /armeabi-v7a/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
