import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { PocketApp } from '../types.ts'
import {
  castDisplayMenuOn,
  registerCastBridge,
  type CastBridge,
} from './castBridge.ts'
import { buildOrganizeAppActionSheetItems } from './library/appsManageSheet.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const bridge: CastBridge = {
  hostViewId: 'display-cast',
  DisplayCastView: () => null,
  setDisplayCastIntent: () => {},
  beginDisplayCast: () => ({}),
  finishDisplayCast: () => {},
  peekDisplayCastIntent: () => ({}),
  classifyDisplayScanPayload: () => ({ kind: 'unknown' }),
}

const app = {
  id: 'a',
  name: 'A',
  description: '',
  files: {},
  entry: 'index.html',
  messages: [],
  createdAt: 0,
  updatedAt: 0,
} as PocketApp

function sheetIds(canCastDisplay: boolean): string[] {
  return buildOrganizeAppActionSheetItems({
    app,
    labels: {
      open: '打开',
      edit: '修改',
      delete: '删除',
      category: '分类',
      favorite: '收藏',
      shareMine: '',
      pin: '添加到主屏幕',
      reposition: '调整位置',
      rename: '重命名',
      setIcon: '图标',
      export: '导出文件',
      copy: '复制',
      share: '分享到…',
      packApk: '生成安装包',
      exportWeb: '导出网页',
      importBackup: '导入数据备份',
      castDisplay: '投到大屏',
      officialRepair: '官方修复',
      reportApp: '反馈',
      createPrompt: '蓝图',
      permissions: '权限',
      inspectCode: '代码',
      inspectData: '数据',
      groupUse: '使用',
      groupLook: '外观',
      groupOrganize: '整理',
      groupShare: '分享',
      groupFeedback: '反馈',
      groupInspect: '检查',
      groupDanger: '危险',
    },
    canCastDisplay,
    packApkReady: false,
    allowReposition: false,
    advancedInspect: false,
    onPermissions: () => {},
    onInspect: () => {},
    run: () => {},
  }).map((item) => item.id)
}

describe('cast display menu follows the plugin bridge', () => {
  it('stays off until the cast plugin registers, then drops when it unregisters', () => {
    assert.equal(castDisplayMenuOn(), false)
    assert.equal(sheetIds(true).includes('castDisplay'), false)
    const drop = registerCastBridge(bridge)
    try {
      assert.equal(castDisplayMenuOn(), true)
      assert.equal(sheetIds(true).includes('castDisplay'), true)
      assert.equal(sheetIds(false).includes('castDisplay'), false)
    } finally {
      drop()
    }
    assert.equal(castDisplayMenuOn(), false)
    assert.equal(sheetIds(true).includes('castDisplay'), false)
  })

  it('home and library menus read the bridge; the shell passes the action only then', () => {
    const swipe = read('../app/HostSwipePage.tsx')
    const library = read('../views/LibraryView.tsx')
    const sheet = read('./library/appsManageSheet.ts')
    assert.match(swipe, /useCastDisplayMenuOn\(\)/)
    assert.match(swipe, /onCastToDisplay=\{castMenuOn \? castAppToDisplay : undefined\}/)
    assert.doesNotMatch(swipe, /onCastToDisplay=\{\(app\) =>/)
    assert.match(library, /castDisplayMenuOn\(\)/)
    assert.match(sheet, /input\.canCastDisplay && castDisplayMenuOn\(\)/)
  })
})
