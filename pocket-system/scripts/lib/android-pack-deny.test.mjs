import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  helpDocAssetViolation,
  isAllowedHelpDocAssetRel,
  stripHelpDocAssets,
  violationsInApk,
  violationsInDir,
} from './android-pack-deny.mjs'
import { writeZipEntries, ZIP_STORED } from './apk-zip.mjs'

const libDir = dirname(fileURLToPath(import.meta.url))
const checkScript = join(libDir, '..', 'check-android-pack-deny.mjs')

function zipApk(outPath, files) {
  const buf = writeZipEntries(
    Object.entries(files).map(([name, data]) => ({
      name,
      method: ZIP_STORED,
      data: Buffer.from(data),
    })),
  )
  writeFileSync(outPath, buf)
}

describe('android-pack-deny allowlist', () => {
  it('allows only illustrated.json under help/doc_assets', () => {
    assert.equal(isAllowedHelpDocAssetRel('zh-CN/home/illustrated.json'), true)
    assert.equal(isAllowedHelpDocAssetRel('illustrated.json'), true)
    assert.equal(isAllowedHelpDocAssetRel('zh-CN/home/body.html'), false)
    assert.equal(isAllowedHelpDocAssetRel('zh-CN/home/videos/00.webm'), false)
    assert.equal(isAllowedHelpDocAssetRel('zh-CN/home/videos/00.webm', { media: true }), true)
    assert.equal(
      isAllowedHelpDocAssetRel('zh-CN/home/screenshots/a.png', { media: true }),
      true,
    )
    assert.equal(
      isAllowedHelpDocAssetRel('zh-CN/home/site/videos/00.webm', { media: true }),
      false,
    )
    assert.equal(
      isAllowedHelpDocAssetRel('zh-CN/home/site/videos/00.webm'),
      false,
    )
    assert.equal(
      helpDocAssetViolation(
        'assets/help/doc_assets/zh-CN/home/illustrated.json',
      ),
      null,
    )
    assert.match(
      helpDocAssetViolation(
        'assets/help/doc_assets/zh-CN/home/videos/00-overview.webm',
      ) || '',
      /not on install allowlist/,
    )
    assert.equal(helpDocAssetViolation('assets/assets/index.js'), null)
  })

  it('strip leaves only illustrated.json; assert fails before strip', async () => {
    const root = mkdtempSync(join(tmpdir(), 'pack-deny-dir-'))
    try {
      const article = join(root, 'help/doc_assets/zh-CN/demo')
      mkdirSync(join(article, 'videos'), { recursive: true })
      mkdirSync(join(article, 'site/videos'), { recursive: true })
      mkdirSync(join(article, 'screenshots'), { recursive: true })
      writeFileSync(join(article, 'illustrated.json'), '{"steps":[]}\n')
      writeFileSync(join(article, 'body.html'), '<p>x</p>\n')
      writeFileSync(join(article, 'videos/00-overview.webm'), 'webm')
      writeFileSync(join(article, 'site/videos/00-overview.webm'), 'webm')
      writeFileSync(join(article, 'screenshots/a.png'), 'png')

      const before = await violationsInDir(root)
      assert.ok(before.length >= 3, before.join('\n'))
      assert.ok(before.some((line) => line.includes('.webm')))
      assert.ok(before.some((line) => line.includes('body.html')))

      const { removed } = await stripHelpDocAssets(root)
      assert.ok(removed >= 4, `removed=${removed}`)
      const after = await violationsInDir(root)
      assert.deepEqual(after, [])
      assert.equal(
        readFileSync(join(article, 'illustrated.json'), 'utf8'),
        '{"steps":[]}\n',
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('fails APK with help webm and nested player-template help media', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-deny-apk-'))
    try {
      const inner = join(dir, 'player-template.apk')
      zipApk(inner, {
        'assets/help/doc_assets/en/x/videos/00.webm': 'nested-webm',
      })
      const outer = join(dir, 'host.apk')
      zipApk(outer, {
        'assets/index.html': '<html></html>',
        'assets/help/doc_assets/zh-CN/a/illustrated.json': '{}',
        'assets/help/doc_assets/zh-CN/a/videos/00-overview.webm': 'webm',
        'assets/player-template.apk': readFileSync(inner),
      })
      const hits = await violationsInApk(outer)
      assert.ok(hits.some((line) => line.includes('00-overview.webm')), hits.join('\n'))
      assert.ok(hits.some((line) => line.includes('player-template')), hits.join('\n'))
      assert.ok(
        hits.every((line) => !line.includes('illustrated.json')),
        hits.join('\n'),
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('CLI --strip-and-assert and --apk match library', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-deny-cli-'))
    try {
      const article = join(dir, 'help/doc_assets/zh-CN/demo')
      mkdirSync(join(article, 'videos'), { recursive: true })
      writeFileSync(join(article, 'illustrated.json'), '{}\n')
      writeFileSync(join(article, 'videos/x.webm'), 'webm')
      execFileSync('node', [checkScript, '--strip-and-assert', dir], {
        encoding: 'utf8',
      })
      const after = execFileSync('node', [checkScript, '--assert', dir], {
        encoding: 'utf8',
      })
      assert.match(after, /OK/)

      const apk = join(dir, 'dirty.apk')
      zipApk(apk, {
        'assets/help/doc_assets/zh-CN/demo/videos/x.webm': 'webm',
      })
      let failed = false
      try {
        execFileSync('node', [checkScript, '--apk', apk], { encoding: 'utf8' })
      } catch (err) {
        failed = true
        assert.match(`${err.stderr || ''}${err.stdout || ''}`, /not on install allowlist/)
      }
      assert.equal(failed, true)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
