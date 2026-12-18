import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getActor2dPlayerFiles } from './actor2dPlayerApp.ts'
import { getActor2dPlayerRuntimeFiles } from './actor2dPlayerRuntime.ts'
import { ACTOR2D_STUDIO_META, getActor2dStudioFiles } from './actor2dStudioApp.ts'
import { getOfficialTemplate } from '../officialTemplates/catalog.ts'
import { resolveOfficialTemplateFilesFromDisk } from '../officialTemplates/resolveFromDisk.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('actor2d player preset', () => {
  it('host runtime files omit official demo samples', () => {
    const files = getActor2dPlayerRuntimeFiles()
    assert.ok(files['lib/three.min.js'])
    assert.ok(files['lib/actor2dCore.js']?.includes('PocketActor2D'))
    assert.ok(files['main.js']?.includes('actor.bundle.json'))
    assert.equal(files['lib/actor2dSample.js'], undefined)
    assert.equal(files['lib/actor2dAnimeBreath.js'], undefined)
    assert.doesNotMatch(files['index.html'] || '', /actor2dSample|actor2dAnimeBreath/)
    const runtimeSrc = readFileSync(join(here, 'actor2dPlayerRuntime.ts'), 'utf8')
    assert.doesNotMatch(runtimeSrc, /actor2dAnimeBreath|actor2dSample\.generated/)
  })

  it('bundles runtime + sample + three', () => {
    const files = getActor2dPlayerFiles()
    assert.ok(files['index.html']?.includes('actor2dCore.js'))
    assert.ok(files['lib/actor2dCore.js']?.includes('PocketActor2D'))
    assert.ok(files['lib/actor2dSample.js']?.includes('demo.hero'))
    assert.ok(files['lib/actor2dAnimeBreath.js']?.includes('demo.anime.breath'))
    assert.ok(files['main.js']?.includes('playMotion'))
    assert.ok(files['lib/actor2dCore.js']?.includes('PocketActor2DPose'))
    assert.match(files['main.js'] || '', /firstLoopingMotion/)
    assert.match(files['main.js'] || '', /parseP2aText/)
    assert.match(files['main.js'] || '', /showingImported/)
    assert.match(files['main.js'] || '', /sepzap-2d-actor/)
    assert.match(files['index.html'] || '', /id="btnOpen"/)
    assert.match(files['index.html'] || '', /id="fileP2a"/)
    assert.match(files['index.html'] || '', /打开角色/)
    assert.doesNotMatch(files['main.js'] || '', /motionNames = \['idle', 'tap'\]/)
  })

  it('official player is a user demo without Level A/B', () => {
    const files = getActor2dPlayerFiles()
    assert.ok(files['main.js']?.includes('demo.anime.breath'))
    assert.ok(files['main.js']?.includes('demo.hero'))
    assert.doesNotMatch(files['main.js'] || '', /demo\.hero\.grid/)
    assert.doesNotMatch(files['index.html'] || '', /btnMesh|Level [AB]/)
    assert.doesNotMatch(files['main.js'] || '', /Level [AB]|btnMesh|gridMode/)
    assert.match(files['main.js'] || '', /拖一拖会看过来/)
    const meta = getOfficialTemplate('actor2d-player')
    assert.equal(meta?.version, '1.4.1')
    assert.match(meta?.description || '', /打开角色/)
    assert.doesNotMatch(meta?.description || '', /Level [AB]|demo\.hero|Three|\.p2a\.json/)
    const catalogPath = join(here, '../../../vendor/sepzok-samples/catalog.json')
    const packPath = join(here, '../../../vendor/sepzok-samples/actor2d-player.recipe.json')
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
      apps: { id: string; version?: string; sha256?: string; description?: string }[]
    }
    const row = catalog.apps.find((app) => app.id === 'actor2d-player')
    assert.ok(row)
    assert.equal(row?.version, '1.4.1')
    assert.doesNotMatch(row?.description || '', /Level [AB]|demo\.hero|Three/)
    const packBody = readFileSync(packPath, 'utf8')
    const sha = createHash('sha256').update(packBody).digest('hex')
    assert.equal(row?.sha256, sha)
  })

  it('core still skins grid meshes', () => {
    const core = readFileSync(join(here, 'webgl-shared/actor2dCore.js'), 'utf8')
    assert.match(core, /meshLevel=grid/)
    assert.match(core, /gridCellTouchesCutout/)
    assert.match(core, /skinGridPart/)
    assert.match(core, /refreshSkinning/)
  })

  it('registers official template actor2d-player', () => {
    const resolved = resolveOfficialTemplateFilesFromDisk('actor2d-player')
    assert.equal(resolved.meta.id, 'actor2d-player')
    assert.equal(resolved.meta.domain, 'creative')
    assert.ok(resolved.files['lib/actor2dCore.js'])
  })

  it('registers official template actor2d-studio', () => {
    const resolved = resolveOfficialTemplateFilesFromDisk('actor2d-studio')
    assert.equal(resolved.meta.id, 'actor2d-studio')
    assert.equal(resolved.meta.domain, 'creative')
    const files = getActor2dStudioFiles()
    assert.ok(files['lib/p2aPack.js']?.includes('stateToBundle'))
    assert.ok(files['main.js']?.includes('btn-starter-anime'))
    assert.ok(files['lib/actor2dAnimeBreath.js']?.includes('PocketActor2DAnimeBreath'))
    assert.ok(files['lib/actor2dCore.js'])
  })

  it('actor2d-studio is a portrait workbench', () => {
    assert.equal(ACTOR2D_STUDIO_META.preferredOrientation, 'portrait')
    const resolved = resolveOfficialTemplateFilesFromDisk('actor2d-studio')
    assert.equal(resolved.preferredOrientation, 'portrait')
    assert.match(resolved.files['index.html'] || '', /id="btn-starter-anime"/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /id="btn-starter-empty"/)
    assert.match(resolved.files['index.html'] || '', /id="bone-sliders"/)
    assert.match(resolved.files['index.html'] || '', /id="mesh-sliders"/)
    assert.match(resolved.files['index.html'] || '', /id="weight-canvas"/)
    assert.match(resolved.files['index.html'] || '', /id="guide-canvas"/)
    assert.match(
      resolved.files['index.html'] || '',
      /class="stage"[\s\S]*id="weight-canvas"/,
    )
    assert.doesNotMatch(
      resolved.files['index.html'] || '',
      /id="mesh-sliders"[\s\S]*id="weight-canvas"/,
    )
    assert.match(resolved.files['index.html'] || '', /id="btn-more"[^>]*>选项</)
    assert.match(resolved.files['index.html'] || '', /id="btn-export"/)
    assert.match(
      resolved.files['index.html'] || '',
      /id="more-pop"[\s\S]*id="btn-preview"[\s\S]*id="btn-help"/,
    )
    const html = resolved.files['index.html'] || ''
    const morePop = html.slice(html.indexOf('id="more-pop"'), html.indexOf('id="btn-export"'))
    assert.doesNotMatch(morePop, /id="btn-export"/)
    assert.match(html, /class="export-btn" id="btn-export"/)
    assert.match(resolved.files['index.html'] || '', /id="btn-share"[^>]*hidden/)
    assert.match(resolved.files['index.html'] || '', /id="btn-save"[^>]*hidden/)
    assert.doesNotMatch(
      resolved.files['index.html'] || '',
      /class="dock-rail-tools"[\s\S]*id="btn-help"/,
    )
    assert.doesNotMatch(
      resolved.files['index.html'] || '',
      /class="dock-rail-tools"[\s\S]*id="btn-preview"/,
    )
    assert.doesNotMatch(resolved.files['index.html'] || '', /id="btn-back"/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /id="tab-layers"|id="panel-layers"|id="tab-bones"|id="tab-parts"|id="panel-idle"/)
    assert.match(resolved.files['index.html'] || '', /id="tab-object"/)
    assert.match(resolved.files['index.html'] || '', /id="studio-clips"[\s\S]*id="bone-list"[\s\S]*id="layer-list"/)
    assert.match(resolved.files['index.html'] || '', /class="actbar dock-rail"/)
    assert.match(resolved.files['index.html'] || '', /id="help-sheet"/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /id="coach"/)
    assert.match(resolved.files['index.html'] || '', /id="tip"/)
    assert.match(resolved.files['index.html'] || '', /id="btn-tip-replay"/)
    assert.match(resolved.files['index.html'] || '', /刷哪根骨骼/)
    assert.match(resolved.files['index.html'] || '', /启用局部变形/)
    assert.match(resolved.files['main.js'] || '', /function layoutTip/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /step-teach|updateCoach/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /先做脸上的看过来/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /留给已经明白/)
    assert.match(resolved.files['index.html'] || '', /data-step="play"/)
    assert.match(resolved.files['index.html'] || '', /placeholder="角色名"/)
    assert.match(resolved.files['main.js'] || '', /setStep\(hasActor\(\) \? 'play' : 'import'\)/)
    assert.match(resolved.files['main.js'] || '', /function setSelectedLayer/)
    assert.match(resolved.files['main.js'] || '', /function bonesInTreeOrder/)
    assert.match(resolved.files['main.js'] || '', /textContent = '更多'/)
    assert.match(resolved.files['main.js'] || '', /function mainKinds/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /到「图层」/)
    assert.doesNotMatch(resolved.files['styles.css'] || '', /dock:not\(\[data-idle/)
    assert.match(resolved.files['main.js'] || '', /function closeMore/)
    assert.match(resolved.files['main.js'] || '', /shareBtn\.hidden = !shareOk/)
    assert.match(resolved.files['main.js'] || '', /saveBtn\.hidden = true/)
    assert.match(resolved.files['styles.css'] || '', /\.more-pop\[hidden\]/)
    assert.match(resolved.files['styles.css'] || '', /grid-template-columns:\s*auto minmax\(0,\s*1fr\) auto/)
    assert.match(resolved.files['index.html'] || '', /<body[^>]*data-surface="library"/)
    assert.match(resolved.files['index.html'] || '', /id="library"/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /id="library"[^>]*\bhidden\b/)
    assert.match(resolved.files['index.html'] || '', /id="btn-to-library"/)
    assert.match(resolved.files['index.html'] || '', /新建角色|id="works-body"/)
    assert.match(resolved.files['main.js'] || '', /function showLibrary/)
    assert.match(resolved.files['main.js'] || '', /function migrateLegacyActor/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /bottom-nav|游戏库|nav-plus/)
    assert.doesNotMatch(resolved.files['index.html'] || '', />版本</)
    assert.match(resolved.files['index.html'] || '', /发现页/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /Level [AB]/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /Level [AB]/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /网格细分|权重刷|Three\.js 未加载/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /选骨|父骨骼/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /父骨骼|选骨骼|选骨(?!头)/)
    assert.match(resolved.files['main.js'] || '', /label: '脸部'/)
    assert.match(resolved.files['main.js'] || '', /label: '口型'/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /label: '脸'/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /label: '嘴'/)
    assert.match(resolved.files['index.html'] || '', /data-step="mesh"/)
    assert.match(resolved.files['styles.css'] || '', /\.dock/)
    assert.match(
      resolved.files['styles.css'] || '',
      /grid-template-rows:[\s\S]*2\.75rem[\s\S]*minmax\(0,\s*1fr\)[\s\S]*auto[\s\S]*1\.15fr/,
    )
    assert.match(resolved.files['styles.css'] || '', /body\[data-depth='full'\] \.obj-stack/)
    assert.match(resolved.files['styles.css'] || '', /body\[data-depth='full'\] \.clips/)
    assert.match(resolved.files['styles.css'] || '', /\.obj-pair/)
    assert.match(resolved.files['styles.css'] || '', /\.obj-pair-single/)
    assert.doesNotMatch(resolved.files['styles.css'] || '', /:has\(/)
    assert.match(resolved.files['main.js'] || '', /obj-pair-single/)
    assert.match(resolved.files['main.js'] || '', /function makeBoneRow/)
    assert.match(resolved.files['styles.css'] || '', /body:not\(\.has-actor\) \.steps \.act:not\(\[data-step="import"\]\)/)
    assert.match(resolved.files['index.html'] || '', /id="btn-zoom-in"/)
    assert.match(resolved.files['index.html'] || '', /id="btn-zoom-out"/)
    assert.match(resolved.files['main.js'] || '', /function setViewZoom/)
    assert.match(resolved.files['styles.css'] || '', /height:\s*100dvh/)
    assert.doesNotMatch(resolved.files['styles.css'] || '', /minmax\(0,\s*3fr\)/)
    assert.match(resolved.files['styles.css'] || '', /\.weight-overlay/)
    assert.match(resolved.files['styles.css'] || '', /\.guide-overlay/)
    assert.match(resolved.files['main.js'] || '', /function drawGuide/)
    assert.match(resolved.files['main.js'] || '', /stopMotion/)
    assert.match(resolved.files['main.js'] || '', /isPlayingStep/)
    assert.match(resolved.files['main.js'] || '', /lookAt/)
    assert.match(resolved.files['main.js'] || '', /manifest.name|未命名角色/)
    assert.match(resolved.files['main.js'] || '', /hitTest/)
    assert.match(resolved.files['main.js'] || '', /weightPreview/)
    assert.match(resolved.files['main.js'] || '', /cutout/)
    assert.match(resolved.files['lib/p2aPack.js'] || '', /normalizeCutout/)
    assert.match(resolved.files['lib/p2aPack.js'] || '', /gridCellTouchesCutout/)
    assert.match(resolved.files['lib/actor2dCore.js'] || '', /createCutoutGeometry/)
    assert.match(resolved.files['lib/actor2dCore.js'] || '', /gridCellTouchesCutout/)
    assert.match(resolved.files['main.js'] || '', /pointerToPartUv/)
    assert.match(resolved.files['main.js'] || '', /gridCellTouchesCutout/)
    assert.match(resolved.files['index.html'] || '', /id="motion-list"/)
    assert.match(resolved.files['main.js'] || '', /playStudioMotion/)
    assert.match(resolved.files['main.js'] || '', /listStudioMotions/)
    assert.match(resolved.files['lib/actor2dCore.js'] || '', /PocketActor2DPose/)
    assert.match(resolved.files['lib/p2aPack.js'] || '', /PocketActor2DMotionEdit/)
    assert.match(resolved.files['main.js'] || '', /PocketActor2DStudio/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /names = \['idle', 'tap'\]/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /点头/)
    assert.doesNotMatch(resolved.files['index.html'] || '', /右上角/)
    assert.doesNotMatch(resolved.files['main.js'] || '', /右上角/)
    assert.doesNotMatch(resolved.files['styles.css'] || '', /body\.is-mesh/)
    assert.doesNotMatch(resolved.files['styles.css'] || '', /atelier|\bumber\b|Iowan/)
    assert.match(resolved.files['styles.css'] || '', /paper: black/)
    assert.match(resolved.files['styles.css'] || '', /--color-paper: #000000/)
    const meta = getOfficialTemplate('actor2d-studio')
    assert.equal(meta?.version, '1.5.4')
    assert.equal(ACTOR2D_STUDIO_META.themeColor, '#000000')
    assert.equal(ACTOR2D_STUDIO_META.colorScheme, 'dark')
    assert.match(meta?.description || '', /播放/)
    assert.doesNotMatch(meta?.description || '', /Level [AB]|\.p2a\.json/)
    const catalogPath = join(here, '../../../vendor/sepzok-samples/catalog.json')
    const packPath = join(here, '../../../vendor/sepzok-samples/actor2d-studio.recipe.json')
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
      apps: { id: string; version?: string; sha256?: string }[]
    }
    const row = catalog.apps.find((app) => app.id === 'actor2d-studio')
    assert.ok(row)
    assert.equal(row?.version, '1.5.4')
    const packBody = readFileSync(packPath, 'utf8')
    const sha = createHash('sha256').update(packBody).digest('hex')
    assert.equal(row?.sha256, sha)
    const pack = JSON.parse(packBody).pack as {
      app?: { preferredOrientation?: string }
    }
    assert.equal(pack.app?.preferredOrientation, 'portrait')
  })
})

describe('actor2d sample bundle', () => {
  it('demo.hero has idle and tap motions', () => {
    const sample = readFileSync(
      join(here, 'webgl-shared/actor2dSample.generated.js'),
      'utf8',
    )
    assert.match(sample, /"demo\.hero"/)
    assert.match(sample, /"idle"/)
    assert.match(sample, /"tap"/)
    assert.match(sample, /sepzap-2d-actor/)
  })

  it('demo.hero.grid is Level B grid bundle', () => {
    const sample = readFileSync(
      join(here, 'webgl-shared/actor2dSample.generated.js'),
      'utf8',
    )
    assert.match(sample, /"demo\.hero\.grid"/)
    assert.match(sample, /"meshLevel": "grid"/)
    assert.match(sample, /"mesh"/)
  })

  it('demo.anime.breath embeds breath layers', () => {
    const sample = readFileSync(
      join(here, 'webgl-shared/actor2dAnimeBreath.generated.js'),
      'utf8',
    )
    assert.match(sample, /demo\.anime\.breath/)
    assert.match(sample, /TorsoInhale/)
    assert.match(sample, /PocketActor2DAnimeBreath/)
    assert.match(sample, /"id": "nod"/)
    assert.match(sample, /"id": "face"/)
    assert.match(sample, /"meshLevel": "grid"/)
    assert.match(sample, /"target": "param"[\s\S]*"id": "nod"/)
  })
})
