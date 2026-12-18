import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { resolveAssemblyRoot } from '../../../packages/plugin-tools/assembly-root.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')
const assemblyRoot = resolveAssemblyRoot()
const check = join(root, 'scripts/check-elf-16kb-align.sh')

function writeElf64(path: string, align: number): void {
  const buf = Buffer.alloc(120)
  buf.write('\u007fELF', 0, 'ascii')
  buf[4] = 2
  buf[5] = 1
  buf[6] = 1
  buf.writeUInt16LE(3, 16)
  buf.writeUInt16LE(183, 18)
  buf.writeUInt32LE(1, 20)
  buf.writeBigUInt64LE(0n, 24)
  buf.writeBigUInt64LE(64n, 32)
  buf.writeBigUInt64LE(0n, 40)
  buf.writeUInt32LE(0, 48)
  buf.writeUInt16LE(64, 52)
  buf.writeUInt16LE(56, 54)
  buf.writeUInt16LE(1, 56)
  buf.writeUInt32LE(1, 64)
  buf.writeUInt32LE(5, 68)
  buf.writeBigUInt64LE(0n, 72)
  buf.writeBigUInt64LE(0n, 80)
  buf.writeBigUInt64LE(0n, 88)
  buf.writeBigUInt64LE(120n, 96)
  buf.writeBigUInt64LE(120n, 104)
  buf.writeBigUInt64LE(BigInt(align), 112)
  writeFileSync(path, buf)
}

function runCheck(so: string): { status: number; stderr: string } {
  const result = spawnSync('bash', [check, so], { encoding: 'utf8' })
  return { status: result.status ?? 1, stderr: result.stderr || '' }
}

describe('elf 16kb LOAD align check', () => {
  it('rejects 4 KB LOAD align and accepts 16 KB', () => {
    const dir = mkdtempSync(join(tmpdir(), 'elf16kb-'))
    const small = join(dir, 'page4k.so')
    const wide = join(dir, 'page16k.so')
    writeElf64(small, 0x1000)
    writeElf64(wide, 0x4000)
    const fail = runCheck(small)
    assert.notEqual(fail.status, 0)
    assert.match(fail.stderr, /align=4096/)
    const ok = runCheck(wide)
    assert.equal(ok.status, 0)
  })

  it('llm and image engine scripts require 16 KB align and do not skip readelf', () => {
    const llmBuild = readFileSync(join(root, 'scripts/build-sepzok-llm-prebuilt.sh'), 'utf8')
    const imageBuild = readFileSync(join(root, 'scripts/build-sepzok-image-prebuilt.sh'), 'utf8')
    const llmPackPath = assemblyRoot
      ? join(assemblyRoot, 'private/scripts/pack-sepzok-llm-engine.sh')
      : ''
    const imagePackPath = assemblyRoot
      ? join(assemblyRoot, 'private/scripts/pack-sepzok-image-engine.sh')
      : ''
    const llmPack = existsSync(llmPackPath) ? readFileSync(llmPackPath, 'utf8') : null
    const imagePack = existsSync(imagePackPath) ? readFileSync(imagePackPath, 'utf8') : null
    const llmCmake = readFileSync(
      join(root, 'apps/mobile-shell/android/app/src/main/cpp/CMakeLists.txt'),
      'utf8',
    )
    const imageCmake = readFileSync(
      join(root, 'apps/mobile-shell/android/app/src/main/cpp/image/CMakeLists.txt'),
      'utf8',
    )
    const gradle = readFileSync(
      join(root, 'apps/mobile-shell/android/app/build.gradle.kts'),
      'utf8',
    )
    for (const src of [llmBuild, imageBuild]) {
      assert.match(src, /ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON/)
      assert.match(src, /check-elf-16kb-align\.sh/)
      assert.doesNotMatch(src, /if command -v readelf/)
    }
    for (const src of [llmPack, imagePack]) {
      if (!src) continue
      assert.match(src, /check-elf-16kb-align\.sh/)
    }
    assert.match(llmCmake, /max-page-size=16384/)
    assert.match(imageCmake, /max-page-size=16384/)
    assert.match(gradle, /ANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON/)
  })
})
