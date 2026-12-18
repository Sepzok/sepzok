import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  listLightAppsAtRoot,
  resolveAppsDir,
} from '../src/shared/listApps.mjs'

test('listLightAppsAtRoot reads flat apps/*/meta.json', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-desktop-apps-'))
  fs.mkdirSync(path.join(root, 'apps', 'note-a'), { recursive: true })
  fs.mkdirSync(path.join(root, 'apps', 'note-b'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'apps', 'note-a', 'meta.json'),
    JSON.stringify({ name: '记事本' }),
  )
  fs.writeFileSync(
    path.join(root, 'apps', 'note-b', 'meta.json'),
    JSON.stringify({ name: '计算器', icon: 'calc' }),
  )
  fs.mkdirSync(path.join(root, 'apps', 'empty'), { recursive: true })

  const apps = listLightAppsAtRoot(root)
  assert.equal(apps.length, 2)
  assert.deepEqual(
    apps.map((a) => a.id).sort(),
    ['note-a', 'note-b'],
  )
  assert.equal(apps.find((a) => a.id === 'note-a')?.name, '记事本')
  assert.equal(apps.find((a) => a.id === 'note-b')?.icon, 'calc')
})

test('listLightAppsAtRoot reads macOS workspaces/<applied>/apps', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-desktop-ws-'))
  fs.writeFileSync(
    path.join(root, 'workspace.json'),
    JSON.stringify({ applied: 'anonymous' }),
  )
  const appsDir = path.join(root, 'workspaces', 'anonymous', 'apps')
  fs.mkdirSync(path.join(appsDir, 'mac-note'), { recursive: true })
  fs.mkdirSync(path.join(appsDir, 'mac-note::preview'), { recursive: true })
  fs.writeFileSync(
    path.join(appsDir, 'mac-note', 'meta.json'),
    JSON.stringify({ name: 'Mac 记事' }),
  )
  fs.writeFileSync(
    path.join(appsDir, 'mac-note::preview', 'meta.json'),
    JSON.stringify({ name: '预览应跳过' }),
  )
  // Flat apps/ must not win when workspaces/ exists.
  fs.mkdirSync(path.join(root, 'apps', 'flat-only'), { recursive: true })
  fs.writeFileSync(
    path.join(root, 'apps', 'flat-only', 'meta.json'),
    JSON.stringify({ name: '扁平' }),
  )

  assert.equal(resolveAppsDir(root), appsDir)
  const apps = listLightAppsAtRoot(root)
  assert.deepEqual(
    apps.map((a) => a.id),
    ['mac-note'],
  )
  assert.equal(apps[0]?.name, 'Mac 记事')
})

test('listLightAppsAtRoot fails visibly when root missing', () => {
  assert.throws(
    () => listLightAppsAtRoot(path.join(os.tmpdir(), 'no-such-sepzok-data-xyz')),
    /数据目录不存在/,
  )
})
