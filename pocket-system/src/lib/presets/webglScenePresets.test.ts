import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRuntimeDocument, orderJsFilesForInline } from '../runtime.ts'
import {
  HEAVY_BIZ_PRESET_IDS,
  isHeavyBizPreset,
} from './heavyBizPresets.ts'
import {
  WEBGL_AVATAR_STUDIO_META,
  getWebglAvatarStudioFiles,
} from './webglAvatarStudioApp.ts'
import {
  WEBGL_MODEL_STUDIO_META,
  getWebglModelStudioFiles,
} from './webglModelStudioApp.ts'
import { getWebglSceneCharacterFiles } from './webglSceneCharacterApp.ts'
import { getWebglSceneFullFiles } from './webglSceneFullApp.ts'
import { getWebglSceneGameFiles } from './webglSceneGameApp.ts'
import { getWebglSceneLiteFiles } from './webglSceneLiteApp.ts'
import { getWebglSceneRoyaleFiles } from './webglSceneRoyaleApp.ts'
import { getWebglSceneMobaFiles } from './webglSceneMobaApp.ts'
import { getWebglSceneWildsFiles } from './webglSceneWildsApp.ts'
import { getWebglSceneRunnerFiles } from './webglSceneRunnerApp.ts'
import { getWebglSceneDefenseFiles } from './webglSceneDefenseApp.ts'
import { getWebglAssetShowcaseFiles } from './webglAssetShowcaseApp.ts'

describe('webgl scene presets', () => {
  it('marks heavy preset ids', () => {
    assert.deepEqual([...HEAVY_BIZ_PRESET_IDS], [
      'webgl-scene-lite',
      'webgl-scene-full',
      'webgl-scene-character',
      'webgl-avatar-studio',
      'webgl-model-studio',
      'webgl-scene-game',
      'webgl-scene-royale',
      'webgl-scene-moba',
      'webgl-scene-wilds',
      'webgl-scene-runner',
      'webgl-scene-defense',
      'webgl-asset-showcase',
    ])
    assert.equal(isHeavyBizPreset('webgl-scene-character'), true)
    assert.equal(isHeavyBizPreset('webgl-avatar-studio'), true)
    assert.equal(isHeavyBizPreset('webgl-model-studio'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-game'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-royale'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-moba'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-wilds'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-runner'), true)
    assert.equal(isHeavyBizPreset('webgl-scene-defense'), true)
    assert.equal(isHeavyBizPreset('webgl-asset-showcase'), true)
    assert.equal(isHeavyBizPreset('ai-chat'), false)
  })

  it('asset showcase vendors all kit modules', () => {
    const files = getWebglAssetShowcaseFiles()
    assert.ok(files['lib/starterAssets.js']?.includes('PocketWebGLAssets'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.ok(files['lib/bgmKit.js']?.includes('PocketWebGLBgm'))
    assert.equal(files['lib/vfxKit.js'], undefined)
    assert.ok(files['lib/propsKit.js']?.includes('PocketWebGLProps'))
    assert.equal(files['lib/portraitKit.js'], undefined)
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.match(files['main.js'] || '', /setClip|spawnBurst|createPlayer/)
    assert.match(files['index.html'] || '', /bgmKit\.js/)
    assert.match(files['main.js'] || '', /system-ui, sans-serif/)
    assert.doesNotMatch(files['index.html'] || '', /portraitKit\.js/)
    assert.doesNotMatch(files['index.html'] || '', /vfxKit\.js/)
  })

  it('lite files vendor three + starter assets + pretty pipeline', () => {
    const files = getWebglSceneLiteFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/starterAssets.js']?.includes('PocketWebGLAssets'))
    assert.ok(files['lib/prettyPipeline.js']?.includes('PocketWebGLPretty'))
    assert.match(files['main.js'] || '', /applySkyAndEnv/)
    assert.doesNotMatch(files['index.html'] || '', /cdn\.jsdelivr/)
  })

  it('full files vendor assets + UV glTF showcase', () => {
    const files = getWebglSceneFullFiles()
    assert.match(files['main.js'] || '', /TEXCOORD_0/)
    assert.match(files['main.js'] || '', /applySkyAndEnv/)
    assert.match(files['main.js'] || '', /MeshPhysicalMaterial|clearcoat/)
  })

  it('character files vendor skinned hero + sfx pack', () => {
    const files = getWebglSceneCharacterFiles()
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['lib/characterKit.js'] || '', /createHero|SkinnedMesh/)
    assert.match(files['lib/sfxAssets.js'] || '', /sfx\.pickup/)
    assert.match(files['main.js'] || '', /createHero/)
    assert.match(files['main.js'] || '', /createPlayer|sfx\.step/)
    assert.match(files['index.html'] || '', /characterKit\.js/)
    assert.match(files['index.html'] || '', /sfxAssets\.js/)
  })

  it('avatar studio vendors character + env switch + face sliders', () => {
    const files = getWebglAvatarStudioFiles()
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.ok(files['lib/characterKit.js']?.includes('setFace'))
    assert.ok(files['lib/characterKit.js']?.includes('faceKeys'))
    assert.match(files['main.js'] || '', /setFace/)
    assert.match(files['main.js'] || '', /applySkyAndEnv/)
    assert.match(files['main.js'] || '', /sepzok-webgl-avatar-studio/)
    assert.match(files['main.js'] || '', /setSize\([^)]*,\s*true\s*\)/)
    assert.match(files['main.js'] || '', /ResizeObserver/)
    assert.doesNotMatch(files['index.html'] || '', /<input|<select/i)
    assert.doesNotMatch(files['main.js'] || '', /type=['"]range['"]/)
    assert.match(files['styles.css'] || '', /slider-track/)
    assert.match(files['index.html'] || '', /characterKit\.js/)
    assert.doesNotMatch(files['styles.css'] || '', /Iowan|atelier|#f4efe6/)
    assert.equal(WEBGL_AVATAR_STUDIO_META.themeColor, '#f4f6fa')
  })

  it('model studio vendors export + custom sliders, no native range', () => {
    const files = getWebglModelStudioFiles()
    assert.ok(files['lib/modelExport.js']?.includes('PocketWebGLModelExport'))
    assert.match(files['lib/modelExport.js'] || '', /writeGLB|glTF/)
    assert.match(files['main.js'] || '', /sepzok-webgl-model-studio/)
    assert.match(files['main.js'] || '', /writeGLB/)
    assert.match(files['main.js'] || '', /setSize\([^)]*,\s*true\s*\)/)
    assert.match(files['main.js'] || '', /ResizeObserver/)
    assert.doesNotMatch(files['index.html'] || '', /<input|<select/i)
    assert.doesNotMatch(files['main.js'] || '', /type=['"]range['"]/)
    assert.match(files['styles.css'] || '', /slider-track/)
    assert.match(files['index.html'] || '', /modelExport\.js/)
    assert.doesNotMatch(files['styles.css'] || '', /Iowan|atelier|#f4efe6/)
    assert.equal(WEBGL_MODEL_STUDIO_META.themeColor, '#f4f6fa')
  })

  it('game files use character + sfx and keep playable loop', () => {
    const files = getWebglSceneGameFiles()
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['main.js'] || '', /PocketWebGLCharacter\.createHero/)
    assert.match(files['main.js'] || '', /PocketWebGLSfx\.createPlayer/)
    assert.match(files['main.js'] || '', /resolveAABB/)
    assert.match(files['main.js'] || '', /visibilitychange/)
    assert.match(files['main.js'] || '', /highScore|STORAGE_KEY/)
    assert.match(files['main.js'] || '', /joystick|joy\.x/)
    assert.match(files['index.html'] || '', /characterKit\.js/)
    assert.match(files['index.html'] || '', /overlay-center|panel-actions/)
    assert.match(files['styles.css'] || '', /overlay-center|panel-actions/)
    assert.match(
      files['styles.css'] || '',
      /var\(--safe-t,\s*env\(safe-area-inset-top/,
    )
  })

  it('royale files ship battle-royale loop + kits', () => {
    const files = getWebglSceneRoyaleFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['lib/sfxAssets.js'] || '', /sfx\.zone|sfx\.fire|sfx\.loot/)
    assert.match(files['main.js'] || '', /PocketWebGLCharacter\.createHero/)
    assert.match(files['main.js'] || '', /zoneR|zoneTarget|毒圈/)
    assert.match(files['main.js'] || '', /tryFire|aliveCount/)
    assert.match(files['main.js'] || '', /deviceApi|keepAwake/)
    assert.match(files['main.js'] || '', /visibilitychange/)
    assert.match(files['main.js'] || '', /joystick|joy\.x/)
    assert.match(files['main.js'] || '', /preset:\s*'dusk'|spawnBurst|addTree/)
    assert.match(files['main.js'] || '', /shake|zoneGlow|makeNameSprite/)
    assert.match(files['index.html'] || '', /characterKit\.js/)
    assert.match(files['index.html'] || '', /荒岛突围/)
    assert.match(files['index.html'] || '', /crosshair|vignette|zone-fill/)
    assert.match(files['index.html'] || '', /panel-actions|btn-start/)
    assert.match(files['index.html'] || '', /overlay-center/)
    assert.match(files['styles.css'] || '', /--seafoam|--amber|crosshair/)
    assert.match(files['styles.css'] || '', /panel-actions|overlay-center/)
    assert.match(files['styles.css'] || '', /inset:\s*0/)
    assert.match(files['styles.css'] || '', /overflow:\s*hidden/)
    assert.match(files['styles.css'] || '', /max-height:\s*100%/)
    assert.match(
      files['styles.css'] || '',
      /max\(12px,\s*var\(--safe-t\),\s*var\(--safe-b\)\)/,
    )
  })

  it('moba files keep lanes towers skills shop', () => {
    const files = getWebglSceneMobaFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['main.js'] || '', /nexus|tower|minion/i)
    assert.match(files['main.js'] || '', /cds:\s*\{\s*q:/)
    assert.match(files['main.js'] || '', /ITEMS|shop|军械/)
    assert.match(files['main.js'] || '', /pocket\.device|keepAwake|vibrate/)
    assert.match(files['main.js'] || '', /visibilitychange/)
    assert.match(files['main.js'] || '', /applySkyAndEnv|camShake|showCast/)
    assert.match(files['main.js'] || '', /ground\.grass\.albedo|petals/)
    assert.match(files['styles.css'] || '', /--coral|--mint/)
    assert.match(files['styles.css'] || '', /ready-pulse|cd-ring|vignette/)
    assert.match(files['styles.css'] || '', /overlay-center|panel-actions/)
    assert.match(
      files['styles.css'] || '',
      /max\(12px,\s*var\(--safe-t\),\s*var\(--safe-b\)\)/,
    )
    assert.match(files['index.html'] || '', /btn-q|btn-shop|hit-flash|cast-banner/)
    assert.match(files['index.html'] || '', /overlay-center|panel-actions/)
  })

  it('runner files ship lane endless-run loop + kits', () => {
    const files = getWebglSceneRunnerFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['main.js'] || '', /LANES|shift\(|jump\(/)
    assert.match(files['main.js'] || '', /sepzok-webgl-runner-bestDist|STORAGE_KEY/)
    assert.match(files['main.js'] || '', /visibilitychange|sfx\.jump|sfx\.coin/)
    assert.match(files['main.js'] || '', /applySkyAndEnv|preset:\s*'dusk'/)
    assert.match(files['index.html'] || '', /日光轨道|sfxAssets\.js/)
    assert.match(files['index.html'] || '', /overlay-center|panel-actions/)
    assert.match(files['styles.css'] || '', /--accent|#1a0f08|Solar Rail|--bg/)
    assert.match(files['styles.css'] || '', /overlay-center|panel-actions/)
    assert.match(
      files['styles.css'] || '',
      /max\(12px,\s*var\(--safe-t\),\s*var\(--safe-b\)\)/,
    )
  })

  it('defense files ship tower-defense wave loop + kits', () => {
    const files = getWebglSceneDefenseFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['main.js'] || '', /PATH|buildOrUpgrade|startWave/)
    assert.match(files['main.js'] || '', /sepzok-webgl-defense-bestWave|STORAGE_KEY/)
    assert.match(files['main.js'] || '', /visibilitychange|towers|creeps/)
    assert.match(files['index.html'] || '', /铁格塔防|sfxAssets\.js/)
    assert.match(files['index.html'] || '', /overlay-center|panel-actions/)
    assert.match(files['styles.css'] || '', /--accent|#0c1418|Iron Lattice|--bg/)
    assert.match(files['styles.css'] || '', /overlay-center|panel-actions/)
    assert.match(
      files['styles.css'] || '',
      /max\(12px,\s*var\(--safe-t\),\s*var\(--safe-b\)\)/,
    )
  })

  it('wilds files ship dual-biome explore loop + kits', () => {
    const files = getWebglSceneWildsFiles()
    assert.ok(files['lib/three.min.js']?.includes('THREE'))
    assert.ok(files['lib/worldKit.js']?.includes('PocketWorldKit'))
    assert.ok(files['lib/wildsAssets.js']?.includes('PocketWildsAssets'))
    assert.ok(files['lib/enemyKit.js']?.includes('PocketWebGLEnemy'))
    assert.match(files['main.js'] || '', /PocketWebGLEnemy\.createEnemy/)
    assert.match(files['index.html'] || '', /enemyKit\.js/)
    assert.ok(files['lib/characterKit.js']?.includes('PocketWebGLCharacter'))
    assert.ok(files['lib/sfxAssets.js']?.includes('PocketWebGLSfx'))
    assert.match(files['lib/sfxAssets.js'] || '', /sfx\.discover|sfx\.collect|sfx\.soft_hit/)
    assert.match(files['lib/prettyPipeline.js'] || '', /meadow|neonDusk/)
    assert.match(files['main.js'] || '', /PocketWorldKit\.createHeightField|biomeAt/)
    assert.match(files['main.js'] || '', /LANDMARK|discovered|sfx\.discover/)
    assert.match(files['main.js'] || '', /collectibles|sfx\.collect/)
    assert.match(files['main.js'] || '', /elite|spirit|drone/)
    assert.match(files['main.js'] || '', /pocket\.device|keepAwake|vibrate/)
    assert.match(files['main.js'] || '', /visibilitychange/)
    assert.match(files['main.js'] || '', /STORAGE_KEY|webgl-scene-wilds\.progress/)
    assert.match(files['main.js'] || '', /joystick|joy\.x|dayT|minimap/)
    assert.match(files['index.html'] || '', /双域漫游|worldKit\.js|wildsAssets\.js/)
    assert.match(files['index.html'] || '', /overlay-center|btn-start|compass/)
    assert.match(files['styles.css'] || '', /--jade|--neon|overlay-center/)
    assert.match(files['styles.css'] || '', /inset:\s*0/)
    assert.match(files['styles.css'] || '', /overflow:\s*hidden/)
    assert.match(files['styles.css'] || '', /max-height:\s*100%/)
    assert.match(
      files['styles.css'] || '',
      /max\(12px,\s*var\(--safe-t\),\s*var\(--safe-b\)\)/,
    )
  })

  it('runtime inlines three before main even if map keys are shuffled', () => {
    const files = getWebglSceneLiteFiles()
    const shuffled: Record<string, string> = {
      'main.js': files['main.js']!,
      'index.html': files['index.html']!,
      'styles.css': files['styles.css']!,
      'lib/prettyPipeline.js': files['lib/prettyPipeline.js']!,
      'lib/starterAssets.js': files['lib/starterAssets.js']!,
      'lib/three.min.js': files['lib/three.min.js']!,
    }
    const { srcdoc } = buildRuntimeDocument(shuffled)
    const threeAt = srcdoc.indexOf('Copyright 2010-2021 Three.js')
    const assetsAt = srcdoc.indexOf('PocketWebGLAssets')
    const prettyAt = srcdoc.indexOf('PocketWebGLPretty')
    const mainAt = srcdoc.indexOf('ball.position.y = 0.35 + Math.sin')
    assert.ok(threeAt > 0, 'expected inlined three')
    assert.ok(assetsAt > threeAt, 'starterAssets after three')
    assert.ok(prettyAt > assetsAt, 'prettyPipeline after assets')
    assert.ok(mainAt > prettyAt, 'main must run after prettyPipeline')
  })

  it('orderJsFilesForInline follows HTML script src order', () => {
    const ordered = orderJsFilesForInline(
      `<script src="./lib/three.min.js"></script>
       <script src="./lib/sfxAssets.js"></script>
       <script src="./lib/characterKit.js"></script>
       <script src="./main.js"></script>`,
      [
        ['main.js', 'MAIN'],
        ['lib/characterKit.js', 'CHAR'],
        ['lib/sfxAssets.js', 'SFX'],
        ['lib/three.min.js', 'THREE'],
      ],
    )
    assert.deepEqual(
      ordered.map(([p]) => p),
      [
        'lib/three.min.js',
        'lib/sfxAssets.js',
        'lib/characterKit.js',
        'main.js',
      ],
    )
  })

  it('sfxAssets exposes wav urls and player API', () => {
    const files = getWebglSceneCharacterFiles()
    const src = files['lib/sfxAssets.js'] || ''
    // eslint-disable-next-line no-new-func
    const S = new Function(
      src +
        '; return typeof PocketWebGLSfx !== "undefined" ? PocketWebGLSfx : null;',
    )() as {
      url: (id: string) => string
      list: () => string[]
      createPlayer: () => unknown
    }
    assert.ok(S && typeof S.url === 'function')
    for (const id of [
      'sfx.pickup',
      'sfx.step',
      'sfx.jump',
      'sfx.hit',
      'sfx.ui_click',
      'sfx.win',
      'sfx.lose',
      'sfx.coin',
    ]) {
      assert.match(S.url(id), /^data:audio\/wav;base64,/)
    }
    assert.ok(S.list().length >= 8)
    assert.equal(typeof S.createPlayer, 'function')
    assert.throws(() => S.url('sfx.nope'), /未知音效/)
  })

  it('characterKit exposes createHero factory source', () => {
    const files = getWebglSceneCharacterFiles()
    const src = files['lib/characterKit.js'] || ''
    assert.match(src, /createHero/)
    assert.match(src, /SkinnedMesh/)
    assert.match(src, /AnimationMixer/)
    assert.match(src, /setMoving/)
    assert.match(src, /vertexColors/)
    assert.match(src, /CylinderGeometry|SphereGeometry/)
    assert.match(src, /adventurer|scout|mage|tank|runner/)
    assert.match(src, /looks:/)
    assert.match(src, /qualities:/)
    assert.match(src, /sources:/)
    assert.match(src, /createHeroAsync/)
    assert.match(src, /GLTFLoader/)
    assert.match(src, /version:\s*\d+/)
    assert.match(src, /createHeroAsync|禁止假同步/)
    assert.match(src, /addSkinnedOutline|HeroOutline/)
    assert.match(src, /inverseBindMatrices|attachHeroDressing/)
    assert.match(src, /faceKeys|setFace/)
    assert.match(src, /sculptCranium/)
    assert.match(src, /LatheGeometry/)
    assert.match(src, /version:\s*9/)
  })

  it('heavy mains use setSize(..., true) and ResizeObserver (no CSS-only buffer)', () => {
    const mains = [
      getWebglSceneLiteFiles()['main.js'],
      getWebglSceneFullFiles()['main.js'],
      getWebglSceneCharacterFiles()['main.js'],
      getWebglSceneGameFiles()['main.js'],
      getWebglSceneRoyaleFiles()['main.js'],
      getWebglSceneMobaFiles()['main.js'],
      getWebglSceneWildsFiles()['main.js'],
      getWebglSceneRunnerFiles()['main.js'],
      getWebglSceneDefenseFiles()['main.js'],
      getWebglAssetShowcaseFiles()['main.js'],
      getWebglAvatarStudioFiles()['main.js'],
      getWebglModelStudioFiles()['main.js'],
    ]
    for (const main of mains) {
      assert.ok(main, 'expected main.js')
      assert.doesNotMatch(main, /setSize\([^)]*,\s*false\s*\)/)
      assert.match(main, /setSize\([^)]*,\s*true\s*\)/)
      assert.match(main, /ResizeObserver/)
    }
  })
})
