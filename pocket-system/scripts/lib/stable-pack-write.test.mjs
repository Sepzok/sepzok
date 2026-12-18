import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  mergeOfficialCatalogApps,
  samePackPayload,
  sha256Hex,
  stampOfficialCatalogSha256,
  withCatalogSha256,
  withStableExportedAt,
  writeTextIfChanged,
} from './stable-pack-write.mjs'

describe('stable pack write', () => {
  it('treats packs with different exportedAt as the same payload', () => {
    const a = {
      format: 'zaoget-app',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      app: { name: '提醒演示', files: { 'index.html': '<p>a</p>' } },
    }
    const b = { ...a, exportedAt: '2026-08-19T12:00:00.000Z' }
    assert.equal(samePackPayload(a, b), true)
    assert.equal(samePackPayload(a, { ...a, app: { ...a.app, name: 'x' } }), false)
  })

  it('reuses the on-disk exportedAt when the app body is unchanged', () => {
    const prev = {
      format: 'zaoget-app',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      app: { name: '提醒演示' },
    }
    const next = withStableExportedAt(
      { ...prev, exportedAt: '2026-08-19T12:00:00.000Z' },
      JSON.stringify(prev),
    )
    assert.equal(next.exportedAt, '2026-01-01T00:00:00.000Z')
  })

  it('skips write when file contents already match', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stable-pack-'))
    const file = path.join(dir, 'a.json')
    fs.writeFileSync(file, 'hello\n')
    const firstMtime = fs.statSync(file).mtimeMs
    assert.equal(writeTextIfChanged(file, 'hello\n'), false)
    assert.equal(fs.statSync(file).mtimeMs, firstMtime)
    assert.equal(writeTextIfChanged(file, 'hello2\n'), true)
    assert.equal(fs.readFileSync(file, 'utf8'), 'hello2\n')
  })

  it('merges catalog updates without dropping extra apps', () => {
    const existing = [
      { id: 'hello-official', name: '官方示例：你好' },
      { id: 'demo-home-info', name: '首页信息栏演示' },
      { id: 'webgl-lite', name: '3D 轻量场景演示' },
    ]
    const updates = [
      { id: 'hello-official', name: '官方示例：你好' },
      { id: 'demo-remind', name: '提醒演示' },
    ]
    const merged = mergeOfficialCatalogApps(existing, updates)
    assert.deepEqual(
      merged.map((row) => row.id),
      ['hello-official', 'demo-home-info', 'webgl-lite', 'demo-remind'],
    )
    assert.equal(merged.find((row) => row.id === 'webgl-lite')?.name, '3D 轻量场景演示')
  })

  it('keeps a published catalog version when the packer still emits 1.0.0', () => {
    const existing = [{ id: 'weixin-desk', name: '店招', version: '1.1.2' }]
    const updates = [{ id: 'weixin-desk', name: '店招', version: '1.0.0', file: 'weixin-desk.sepzok.json' }]
    const merged = mergeOfficialCatalogApps(existing, updates)
    assert.equal(merged[0].version, '1.1.2')
    assert.equal(merged[0].file, 'weixin-desk.sepzok.json')
  })

  it('keeps a published sha256 when a later writer omits it', () => {
    const sha = 'a'.repeat(64)
    const existing = [
      { id: 'openclaw-weixin', name: '电脑会话', sha256: sha },
    ]
    const updates = [
      { id: 'openclaw-weixin', name: '电脑会话', version: '1.4.0' },
    ]
    const merged = mergeOfficialCatalogApps(existing, updates)
    assert.equal(merged[0].sha256, sha)
  })

  it('stamps catalog sha256 from pack bytes so install can verify', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'official-sha-'))
    const body = '{"format":"sepzok-app","version":1,"app":{"name":"口信"}}\n'
    fs.writeFileSync(path.join(dir, 'weixin-chat.sepzok.json'), body)
    const stamped = stampOfficialCatalogSha256(
      [{ id: 'weixin-chat', file: 'weixin-chat.sepzok.json', kind: 'app' }],
      dir,
    )
    assert.equal(stamped[0].sha256, sha256Hex(body))
    assert.equal(stamped[0].sha256.length, 64)
    const row = withCatalogSha256({ id: 'x', file: 'x.sepzok.json' }, body)
    assert.equal(row.sha256, stamped[0].sha256)
  })
})
