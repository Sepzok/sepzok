import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { pluginRouteEnabled } from '../capability/pluginRoutes.assembled.ts'
import { installChannelSlot } from '../capability/query.ts'
import {
  drawPackageKey,
  isDrawDocApp,
  isP2dImportFile,
} from './identity.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

describe('draw library install', () => {
  it('detects draw docs by packageKey prefix', () => {
    assert.equal(isDrawDocApp({ packageKey: 'sepzok-draw.doc:abc' }), true)
    assert.equal(isDrawDocApp({ packageKey: 'sepzok-draw.doc:abc' }), true)
    assert.equal(isDrawDocApp({ packageKey: 'other' }), false)
    assert.equal(isDrawDocApp({}), false)
    assert.equal(isDrawDocApp(null), false)
  })

  it('detects .p2d import files by name or mime', () => {
    assert.equal(isP2dImportFile('icon.p2d.json'), true)
    assert.equal(isP2dImportFile('icon.p2d'), true)
    assert.equal(isP2dImportFile('ICON.P2D'), true)
    assert.equal(isP2dImportFile('icon.bin', 'application/vnd.sepzok-draw+json'), true)
    assert.equal(isP2dImportFile('icon.bin', 'application/vnd.sepzok-draw+json'), true)
    assert.equal(isP2dImportFile('app.sepzok.json'), false)
  })

  it('keys a document by slug and content hash', () => {
    assert.match(drawPackageKey('红点', 'hash9'), /^sepzok-draw\.doc:/)
    assert.match(drawPackageKey('红点', 'hash9'), /hash9$/)
  })

  it('open and deliver stay on DrawView, not iframe', () => {
    const app = readAppSource()
    const router = readFileSync(path.join(here, '../../app/AppRouter.tsx'), 'utf8')
    const library = readFileSync(path.join(here, '../../views/LibraryView.tsx'), 'utf8')
    const discover = readFileSync(path.join(here, '../../views/DiscoverView.tsx'), 'utf8')
    assert.match(app, /isDrawDocApp/)
    assert.match(app, /navigateView\('draw'/)
    assert.match(app, /pluginRouteEnabled\('draw'\)/)
    assert.doesNotMatch(app, /module\.draw/)
    assert.match(router, /pluginRouteEnabled\('draw'\)/)
    assert.doesNotMatch(router, /isHostModuleEnabled\('draw'\)/)
    const storeOff = () => installChannelSlot({ capabilities: { 'module.draw': 'off', 'module.voxel': 'off' } })
    const experimental = () =>
      installChannelSlot({ capabilities: { 'module.draw': 'on', 'module.voxel': 'off' } })
    storeOff()
    assert.equal(pluginRouteEnabled('draw'), false)
    experimental()
    assert.equal(pluginRouteEnabled('draw'), true)
    assert.equal(pluginRouteEnabled('voxel'), false)
    installChannelSlot(null)
    assert.match(app, /pluginRouteEnabled\('voxel'\)/)
    const routeSrc = readFileSync(
      path.join(here, '../../../plugins/module-draw/web/routes.ts'),
      'utf8',
    )
    assert.match(routeSrc, /capability: 'module\.draw'/)
    assert.doesNotMatch(routeSrc, /^\s*import /m)
    const swipe = readFileSync(path.join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    const libraryBlock = swipe.slice(swipe.indexOf("if (view === 'library')"))
    const libPage = libraryBlock.slice(0, libraryBlock.indexOf("if (view === 'settings')"))
    assert.match(
      libPage,
      /onEditApp=\{\(app\) => openStudio\(app, \{ intent: 'edit', openChat: true \}\)\}/,
    )
    assert.doesNotMatch(libPage, /isDrawDocApp/)
    assert.doesNotMatch(libPage, /navigateView\('draw'/)
    assert.match(router, /installDrawDoc/)
    assert.match(router, /readDrawDocFromApp/)
    assert.match(router, /setDrawLaunchAppId\(null\)/)
    assert.doesNotMatch(router, /srcdoc/)
    assert.doesNotMatch(library, /onOpenDraw/)
    assert.match(discover, /isP2dImportFile/)
    assert.match(discover, /installDrawDoc/)
    assert.match(discover, /\.p2d/)
    const drawView = readFileSync(
      path.join(here, '../capability/drawScreen.assembled.tsx'),
      'utf8',
    )
    const drawScreen = readFileSync(
      path.join(here, '../../../plugins/module-draw/web/DrawScreen.tsx'),
      'utf8',
    )
    assert.match(drawView, /HostToast/)
    assert.match(drawView, /kind: 'pocket'/)
    assert.match(drawView, /runDrawHostChat/)
    assert.match(drawScreen, /DrawShell/)
    assert.match(drawScreen, /draw-grant/)
    assert.doesNotMatch(drawScreen, /from ['"][^'"]*\/src\//)
  })
})
