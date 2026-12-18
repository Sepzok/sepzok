import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  APPS_ACTION_SHEET_IDS,
  APPS_SURFACE_MORE_IDS,
  assembleAppActionSheetItems,
  appsActionSubmenu,
  buildAppsActionItems,
  buildAppsSurfaceMoreItems,
  officialUpdateActionIds,
  omitHeroOfficialUpdates,
  resolveAppsListGesture,
  splitActionSheetItems,
  withAppPermissionsInspectItem,
} from './appsActionItems.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const labels = {
  open: '打开',
  edit: '修改',
  delete: '删除',
  category: '设分类',
  favorite: '收藏',
  shareMine: '共享到我的设备',
  pin: '添加到主屏幕',
  reposition: '改变位置',
  rename: '重命名',
  setIcon: '设置图标',
  export: '导出文件',
  copy: '复制到剪贴板',
  share: '分享到…',
  packApk: '打成安装包',
  exportWeb: '导出网页',
  importBackup: '导入数据备份',
  castDisplay: '投到大屏',
  officialRepair: '送修官方',
  reportApp: '反馈与举报',
  createPrompt: '应用蓝图',
}

describe('buildAppsActionItems', () => {
  it('leads with open and edit; delete is last and not duplicated', () => {
    const items = buildAppsActionItems(labels)
    assert.deepEqual(
      items.slice(0, 2).map((item) => item.id),
      ['open', 'edit'],
    )
    assert.equal(items[0]?.label, '打开')
    assert.equal(items[1]?.label, '修改')
    assert.equal(items[0]?.group, 'use')
    assert.equal(items[1]?.group, 'use')
    assert.equal(items[0]?.group, items[1]?.group)
    assert.equal(items[0]?.priority, true)
    assert.equal(items[1]?.priority, undefined)
    assert.equal(items.at(-1)?.id, 'delete')
    assert.equal(items.at(-1)?.danger, true)
    assert.ok(items.some((item) => item.id === 'rename'))
    assert.ok(items.some((item) => item.id === 'setIcon'))
    assert.ok(!items.some((item) => (item.id as string) === 'archive'))
    assert.deepEqual(
      items.map((item) => item.id),
      [...APPS_ACTION_SHEET_IDS],
    )
    const renameAt = items.findIndex((item) => item.id === 'rename')
    const iconAt = items.findIndex((item) => item.id === 'setIcon')
    assert.ok(renameAt >= 0 && iconAt === renameAt + 1)
    assert.equal(items[renameAt]?.group, 'look')
    assert.equal(items[iconAt]?.group, 'look')
    assert.equal(items[renameAt]?.submenu, undefined)
    assert.equal(items[iconAt]?.submenu, undefined)
    assert.equal(appsActionSubmenu('reposition'), 'organize')
    assert.equal(appsActionSubmenu('rename'), undefined)
  })

  it('apps surface plus menu leads with create, then the other layout, then organize, then inspect', () => {
    const labels = {
      create: '创建应用',
      layoutGrid: '宫格',
      layoutList: '列表',
      categories: '显示分类',
      assistant: '整理助手',
      archived: '回收站 (2)',
      multiSelect: '多选',
      permissions: '权限',
      inspectCode: '查看代码',
    }
    const groupLabels = { organize: '整理', inspect: '检查' }
    const gridItems = buildAppsSurfaceMoreItems(labels, {
      layout: 'grid',
      groupLabels,
    })
    assert.deepEqual(
      gridItems.map((item) => item.id),
      [
        'create',
        'layoutList',
        'multiSelect',
        'categories',
        'assistant',
        'archived',
        'permissions',
        'inspectCode',
      ],
    )
    assert.equal(gridItems[0]?.label, '创建应用')
    assert.equal(gridItems[1]?.label, '列表')
    assert.ok(!gridItems.some((item) => item.id === 'layoutGrid'))
    assert.ok(!gridItems.some((item) => (item.id as string) === 'select'))
    assert.equal(
      gridItems.find((item) => item.id === 'multiSelect')?.group,
      'organize',
    )
    assert.equal(
      gridItems.find((item) => item.id === 'permissions')?.group,
      'inspect',
    )
    assert.equal(
      gridItems.find((item) => item.id === 'inspectCode')?.groupLabel,
      '检查',
    )

    const listItems = buildAppsSurfaceMoreItems(labels, { layout: 'list' })
    assert.deepEqual(
      listItems.map((item) => item.id),
      [
        'create',
        'layoutGrid',
        'multiSelect',
        'categories',
        'assistant',
        'archived',
        'permissions',
        'inspectCode',
      ],
    )
    assert.equal(listItems[1]?.label, '宫格')
    assert.ok(!listItems.some((item) => item.id === 'layoutList'))
    assert.ok(APPS_SURFACE_MORE_IDS.includes('layoutGrid'))
    assert.ok(APPS_SURFACE_MORE_IDS.includes('layoutList'))
    assert.ok(APPS_SURFACE_MORE_IDS.includes('permissions'))
    assert.ok(APPS_SURFACE_MORE_IDS.includes('inspectCode'))
  })

  it('puts uncommon actions in named submenus, not one More dump', () => {
    const items = buildAppsActionItems(labels)
    const { visible, submenus } = splitActionSheetItems(items)
    assert.deepEqual(
      visible.map((item) => item.id),
      ['open', 'edit', 'rename', 'setIcon', 'delete'],
    )
    assert.deepEqual(
      submenus.map((row) => row.id),
      ['organize', 'share', 'feedback'],
    )
    assert.deepEqual(
      submenus.find((row) => row.id === 'organize')?.items.map((item) => item.id),
      ['pin', 'reposition', 'category', 'favorite'],
    )
    assert.deepEqual(
      submenus.find((row) => row.id === 'share')?.items.map((item) => item.id),
      [
        'share',
        'shareMine',
        'packApk',
        'exportWeb',
        'importBackup',
        'castDisplay',
        'export',
        'copy',
        'createPrompt',
      ],
    )
    assert.deepEqual(
      submenus.find((row) => row.id === 'feedback')?.items.map((item) => item.id),
      ['officialRepair', 'reportApp'],
    )
    assert.equal(appsActionSubmenu('inspectCode'), 'inspect')
    assert.equal(appsActionSubmenu('inspectData'), 'inspect')
    assert.equal(appsActionSubmenu('permissions'), 'inspect')
    assert.equal(appsActionSubmenu('open'), undefined)
    assert.equal(appsActionSubmenu('setIcon'), undefined)
    const firstLevel = new Set(visible.map((item) => item.id as string))
    for (const id of [
      'export',
      'copy',
      'officialRepair',
      'category',
      'packApk',
      'exportWeb',
      'importBackup',
      'share',
      'pin',
    ]) {
      assert.ok(!firstLevel.has(id), id)
    }
  })

  it('puts permissions in the inspect submenu even when view-code is off', () => {
    const empty = withAppPermissionsInspectItem(
      [],
      { id: 'permissions' as const, submenu: 'inspect' as const },
    )
    assert.deepEqual(
      empty.map((item) => item.id),
      ['permissions'],
    )
    const assembled = assembleAppActionSheetItems({
      updateItems: [],
      mainItems: buildAppsActionItems(labels),
      inspectItems: withAppPermissionsInspectItem(
        [
          {
            id: 'inspectCode',
            label: '查看代码',
            submenu: 'inspect' as const,
          },
        ],
        {
          id: 'permissions',
          label: '权限',
          submenu: 'inspect' as const,
        },
      ) as unknown as ReturnType<typeof buildAppsActionItems>,
    })
    const { visible, submenus } = splitActionSheetItems(assembled)
    const visibleIds = visible.map((item) => item.id as string)
    const inspectIds =
      submenus
        .find((row) => row.id === 'inspect')
        ?.items.map((item) => item.id as string) ?? []
    assert.ok(!visibleIds.includes('permissions'))
    assert.ok(inspectIds.includes('permissions'))
    assert.ok(inspectIds.includes('inspectCode'))
    assert.ok(visibleIds.includes('rename'))
    assert.ok(visibleIds.includes('setIcon'))
    assert.ok(visibleIds.indexOf('setIcon') < visibleIds.indexOf('delete'))
    assert.equal(
      assembled.filter((item) => (item.id as string) === 'permissions').length,
      1,
    )
    const sheet = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../components/ActionSheet.tsx'),
      'utf8',
    )
    assert.match(sheet, /action-sheet-submenu/)
    assert.match(sheet, /setOpenSubmenu/)
    assert.match(sheet, /'action-sheet-submenu'/)
    assert.match(sheet, /if \(!openSubmenu\) return/)
    assert.match(
      sheet,
      /pushOverlayBack\(\(\) => \{\s*onCloseRef\.current\(\)/,
    )
    assert.match(sheet, /listHasMoreBelow/)
    assert.match(sheet, /action-sheet-more-below/)
    assert.match(sheet, /action-sheet-more-below-mark/)
    assert.match(sheet, /library\.apps\.sheet\.moreBelow/)
    assert.match(sheet, /has-more-below/)
    assert.doesNotMatch(sheet, /action-sheet-more[^-]/)
    assert.doesNotMatch(sheet, /library\.toolbar\.more/)
  })

  it('keeps view code behind the developer inspect toggle', () => {
    const view = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../views/LibraryView.tsx'),
      'utf8',
    )
    const inspect = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        './library/advancedInspect.ts',
      ),
      'utf8',
    )
    assert.match(view, /buildAdvancedInspectActionIds\(advancedInspect\)/)
    assert.match(view, /advancedInspect\s*\?\s*\[[\s\S]*?id: 'inspectCode'/)
    const more = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        './library/appsSurfaceMoreWiring.ts',
      ),
      'utf8',
    )
    assert.match(more, /if \(item\.id === 'inspectCode'\) return input\.advancedInspect/)
    assert.match(view, /id: 'inspectCode'/)
    assert.match(view, /withAppPermissionsInspectItem/)
    assert.match(view, /onOpenLibraryPermissionApp\?\.\(app\.id\)/)
    assert.match(view, /onOpenLibraryPermissionApp\?\.\(actionApp\.id\)/)
    assert.match(view, /AppIconPickerModal/)
    assert.match(view, /id: 'setIcon'/)
    assert.match(view, /setAppIcon/)
    assert.match(view, /ensureIconPaths/)
    const picker = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        '../views/library/AppIconPickerModal.tsx',
      ),
      'utf8',
    )
    assert.match(picker, /listAppIcons/)
    assert.match(picker, /searchIconifyIcons/)
    assert.doesNotMatch(picker, /type="search"/)
    assert.match(
      inspect,
      /return advanced \? \['inspectCode', 'inspectData'\] : \[\]/,
    )
  })

  it('drops hero official-update rows from the detail more menu', () => {
    const items = [
      { id: 'checkOfficialUpdate' },
      { id: 'followOfficialUpdate' },
      { id: 'restorePrevious' },
      { id: 'restoreOlder' },
      { id: 'pin' },
    ]
    assert.deepEqual(
      omitHeroOfficialUpdates(items, {
        showCheck: true,
        showFollow: true,
        showRestorePrevious: true,
      }).map((item) => item.id),
      ['restoreOlder', 'pin'],
    )
    assert.deepEqual(
      omitHeroOfficialUpdates(items, { showCheck: true, showFollow: false }).map(
        (item) => item.id,
      ),
      ['followOfficialUpdate', 'restorePrevious', 'restoreOlder', 'pin'],
    )
  })

  it('keeps open and edit first; updates then inspect before delete', () => {
    assert.deepEqual(
      officialUpdateActionIds({ canCheck: true, needsUpdate: true }),
      ['followOfficialUpdate', 'restorePrevious', 'restoreOlder'],
    )
    assert.deepEqual(
      officialUpdateActionIds({ canCheck: true, needsUpdate: false }),
      ['checkOfficialUpdate', 'restorePrevious', 'restoreOlder'],
    )
    assert.deepEqual(
      officialUpdateActionIds({
        canCheck: false,
        needsUpdate: false,
      }),
      ['restorePrevious', 'restoreOlder'],
    )
    assert.deepEqual(
      officialUpdateActionIds({
        canCheck: false,
        needsUpdate: false,
        offerRestore: false,
      }),
      [],
    )
    const assembled = assembleAppActionSheetItems({
      updateItems: [{ id: 'checkOfficialUpdate' }, { id: 'followOfficialUpdate' }],
      mainItems: [{ id: 'open' }, { id: 'edit' }, { id: 'pin' }, { id: 'delete' }],
      inspectItems: [{ id: 'inspectCode' }],
    })
    assert.deepEqual(
      assembled.map((item) => item.id),
      [
        'open',
        'edit',
        'checkOfficialUpdate',
        'followOfficialUpdate',
        'pin',
        'inspectCode',
        'delete',
      ],
    )
  })

  it('library grid tap opens app; long-press opens action sheet', () => {
    const shelf = read('../views/library/LibraryAppsShelf.tsx')
    assert.match(shelf, /onSelect=\{\(\) => \{[\s\S]*?onOpen\(app\.id\)/)
    assert.doesNotMatch(
      shelf,
      /if \(manageApps\) setActionAppId\(app\.id\)/,
    )
    const lib = read('../views/LibraryView.tsx')
    assert.match(lib, /setActionSheetLockUntilUp\(true\)/)
  })

  it('tap opens; long-press does not enter manage on the apps grid', () => {
    assert.equal(
      resolveAppsListGesture({ selectMode: false, kind: 'tap' }),
      'primary',
    )
    assert.equal(
      resolveAppsListGesture({ selectMode: false, kind: 'long-press' }),
      'ignore',
    )
    assert.equal(
      resolveAppsListGesture({ selectMode: false, manage: true, kind: 'long-press' }),
      'ignore',
    )
    assert.equal(
      resolveAppsListGesture({
        selectMode: false,
        archived: true,
        kind: 'long-press',
      }),
      'enter-select',
    )
    assert.equal(
      resolveAppsListGesture({ selectMode: true, kind: 'tap' }),
      'toggle',
    )
    assert.equal(
      resolveAppsListGesture({ selectMode: true, kind: 'long-press' }),
      'ignore',
    )
  })

  it('apps page long-press enters select while manage is already edit', () => {
    const view = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../views/LibraryView.tsx'),
      'utf8',
    )
    assert.match(view, /resolveAppsListGesture/)
    assert.match(view, /dest === 'enter-select'/)
    assert.doesNotMatch(view, /dest === 'enter-manage'/)
    assert.doesNotMatch(view, /applyTapMode\('edit'\)/)
    assert.match(view, /onEnterSelect=\{onAppLongPress\}/)
    const more = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        './library/appsSurfaceMoreWiring.ts',
      ),
      'utf8',
    )
    assert.match(more, /item\.id === 'multiSelect'/)
    assert.doesNotMatch(view, /onEnterSelect=\{enterSelectWithApp\}/)
  })

  it('library more menu always offers restore, even before extras paint', () => {
    const view = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../views/LibraryView.tsx'),
      'utf8',
    )
    assert.match(view, /officialUpdateMenuItems\(app, extrasReady\)/)
    assert.match(view, /id: 'edit',\s*group: 'use'/s)
    assert.doesNotMatch(
      view,
      /\.\.\.\(extrasReady \? officialUpdateMenuItems\(app\)/,
    )
  })
})
