import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import type { PocketApp, PocketPackage } from '../types.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  buildOfficialHomeApp,
  mergeOfficialApp,
  officialInstallButtonLabel,
  officialInstallSuccessMessage,
  resolveOfficialKind,
} from './officialInstallHelpers.ts'

function sampleAppPkg(overrides?: Partial<PocketPackage['app']>): PocketPackage {
  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app: {
      name: '今日工作台',
      description: 'desc',
      entry: 'index.html',
      files: {
        'index.html': '<!doctype html><html><body>wb</body></html>',
      },
      messages: [],
      role: 'app',
      presetId: 'today-workbench',
      ...overrides,
    },
  }
}

describe('officialInstall helpers', () => {
  beforeEach(() => {
    setLocaleForTests('zh-CN')
  })

  it('resolveOfficialKind prefers meta then package shape', () => {
    const appRaw = JSON.stringify(sampleAppPkg())
    assert.equal(resolveOfficialKind(appRaw), 'app')
    assert.equal(resolveOfficialKind(appRaw, 'home'), 'home')

    const homeRaw = JSON.stringify(
      sampleAppPkg({ role: 'home', presetId: 'home-v1', name: '今日随造' }),
    )
    assert.equal(resolveOfficialKind(homeRaw), 'home')

    const skinRaw = JSON.stringify({
      format: 'sepzap-skin',
      version: 1,
      skin: { id: 'user_x', label: 'x' },
    })
    assert.equal(resolveOfficialKind(skinRaw), 'skin')
    assert.equal(resolveOfficialKind(skinRaw, 'app'), 'app')
  })

  it('mergeOfficialApp keeps id and messages', () => {
    const existing: PocketApp = {
      id: 'app-keep',
      name: '旧名',
      description: '旧',
      files: { 'index.html': 'old' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
      createdAt: 10,
      updatedAt: 10,
      role: 'app',
      presetId: 'today-workbench',
    }
    const pkg = sampleAppPkg({ name: '新名', description: '新描述' })
    const next = mergeOfficialApp(existing, pkg)
    assert.equal(next.id, 'app-keep')
    assert.equal(next.name, '新名')
    assert.equal(next.description, '新描述')
    assert.equal(next.messages.length, 1)
    assert.equal(next.createdAt, 10)
    assert.ok(next.updatedAt >= 10)
    assert.equal(next.files['index.html']?.includes('wb'), true)
  })

  it('buildOfficialHomeApp uses stable home id', () => {
    const pkg = sampleAppPkg({
      role: 'home',
      presetId: 'home-v2',
      name: '仪表盘宫格',
      files: {
        'index.html': '<!doctype html><html><body>v2</body></html>',
        'main.js': 'console.log(1)',
      },
    })
    const home = buildOfficialHomeApp(pkg, undefined)
    assert.equal(home.id, 'sepzok-home-v2')
    assert.equal(home.role, 'home')
    assert.equal(home.presetId, 'home-v2')
    assert.equal(home.files['main.js'], 'console.log(1)')
  })

  it('button and success copy by kind', () => {
    setLocaleForTests('zh-CN')
    assert.equal(officialInstallButtonLabel('app'), '安装到本机')
    assert.equal(officialInstallButtonLabel('home'), '安装为场景')
    assert.equal(officialInstallButtonLabel('skin'), '安装外观')
    assert.match(
      officialInstallSuccessMessage({
        kind: 'app',
        app: {
          id: 'a',
          name: 'X',
          description: '',
          files: {},
          entry: 'index.html',
          messages: [],
          createdAt: 1,
          updatedAt: 1,
          role: 'app',
        },
        updated: true,
      }),
      /已更新/,
    )
    assert.match(
      officialInstallSuccessMessage({
        kind: 'home',
        app: {
          id: 'sepzok-home-v1',
          name: '今日随造',
          description: '',
          files: {},
          entry: 'index.html',
          messages: [],
          createdAt: 1,
          updatedAt: 1,
          role: 'home',
          presetId: 'home-v1',
        },
        skinId: 'hum',
      }),
      /已安装官方场景/,
    )
  })
})
