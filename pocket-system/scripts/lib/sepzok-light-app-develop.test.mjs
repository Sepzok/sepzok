import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import {
  applyLightAppDevelopSend,
  readActiveLightApp,
  resolveActiveLightApp,
  writeActiveLightApp,
  writeDevelopSession,
} from './sepzok-light-app-develop.mjs'

const dirs = []

afterEach(() => {
  while (dirs.length) {
    const dir = dirs.pop()
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-develop-'))
  dirs.push(dir)
  return dir
}

function seedApp(root, id, name) {
  const appDir = join(root, 'apps', id)
  mkdirSync(join(appDir, 'files'), { recursive: true })
  writeFileSync(join(appDir, 'meta.json'), JSON.stringify({ name, icon: 'note' }))
  writeFileSync(join(appDir, 'files', 'index.html'), '<!doctype html><title>t</title>')
  return appDir
}

describe('sepzok-light-app-develop', () => {
  it('writeActiveLightApp resolves paths from appId only', () => {
    const root = tmp()
    seedApp(root, 'piano-1', '钢琴曲创作')
    const active = writeActiveLightApp(root, 'piano-1')
    assert.equal(active.appId, 'piano-1')
    assert.equal(active.name, '钢琴曲创作')
    assert.ok(active.filesDir.endsWith(join('apps', 'piano-1', 'files')))
    assert.equal(readActiveLightApp(root)?.appId, 'piano-1')
  })

  it('rejects path-like appId', () => {
    const root = tmp()
    assert.throws(() => resolveActiveLightApp(root, '../etc'), /invalid appId/)
  })

  it('applyLightAppDevelopSend uses library cwd for sepzok:mine', () => {
    const root = tmp()
    seedApp(root, 'a1', '应用甲')
    writeDevelopSession(root, {
      mineActive: true,
      scope: 'sepzok:mine',
      cwd: root,
    })
    writeActiveLightApp(root, 'a1')
    const out = applyLightAppDevelopSend({
      prompt: '不要每次都重新下载',
      cwd: root,
      dataRoot: root,
    })
    assert.equal(out.ok, true)
    assert.equal(out.cwd, root)
    // Project conversation: active run app must not author-prefix the send.
    assert.equal(out.prompt, '不要每次都重新下载')
  })

  it('applyLightAppDevelopSend uses filesDir for sepzok:app scope', () => {
    const root = tmp()
    seedApp(root, 'a1', '应用甲')
    const active = writeActiveLightApp(root, 'a1')
    writeDevelopSession(root, {
      mineActive: true,
      scope: 'sepzok:app:a1',
      cwd: active.filesDir,
      appId: 'a1',
    })
    const out = applyLightAppDevelopSend({
      prompt: '改首页',
      cwd: active.filesDir,
      dataRoot: root,
    })
    assert.equal(out.ok, true)
    assert.equal(out.cwd, active.filesDir)
    assert.match(out.prompt, /filesDir:/)
  })

  it('applyLightAppDevelopSend fails when sidecar cwd mismatches resolved filesDir', () => {
    const root = tmp()
    seedApp(root, 'a1', '应用甲')
    writeActiveLightApp(root, 'a1')
    writeDevelopSession(root, {
      mineActive: true,
      scope: 'sepzok:app:a1',
      cwd: root,
      appId: 'a1',
    })
    const out = applyLightAppDevelopSend({
      prompt: '改',
      cwd: root,
      dataRoot: root,
    })
    assert.equal(out.ok, false)
    assert.match(out.error, /不一致/)
  })

  it('applyLightAppDevelopSend fails when send cwd mismatches scope', () => {
    const root = tmp()
    seedApp(root, 'a1', '应用甲')
    writeDevelopSession(root, {
      mineActive: true,
      scope: 'sepzok:mine',
      cwd: root,
    })
    writeActiveLightApp(root, 'a1')
    const out = applyLightAppDevelopSend({
      prompt: '改',
      cwd: '/Users/me/cedar',
      dataRoot: root,
    })
    assert.equal(out.ok, false)
    assert.match(out.error, /发送 cwd/)
  })

  it('applyLightAppDevelopSend fails without selection when mineActive library needs app prefix', () => {
    const root = tmp()
    writeDevelopSession(root, {
      mineActive: true,
      scope: 'sepzok:mine',
      cwd: root,
    })
    const out = applyLightAppDevelopSend({
      prompt: '改一下',
      cwd: root,
      dataRoot: root,
    })
    // Library mine without active app: still allowed (cwd = dataRoot, no prefix).
    assert.equal(out.ok, true)
    assert.equal(out.cwd, root)
    assert.equal(out.prompt, '改一下')
  })

  it('leaves cedar cwd alone when mineActive is false and no scope', () => {
    const root = tmp()
    seedApp(root, 'a1', '应用甲')
    writeDevelopSession(root, { mineActive: false, scope: null, cwd: null })
    writeActiveLightApp(root, 'a1')
    const out = applyLightAppDevelopSend({
      prompt: '改一下',
      cwd: '/Users/me/cedar',
      dataRoot: root,
    })
    assert.equal(out.ok, true)
    assert.equal(out.cwd, '/Users/me/cedar')
    assert.equal(out.prompt, '改一下')
  })
})
