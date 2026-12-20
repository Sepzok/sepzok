import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  PLATFORM_EXAMPLE_IDS,
  PLATFORM_EXAMPLE_IDS_DEFAULT,
  formatMergedPlatformExampleList,
  formatPlatformExample,
  formatPlatformExampleList,
  listPlatformExamples,
  readPlatformExample,
} from './platform-examples/catalog.ts'
import { AGENT_SYSTEM_PROMPT, HEAVY_PROJECTS_ADDENDUM, VOXEL_AGENT_SYSTEM_PROMPT } from '../systemPrompt.ts'
import { AGENT_SYSTEM_PROMPT_EN } from './prompts/appAgent.en.ts'
import { VOXEL_AGENT_SYSTEM_PROMPT_EN } from './prompts/voxelAgent.en.ts'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import { AGENT_TOOLS, createWorkspace, executeTool } from './tools.ts'
import { canonicalAgentToolName } from './tools/aliases.ts'
import { createHash } from 'node:crypto'
import {
  getBuiltinAssetKitCatalog,
  resetActiveAssetKitCache,
  resetBuiltinAssetKitForTests,
  setBuiltinAssetKitForTests,
} from '../assetKits/index.ts'
import { installChannelSlot } from '../capability/query.ts'

const EXAMPLES_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  'platform-examples',
)

const localePrev = getLocale()
beforeEach(() => setLocaleForTests('zh-CN'))
afterEach(() => setLocaleForTests(localePrev))

const ENSURE_CORE_BODY =
  ';(function(g){g.PocketWebGLAssets={version:99,url:function(){return ""}}})(typeof globalThis!=="undefined"?globalThis:this);\n'

function injectTexturesCoreForEnsureTests(): void {
  const catalog = structuredClone(getBuiltinAssetKitCatalog())
  const sha = createHash('sha256').update(ENSURE_CORE_BODY).digest('hex')
  const modules: Record<string, string> = {}
  for (const m of catalog.modules) {
    if (m.id === 'textures-core') {
      m.builtin = true
      m.bytes = Buffer.byteLength(ENSURE_CORE_BODY)
      m.sha256 = sha
      modules[m.id] = ENSURE_CORE_BODY
    }
  }
  setBuiltinAssetKitForTests({ catalog, modules })
  resetActiveAssetKitCache()
}

describe('platform-examples catalog', () => {
  beforeEach(() => installChannelSlot({ capabilities: { 'web.search': 'on' } }))
  afterEach(() => installChannelSlot(null))

  it('system prompt says kernel examples are already attached', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /正文已在 system 后缀/)
    assert.match(AGENT_SYSTEM_PROMPT, /已附的 id 不要再/)
    assert.doesNotMatch(
      AGENT_SYSTEM_PROMPT,
      /先 `read_platform_example` id=`local-storage-prefix`/,
    )
    assert.match(AGENT_SYSTEM_PROMPT_EN, /already on the system suffix/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /Do not `read_platform_example` for attached ids/)
  })

  it('system prompt indexes light-app-files', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /light-app-files：/)
    assert.match(AGENT_SYSTEM_PROMPT, /index\.html \+ styles\.css \+ main\.js/)
    const example = readPlatformExample('light-app-files')
    assert.match(example.body, /href="\.\/styles\.css"/)
    assert.match(example.body, /script src="\.\/main\.js"/)
    assert.doesNotMatch(example.body, /\bimport\s+/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /也可单文件 HTML 内联/)
  })

  it('system prompt indexes translate-oneshot', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /translate-oneshot/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.translate/)
  })

  it('system prompt indexes speech-tts-cache', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /speech-tts-cache/)
    assert.match(AGENT_SYSTEM_PROMPT, /勿把 TTS 写入 assets/)
    assert.match(AGENT_SYSTEM_PROMPT, /speech-mic-level/)
    assert.match(AGENT_SYSTEM_PROMPT, /record\(\)\.level|噪音计/)
    assert.match(AGENT_SYSTEM_PROMPT, /speech-mic-probe/)
    assert.match(AGENT_SYSTEM_PROMPT, /probe|subscribe/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /speech-mic-level/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /noise meter|record\(\)\.level/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /speech-mic-probe/)
  })

  it('system prompt indexes ondevice-image-generate', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /ondevice-image-generate/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.image\.generate/)
  })

  it('system prompt indexes ocr-recognize', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /ocr-recognize/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.ocr\.recognize/)
    assert.match(AGENT_SYSTEM_PROMPT, /album/)
    assert.match(AGENT_SYSTEM_PROMPT, /camera/)
    assert.match(AGENT_SYSTEM_PROMPT, /getUserMedia/)
  })

  it('system prompt indexes model-slot-invoke', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /model-slot-invoke/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.models/)
    const ex = readPlatformExample('model-slot-invoke')
    assert.match(ex.body, /sepzok-models/)
    assert.match(ex.body, /sepzok\.models\.invoke/)
    assert.match(ex.body, /语音与模型/)
  })

  it('system prompt indexes video-edit', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /video-edit/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.video\.edit/)
    assert.match(AGENT_SYSTEM_PROMPT, /sideBySide/)
    assert.match(AGENT_SYSTEM_PROMPT, /FFmpeg/)
  })

  it('system prompt indexes camera-preview and detect examples', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /camera-preview/)
    assert.match(AGENT_SYSTEM_PROMPT, /detect-still/)
    assert.match(AGENT_SYSTEM_PROMPT, /detect-watch/)
    assert.match(AGENT_SYSTEM_PROMPT, /decision-system-one/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.camera/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.detect/)
    assert.match(AGENT_SYSTEM_PROMPT, /ImageBitmap/)
  })

  it('system prompt lets the agent choose 2D vs 3D without a silent WebGL default', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /canvas-2d-game/)
    assert.match(AGENT_SYSTEM_PROMPT, /自己选择 2D 或 3D/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /做游戏默认 2D/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /重型\/Three\.js\/游戏须先/)
  })

  it('system prompt defaults utility apps to light surfaces', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /默认浅色底深字/)
    assert.match(AGENT_SYSTEM_PROMPT, /未点名不要近黑底/)
    assert.match(AGENT_SYSTEM_PROMPT, /工具\/表单\/清单默认 light/)
    assert.match(AGENT_SYSTEM_PROMPT, /不要问浅色\/深色\/跟随系统/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /配色深浅/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /配色含浅色/)
  })

  it('system prompt skips list_* when the index already has the id', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /直接 `read_platform_example`/)
    assert.match(AGENT_SYSTEM_PROMPT, /不必先 list/)
    assert.doesNotMatch(
      AGENT_SYSTEM_PROMPT,
      /list_platform_examples` → `read_platform_example/,
    )
    assert.match(HEAVY_PROJECTS_ADDENDUM, /直接 read_platform_example，不必先 list/)
    assert.doesNotMatch(HEAVY_PROJECTS_ADDENDUM, /先 list_platform_examples，再 read/)
    assert.match(HEAVY_PROJECTS_ADDENDUM, /禁止 CDN/)
    assert.match(HEAVY_PROJECTS_ADDENDUM, /lib\/three\.min\.js/)
    assert.doesNotMatch(HEAVY_PROJECTS_ADDENDUM, /CDN 仅可选/)
    assert.doesNotMatch(HEAVY_PROJECTS_ADDENDUM, /用户已在 Studio 打开/)
  })

  it('catalog tool descriptions stay short and do not dump ids', () => {
    const catalogDump = /weixin-desk-cloud|speech-asr-webaudio|webgl-defense-loop|cc0-pbr-industrial/
    for (const name of [
      'list_platform_examples',
      'read_platform_example',
      'list_asset_kits',
    ] as const) {
      const tool = AGENT_TOOLS.find((row) => row.function.name === name)
      assert.ok(tool, name)
      assert.ok(
        tool.function.description.length < 360,
        `${name} description too long: ${tool.function.description.length}`,
      )
      assert.doesNotMatch(tool.function.description, catalogDump)
      assert.match(tool.function.description, /直接/)
    }
    const ensure = AGENT_TOOLS.find((row) => row.function.name === 'ensure_asset_module')
    assert.ok(ensure)
    const ensureParams = ensure.function.parameters as {
      properties?: { id?: { description?: string } }
    }
    const ensureId = ensureParams.properties?.id?.description || ''
    assert.doesNotMatch(ensureId, /cc0-pbr-industrial/)
    assert.match(ensureId, /list_asset_kits/)
  })

  it('system prompt indexes painterly still-life workflow and keeps it off paint', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /draw-painterly-subject/)
    assert.match(AGENT_SYSTEM_PROMPT, /不要 level=paint/)
  })

  it('voxel-runtime starts from current and teaches catalog-or-custom trees', () => {
    const ex = readPlatformExample('voxel-runtime')
    assert.match(ex.body, /sepzok\.voxel\.current/)
    assert.match(ex.body, /listStamps/)
    assert.match(ex.body, /placeStamp/)
    assert.match(ex.body, /defineMaterial/)
    assert.match(ex.body, /placeCustomCanopy/)
    assert.match(ex.body, /world\.onTap/)
    assert.match(ex.body, /lookAt\(\{\s*origin/)
    assert.match(ex.body, /bootWorld/)
    assert.match(ex.body, /capabilities: \['world'\]/)
    assert.doesNotMatch(ex.body, /bootIsland/)
    assert.doesNotMatch(ex.body, /打开即站在岛上/)
    assert.match(ex.body, /打开即进入当前世界/)
    assert.match(AGENT_SYSTEM_PROMPT, /voxel-runtime：/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT, /不要停/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT, /改走 Quoin/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT, /空白起始世界禁止/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT, /走进这个世界/)
    assert.doesNotMatch(VOXEL_AGENT_SYSTEM_PROMPT, /打开即站在岛上/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT, /lookAt\(\{ origin \}\)/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT_EN, /Do not stop/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT_EN, /Quoin/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT_EN, /empty starter world/)
    assert.doesNotMatch(VOXEL_AGENT_SYSTEM_PROMPT_EN, /stands on the island/)
    assert.match(VOXEL_AGENT_SYSTEM_PROMPT_EN, /lookAt\(\{ origin \}\)/)
    assert.doesNotMatch(ex.body, /sepzok\.voxel\.createWorld/)
    assert.doesNotMatch(ex.body, /sepzok\.voxel\.open\b/)
    assert.doesNotMatch(ex.body, /\.configure\(/)
    assert.doesNotMatch(ex.body, /voxel_world/)
    assert.doesNotMatch(ex.body, /做不了/)
    assert.doesNotMatch(ex.body, /blocks:\s*\[|voxels:\s*\[/)
    assert.doesNotMatch(ex.body, /webgl-game-loop/)
  })

  it('voxel-scene / speech / play each include a custom fallback', () => {
    const scene = readPlatformExample('voxel-scene')
    assert.match(scene.body, /placeCustomPavilion/)
    assert.match(scene.body, /defineMaterial/)
    assert.match(scene.body, /marble/)
    assert.doesNotMatch(scene.body, /做不了/)
    assert.doesNotMatch(scene.body, /read_platform_example id=webgl-game-loop/)
    assert.match(scene.body, /不要改走 Quoin/)
    assert.match(scene.body, /lookAt\(\{\s*origin/)
    const speech = readPlatformExample('voxel-speech')
    assert.match(speech.body, /\.wz-speech/)
    assert.match(speech.body, /placeCustomSpeechBubble/)
    assert.match(speech.body, /lookAt/)
    assert.doesNotMatch(speech.body, /kind:\s*['"]figure['"]|style:\s*['"]person['"]/)
    const play = readPlatformExample('voxel-play')
    assert.match(play.body, /placeWoolBed/)
    assert.match(play.body, /wool-red/)
    assert.match(play.body, /mountCustomStock/)
    assert.match(play.body, /lookAt\(\{\s*origin/)
    assert.doesNotMatch(play.body, /做不了/)
  })

  it('draw-sprite-load loads data URL PNG and forbids relative assets', () => {
    const ex = readPlatformExample('draw-sprite-load')
    assert.match(ex.body, /install_generated_sprite/)
    assert.match(ex.body, /data:image\/png/)
    assert.match(ex.body, /勿用相对/)
    assert.match(ex.body, /sepzok\.draw\.sprite_build/)
  })

  it('lists expected ids (heavy hidden by default)', () => {
    const ids = listPlatformExamples().map((e) => e.id)
    assert.deepEqual(ids, [
      'remind-schedule',
      'alert-call',
      'keep-alive-session',
      'home-info',
      'share-receive',
      'share-send',
      'capability-invoke',
      'web-search',
      'speech-tts',
      'speech-tts-cache',
      'speech-asr',
      'speech-mic-level',
      'speech-mic-probe',
      'speech-asr-webaudio',
      'speech-ime',
      'ime-pad-keys',
      'ime-pad-fit',
      'ime-pad-chrome',
      'ime-pinyin',
      'ime-reply-polish',
      'ai-chat-oneshot',
      'ai-chat-stream',
      'ai-chat-with-image',
      'reply-chat-oneshot',
      'ocr-recognize',
      'video-edit',
      'camera-preview',
      'detect-still',
      'detect-watch',
      'decision-system-one',
      'model-slot-invoke',
      'ondevice-image-generate',
      'reply-chat-stream',
      'translate-oneshot',
      'story-local-shape',
      'local-storage-prefix',
      'data-schema-migrate',
      'sepzok-store',
      'list-preview',
      'home-quick-actions',
      'app-as-capability',
      'light-app-action-provide',
      'light-app-action-invoke',
      'home-widget',
      'scan-dispatch',
      'mobile-dense-workbench',
      'mobile-dense-workbench-scale',
      'mobile-safe-layout',
      'overlay-modal-center',
      'preferred-orientation',
      'device-wake-haptic',
      'activity-steps',
      'motion-tilt',
      'motion-shake',
      'gamepad-input',
      'canvas-2d-game',
      'clipboard-write',
      'clipboard-read',
      'media-pick',
      'files-save',
      'status-bar-theme',
      'app-theme-switch',
      'openclaw-weixin-channel',
      'weixin-desk-cloud',
      'companion-act',
      'connections-reuse',
      'weixin-chat-cloud',
      'cloud-cap-store',
      'cloud-cap-thin-backend',
      'cloud-cap-match-admit',
      'cloud-api-base',
      'cloud-fn-rpc',
      'cloud-fn-pair',
      'cloud-fn-room',
      'peer-shop-guest',
      'peer-staff-login',
      'peer-fn-room',
      'mine-connect',
      'cloud-todo-store',
      'cloud-todo-client',
      'mine-host-speech',
      'mine-host-camera',
      'phone-photo',
      'phone-workspace',
      'session-data',
      'lan-room',
      'home-host-bridge',
      'ports-emit',
      'light-app-files',
      'light-app-tests',
      'harness-archive',
      'art-media-ensure',
      'actor2d-starter',
      'actor2d-studio',
      'actor2d-look-nod',
      'draw-sprite-load',
      'draw-sheet-load',
      'draw-actor-parts',
      'voxel-runtime',
      'voxel-scene',
      'voxel-speech',
      'voxel-play',
      'summarize-code',
    ])
    assert.deepEqual(PLATFORM_EXAMPLE_IDS_DEFAULT, ids)
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-starter-assets'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-character-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-avatar-face'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-sfx-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-bgm-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-props-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-vfx-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-enemy-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-env-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-portrait-kit'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-cc0-pbr'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-cc0-hdri'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-cc0-pbr-world'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-cc0-hdri-world'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-scene-lite'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-scene-full'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-game-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-royale-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-moba-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-wilds-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-runner-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('webgl-defense-loop'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('device-wake-haptic'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('activity-steps'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('motion-tilt'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('motion-shake'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('translate-oneshot'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('canvas-2d-game'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('media-pick'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('camera-preview'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('detect-still'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('detect-watch'))
    assert.ok(PLATFORM_EXAMPLE_IDS.includes('video-edit'))
    assert.equal(ids.includes('webgl-scene-lite'), false)
  })

  it('lists heavy ids when allowHeavy', () => {
    const ids = listPlatformExamples({ allowHeavy: true }).map((e) => e.id)
    assert.ok(ids.includes('webgl-starter-assets'))
    assert.ok(ids.includes('webgl-character-kit'))
    assert.ok(ids.includes('webgl-avatar-face'))
    assert.ok(ids.includes('webgl-sfx-kit'))
    assert.ok(ids.includes('webgl-bgm-kit'))
    assert.ok(ids.includes('webgl-props-kit'))
    assert.ok(ids.includes('webgl-vfx-kit'))
    assert.ok(ids.includes('actor2d-starter'))
    assert.ok(ids.includes('actor2d-studio'))
    assert.ok(ids.includes('actor2d-look-nod'))
    assert.ok(ids.includes('webgl-enemy-kit'))
    assert.ok(ids.includes('webgl-env-kit'))
    assert.ok(ids.includes('webgl-portrait-kit'))
    assert.ok(ids.includes('webgl-cc0-pbr'))
    assert.ok(ids.includes('webgl-cc0-hdri'))
    assert.ok(ids.includes('webgl-cc0-pbr-world'))
    assert.ok(ids.includes('webgl-cc0-hdri-world'))
    assert.ok(ids.includes('webgl-scene-lite'))
    assert.ok(ids.includes('webgl-scene-full'))
    assert.ok(ids.includes('webgl-game-loop'))
    assert.ok(ids.includes('webgl-royale-loop'))
    assert.ok(ids.includes('webgl-moba-loop'))
    assert.ok(ids.includes('webgl-wilds-loop'))
    assert.ok(ids.includes('webgl-runner-loop'))
    assert.ok(ids.includes('webgl-defense-loop'))
    assert.deepEqual(ids, PLATFORM_EXAMPLE_IDS)
  })

  it('native Studio catalog index includes every platform example id', () => {
    const indexPath = join(
      dirname(fileURLToPath(import.meta.url)),
      '../../../apps/mobile-shell/android/app/src/test/resources/studio/platform-examples-index.json',
    )
    const rows = JSON.parse(readFileSync(indexPath, 'utf8')) as Array<{
      id: string
    }>
    assert.deepEqual(
      rows.map((row) => row.id),
      PLATFORM_EXAMPLE_IDS,
    )
    assert.ok(rows.some((row) => row.id === 'voxel-runtime'))
    assert.ok(rows.some((row) => row.id === 'voxel-scene'))
    assert.ok(rows.some((row) => row.id === 'voxel-speech'))
    assert.ok(rows.some((row) => row.id === 'voxel-play'))
  })

  it('keeps catalog bodies in sync with sibling .js files', () => {
    const prev = getLocale()
    setLocaleForTests('zh-CN')
    try {
      for (const meta of listPlatformExamples({ allowHeavy: true })) {
        const disk = readFileSync(join(EXAMPLES_DIR, meta.filename), 'utf8')
        const ex = readPlatformExample(meta.id, { allowHeavy: true })
        assert.equal(
          ex.body,
          disk,
          `catalog body drift for ${meta.filename}; regenerate catalog or edit both`,
        )
      }
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('light-app-tests requires a main-path walk after the first version', () => {
    const ex = readPlatformExample('light-app-tests')
    assert.match(ex.body, /first version from a blank starter/)
    assert.match(ex.body, /click \/ fill \/ expectText, not only expectVisible/)
    assert.match(ex.body, /pocketTest\.click/)
    assert.match(ex.body, /Not interact_preview/)
    assert.match(ex.body, /must not replace run_tests/)
    assert.match(ex.body, /write\/update tests\/ui\.js → run_tests → finish/)
    assert.doesNotMatch(ex.body, /if tests\/ui\*\.js or tests\/unit\*\.js exist/)
  })

  it('capability-invoke says the host heals official connections in place', () => {
    const ex = readPlatformExample('capability-invoke')
    assert.match(ex.body, /当场补齐/)
    assert.doesNotMatch(ex.body, /去设置开通/)
    assert.match(ex.body, /read_provider_docs/)
    assert.match(ex.body, /register_http_routes/)
    assert.match(ex.body, /web_search/)
    assert.match(ex.body, /不要先 web_search/)
    assert.doesNotMatch(ex.body, /Notion|Nextcloud|Google|Obsidian|微信/)
    assert.match(AGENT_SYSTEM_PROMPT, /read_provider_docs/)
    assert.match(AGENT_SYSTEM_PROMPT, /register_http_routes/)
  })

  it('mine-host-mesh and mine-host-speech stay on product APIs without invented origins', () => {
    assert.equal(PLATFORM_EXAMPLE_IDS.includes('mine-host-mesh'), false)
    const speech = readPlatformExample('mine-host-speech')
    assert.match(speech.body, /speech\.record/)
    assert.match(speech.body, /speech\.recognize/)
    assert.match(speech.body, /Do not invent peer origins/)
    assert.doesNotMatch(speech.body, /settings\.mine|probe\.|host-rpc/)
    assert.match(AGENT_SYSTEM_PROMPT, /mine-host-mesh/)
    assert.match(AGENT_SYSTEM_PROMPT, /mine-host-speech/)
    const camera = readPlatformExample('mine-host-camera')
    assert.match(camera.body, /camera\.start/)
    assert.match(camera.body, /Do not invent peer origins/)
    assert.match(camera.body, /Do not call getUserMedia/)
    assert.doesNotMatch(camera.body, /settings\.mine|probe\.|host-rpc/)
    assert.match(AGENT_SYSTEM_PROMPT, /mine-host-camera/)
  })

  it('list-preview documents sepzok.listPreview and forbids description', () => {
    const ex = readPlatformExample('list-preview')
    assert.match(ex.body, /sepzok\.listPreview/)
    assert.match(ex.body, /set_meta/)
    assert.match(ex.body, /description/)
    assert.match(ex.body, /勿 HTML|纯文本/)
    assert.doesNotMatch(ex.body, /首页列表/)
  })

  it('home-widget documents set_meta homeWidget and forbids 100vh', () => {
    const ex = readPlatformExample('home-widget')
    assert.match(ex.body, /set_meta/)
    assert.match(ex.body, /homeWidget/)
    assert.match(ex.body, /widget\.html/)
    assert.match(ex.body, /function widgetHtml/)
    assert.match(ex.body, /<!doctype html>/)
    assert.match(ex.body, /<button type="button"/)
    assert.match(ex.body, /stopPropagation/)
    assert.match(ex.body, /__sepzokRuntimeSurface/)
    assert.match(ex.body, /overflow-x:hidden/)
    assert.match(ex.body, /height:100%/)
    assert.doesNotMatch(ex.body, /100vh|100dvh/)
    assert.doesNotMatch(ex.body, /首页列表/)
    assert.match(ex.body, /home-widget-skeleton/)
    assert.match(AGENT_SYSTEM_PROMPT, /home-widget/)
    assert.match(AGENT_SYSTEM_PROMPT, /home-widget-skeleton/)
  })

  it('ports-emit documents emit, publish, pull, request, handler and set_meta packageKey', () => {
    const ex = readPlatformExample('ports-emit')
    assert.match(ex.body, /set_meta/)
    assert.match(ex.body, /packageKey/)
    assert.match(ex.body, /handler: 'ports\/fromMaterial\.js'/)
    assert.match(ex.body, /sepzok\.ports\.emit/)
    assert.match(ex.body, /sepzok\.ports\.publish/)
    assert.match(ex.body, /sepzok\.ports\.pull/)
    assert.match(ex.body, /sepzok\.ports\.request/)
    assert.match(ex.body, /sepzok\.ports\.subscribe/)
    assert.match(ex.body, /function handlePort/)
    assert.match(ex.body, /preferredPackageKey/)
    assert.match(ex.body, /宿主出「查看」/)
    assert.match(ex.body, /不要传 open:true/)
    assert.doesNotMatch(ex.body, /open 默认 true/)
    assert.doesNotMatch(ex.body, /openApp/)
    assert.doesNotMatch(ex.body, /setInterval\s*\(\s*pull/)
    assert.match(AGENT_SYSTEM_PROMPT, /ports-emit/)
    assert.match(AGENT_SYSTEM_PROMPT, /publish \/ pull/)
  })

  it('home-quick-actions documents set_meta quickActions and consume', () => {
    const ex = readPlatformExample('home-quick-actions')
    assert.match(ex.body, /set_meta/)
    assert.match(ex.body, /quickActions/)
    assert.match(ex.body, /sepzok\.quickAction/)
    assert.match(ex.body, /consume/)
    assert.match(ex.body, /最多 6/)
    assert.match(ex.body, /arguments/)
    assert.match(AGENT_SYSTEM_PROMPT, /home-quick-actions/)
    assert.match(ex.body, /宫格长按|管理列表/)
  })

  it('app-as-capability consumes arguments.text', () => {
    const ex = readPlatformExample('app-as-capability')
    assert.match(ex.body, /arguments\.text/)
    assert.match(ex.body, /sepzok\.quickAction/)
    assert.match(ex.body, /consume/)
    assert.match(AGENT_SYSTEM_PROMPT, /app-as-capability/)
  })

  it('light-app-action-provide writes plan flags and quickActions', () => {
    const ex = readPlatformExample('light-app-action-provide')
    assert.match(ex.body, /provideActions/)
    assert.match(ex.body, /update_create_plan/)
    assert.match(ex.body, /quickActions/)
    assert.match(ex.body, /sepzok\.quickAction/)
    assert.match(AGENT_SYSTEM_PROMPT, /light-app-action-provide/)
  })

  it('light-app-action-invoke writes invokeActions and capability.invoke', () => {
    const ex = readPlatformExample('light-app-action-invoke')
    assert.match(ex.body, /invokeActions/)
    assert.match(ex.body, /sepzok\.capability\.invoke/)
    assert.match(ex.body, /pkg:/)
    assert.match(ex.body, /requestedCapabilities/)
    assert.match(ex.body, /只 set_meta requestedCapabilities 不够/)
    assert.match(ex.body, /不要空 catch/)
    assert.match(ex.body, /每加一条/)
    assert.match(AGENT_SYSTEM_PROMPT, /light-app-action-invoke/)
    assert.match(AGENT_SYSTEM_PROMPT, /只登记 requestedCapabilities 不能 finish/)
    assert.match(AGENT_SYSTEM_PROMPT, /不要空 catch/)
  })

  it('home-widget says the launcher grid is the desktop', () => {
    const ex = readPlatformExample('home-widget')
    assert.match(ex.body, /宫格/)
    assert.doesNotMatch(ex.body, /#f7f1e8|#c45c26/)
  })

  it('home-host-bridge does not replace the launcher desktop', () => {
    const ex = readPlatformExample('home-host-bridge')
    assert.match(ex.body, /五项|dock/)
    assert.match(ex.body, /不要替换桌面|Do not replace the desktop/)
  })

  it('scan-dispatch documents set_meta acceptScan and consume', () => {
    const ex = readPlatformExample('scan-dispatch')
    assert.match(ex.body, /set_meta/)
    assert.match(ex.body, /acceptScan/)
    assert.match(ex.body, /sepzok\.scan/)
    assert.match(ex.body, /consume/)
    assert.match(ex.body, /搜索栏里扫一扫/)
    assert.doesNotMatch(ex.body, /右上角扫一扫/)
    assert.match(AGENT_SYSTEM_PROMPT, /scan-dispatch/)
  })

  it('weixin-desk-cloud documents selfhost shop and WeChat guest page', () => {
    const ex = readPlatformExample('weixin-desk-cloud')
    assert.match(ex.body, /weixin-desk\/shops/)
    assert.match(ex.body, /weixin-desk\/g\//)
    assert.match(ex.body, /sepzok\.cloud\.getApiBase/)
    assert.match(ex.body, /shop_selfhost_only/)
    assert.match(ex.body, /已认领的 peer/)
    assert.doesNotMatch(ex.body, /设置里添加我的服务|Add My service/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('weixin-chat-cloud documents CloudBase rooms and WeChat guest page', () => {
    const ex = readPlatformExample('weixin-chat-cloud')
    assert.match(ex.body, /weixin-chat\/profiles/)
    assert.match(ex.body, /weixin-chat\/g\//)
    assert.match(ex.body, /weixin-chat\/rooms\/join/)
    assert.match(ex.body, /openclawQrcode/)
    assert.match(ex.body, /openclawUserToken|sepzok\.connections/)
    assert.match(ex.body, /openclaw-weixin/)
    assert.match(ex.body, /sepzok\.cloud\.getApiBase/)
    assert.doesNotMatch(ex.body, /weixin-clawbot/)
    assert.match(ex.body, /sepzok\.share\.send/)
    assert.match(ex.body, /weixin-desk/)
    assert.match(ex.body, /cloudRunScaleToZero/)
    assert.match(ex.body, /\/v1\/llm\/ready/)
    assert.match(ex.body, /throw new Error\('weixin-chat 失败'\)/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('remind-schedule documents installed-app system alarms', () => {
    const ex = readPlatformExample('remind-schedule')
    assert.match(ex.body, /sepzok\.remind/)
    assert.match(ex.body, /['"]persist['"]/)
    assert.match(ex.body, /system alarm/)
    assert.match(ex.body, /setTimeout/)
  })

  it('cloud-fn-rpc documents sepzok.cloud.fn invoke without a typed URL', () => {
    const ex = readPlatformExample('cloud-fn-rpc')
    assert.match(ex.body, /sepzok\.cloud\.fn/)
    assert.match(ex.body, /invoke/)
    assert.match(ex.body, /backendId/)
    assert.match(ex.body, /sepzok\.cloud\.fn\.publish/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('cloud-fn-pair documents mailbox enqueue without a typed URL', () => {
    const ex = readPlatformExample('cloud-fn-pair')
    assert.match(ex.body, /sepzok\.cloud\.fn/)
    assert.match(ex.body, /heartbeat/)
    assert.match(ex.body, /enqueue/)
    assert.match(ex.body, /pull/)
    assert.match(ex.body, /已记下，等开门后处理/)
    assert.match(ex.body, /inbox_full|enqueue_rate/)
    assert.match(ex.body, /cloud-selfhost/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('cloud-fn-room documents poll rooms without a typed URL', () => {
    const ex = readPlatformExample('cloud-fn-room')
    assert.match(ex.body, /createRoom/)
    assert.match(ex.body, /joinRoom/)
    assert.match(ex.body, /poll/)
    assert.match(ex.body, /inviteCode/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('cloud-cap-store documents library retirement not listApps success', () => {
    const ex = readPlatformExample('cloud-cap-store')
    assert.match(ex.body, /cloud_library_retired|已退役/)
    assert.match(ex.body, /peer-shop-guest|peer-fn-room/)
    assert.doesNotMatch(ex.body, /await cap\.listApps\(/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
    assert.match(ex.description, /已退役|Retired/i)
    assert.doesNotMatch(ex.description, /listApps/)
  })

  it('cloud-cap-thin-backend documents process retirement', () => {
    const ex = readPlatformExample('cloud-cap-thin-backend')
    assert.match(ex.body, /cloud_library_retired|已退役/)
    assert.match(ex.body, /peer-fn-room/)
    assert.doesNotMatch(ex.body, /createProcess/)
    assert.match(ex.description, /已退役|Retired/i)
    assert.doesNotMatch(ex.description, /createProcess/)
  })

  it('cloud-cap-match-admit documents match is not offered', () => {
    const ex = readPlatformExample('cloud-cap-match-admit')
    assert.match(ex.body, /不做|not offered|No global stranger match/i)
    assert.match(ex.body, /peer-fn-room/)
    assert.doesNotMatch(ex.body, /createProcess/)
    assert.match(ex.description, /不做|No official lobby|not offered/i)
    assert.doesNotMatch(ex.description, /createProcess/)
  })

  it('cloud-api-base documents host-resolved API root', () => {
    const ex = readPlatformExample('cloud-api-base')
    assert.match(ex.body, /sepzok\.cloud\.getApiBase/)
    assert.match(ex.body, /设置里登录/)
    assert.match(ex.body, /cloud\.api facade|official cloud-function/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('mine-connect documents the retired connect payload', () => {
    const ex = readPlatformExample('mine-connect')
    assert.match(ex.body, /cloud_library_retired|已退役/)
    assert.match(ex.body, /peer-shop-guest/)
    assert.match(ex.body, /getApiBase/)
    assert.doesNotMatch(ex.body, /encodeMineConnect/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('peer-shop-guest is a peer light-app guest page', () => {
    const ex = readPlatformExample('peer-shop-guest')
    assert.match(ex.body, /guest\/index\.html|客人/)
    assert.match(ex.body, /peer/)
    assert.doesNotMatch(ex.body, /CLOUD_SERVICE=mine|cloud-cap\/apps/)
  })

  it('peer-staff-login keeps staff accounts in the app', () => {
    const ex = readPlatformExample('peer-staff-login')
    assert.match(ex.body, /staffLogin|addStaff/)
    assert.doesNotMatch(ex.body, /Better Auth|添加我的服务/)
  })

  it('peer-fn-room is in-app rooms not host /v1/fn', () => {
    const ex = readPlatformExample('peer-fn-room')
    assert.match(ex.body, /createRoom|postRoom/)
    assert.doesNotMatch(ex.body, /sepzok\.cloud\.fn/)
  })

  it('cloud-todo-store documents rpc publish and share without API root', () => {
    const ex = readPlatformExample('cloud-todo-store')
    assert.match(ex.body, /sepzok\.cloud\.fn/)
    assert.match(ex.body, /ownerInvoke:\s*false/)
    assert.match(ex.body, /sepzok-cloud-todo:v1/)
    assert.match(ex.body, /kvPut|todos/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('cloud-todo-client documents share parse and Settings empty state', () => {
    const ex = readPlatformExample('cloud-todo-client')
    assert.match(ex.body, /sepzok-cloud-todo:v1/)
    assert.match(ex.body, /kvGet|loadTodos/)
    assert.match(ex.body, /已认领|claimed peer/)
    assert.doesNotMatch(ex.body, /设置里添加我的服务|Add My service/)
    assert.doesNotMatch(ex.body, /先填写随造云地址/)
  })

  it('companion-act documents the light-app action loop', () => {
    const ex = readPlatformExample('companion-act')
    assert.match(ex.body, /<act skill/)
    assert.match(ex.body, /chatStream/)
    assert.match(ex.body, /sepzok\.remind/)
    assert.match(ex.body, /mode:\s*['"]persist['"]/)
    assert.match(ex.body, /勿在 iframe 跑电脑上的助手|Do not run a desktop-agent loop/)
    assert.match(ex.body, /leading system prompt stable|固定/)
  })

  it('openclaw-weixin-channel documents CloudBase claim/send/poll', () => {
    const ex = readPlatformExample('openclaw-weixin-channel')
    assert.match(ex.body, /openclaw-weixin\/claim/)
    assert.doesNotMatch(ex.body, /weixin-clawbot/)
    assert.match(ex.body, /qrcode/)
    assert.match(ex.body, /BarcodeDetector/)
    assert.match(ex.body, /sepzok\.media\.scanQr/)
    assert.match(ex.body, /sepzok\.media\.pick/)
    assert.match(ex.body, /sepzok\.cloud\.getApiBase/)
    assert.match(ex.body, /sepzok\.connections/)
    assert.doesNotMatch(ex.body, /连接地址/)
  })

  it('connections-reuse documents shared pairing vault', () => {
    const ex = readPlatformExample('connections-reuse')
    assert.match(ex.body, /sepzok\.connections/)
    assert.match(ex.body, /kind:\s*['"]openclaw['"]/)
    assert.match(ex.body, /openclawUserToken|openclawQrcode/)
    assert.match(ex.body, /list\(/)
    assert.match(ex.body, /publish/)
    assert.match(ex.body, /asks the user/)
  })

  it('system prompt indexes keep-alive-session', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /keep-alive-session/)
    assert.match(AGENT_SYSTEM_PROMPT, /sepzok\.keepAlive/)
  })

  it('system prompt indexes actor2d-starter', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /actor2d-starter/)
    assert.match(AGENT_SYSTEM_PROMPT, /setViseme/)
  })

  it('keep-alive-session documents sepzok.keepAlive and intercom session', () => {
    const ex = readPlatformExample('keep-alive-session')
    assert.match(ex.body, /sepzok\.keepAlive/)
    assert.match(ex.body, /getCapabilities/)
    assert.match(ex.body, /persistent/)
    assert.match(ex.body, /shortLived/)
    assert.match(ex.body, /sepzok\.remind/)
    assert.match(ex.body, /对讲/)
    assert.match(ex.body, /Do NOT probe SepzokAndroid/)
  })

  it('translate-oneshot documents sepzok.translate and sepzok-translate', () => {
    const ex = readPlatformExample('translate-oneshot')
    assert.match(ex.body, /sepzok\.translate/)
    assert.match(ex.body, /sepzok-translate/)
    assert.match(ex.body, /translate/)
    assert.match(ex.body, /hasSepzokTranslate/)
    assert.match(ex.body, /勿用 sepzok\.ai \/ sepzok\.slm|Do not call sepzok\.ai/)
  })

  it('activity-steps documents sepzok.activity and unsupported without pedometer', () => {
    const ex = readPlatformExample('activity-steps')
    assert.match(ex.body, /sepzok\.activity/)
    assert.match(ex.body, /sepzok-activity/)
    assert.match(ex.body, /getSteps/)
    assert.match(ex.body, /completeDay/)
    assert.match(ex.body, /unsupported/)
    assert.match(ex.body, /Do not fake a number/)
    assert.match(ex.body, /activity_steps/)
    assert.doesNotMatch(ex.body, /reason: 'preview'/)
    assert.doesNotMatch(ex.body, /Health Connect/)
  })

  it('gamepad-input documents sepzok.gamepad without iframe getGamepads', () => {
    const ex = readPlatformExample('gamepad-input')
    assert.match(ex.body, /sepzok\.gamepad/)
    assert.match(ex.body, /sepzok-gamepad/)
    assert.match(ex.body, /getCapabilities/)
    assert.match(ex.body, /Do not call navigator\.getGamepads/)
    assert.match(ex.body, /capabilities: \['gamepad'\]/)
  })

  it('motion-tilt documents sepzok.motion and host DeviceMotionEvent', () => {
    const ex = readPlatformExample('motion-tilt')
    assert.match(ex.body, /sepzok\.motion/)
    assert.match(ex.body, /sepzok-motion/)
    assert.match(ex.body, /getReading/)
    assert.match(ex.body, /subscribe/)
    assert.match(ex.body, /DeviceMotionEvent/)
    assert.match(ex.body, /unsupported/)
    assert.match(ex.body, /[Dd]o not fake 9\.8|勿伪造 9\.8/)
    assert.match(ex.body, /capabilities: \['motion'\]/)
    assert.match(ex.body, /Do not probe DeviceMotionEvent/)
    assert.match(ex.body, /左侧朝下时 ax > 0/)
    assert.match(ex.body, /steer = -ax\/9\.8/)
    assert.match(ex.body, /-screenAx \/ 9\.8/)
    assert.match(ex.body, /270/)
    assert.match(ex.body, /认 ax \/ ay 数字即可/)
    assert.match(ex.body, /reading\.ok === false/)
    assert.match(AGENT_SYSTEM_PROMPT, /正转向取反/)
    assert.match(AGENT_SYSTEM_PROMPT, /subscribe 认 ax\/ay，勿只认 ok/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /negate for screen-right steer/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /subscribe reads ax\/ay, do not require ok/)
    assert.doesNotMatch(ex.body, /if \(!reading\.ok\) return/)
    assert.doesNotMatch(ex.body, /if \(!reading \|\| !reading\.ok\)/)
    assert.doesNotMatch(ex.body, /landscape \? ay \/ 9\.8 : ax \/ 9\.8/)
    assert.doesNotMatch(ex.body, /addEventListener\([^)]*devicemotion/i)
    assert.doesNotMatch(ex.body, /SepzokAndroid\./)
    assert.doesNotMatch(ex.body, /Math\.sqrt\(ax \* ax \+ ay \* ay \+ az \* az\)/)
  })

  it('motion-shake documents host-computed sepzok.shake', () => {
    const ex = readPlatformExample('motion-shake')
    assert.match(ex.body, /sepzok\.shake/)
    assert.match(ex.body, /sepzok-shake/)
    assert.match(ex.body, /subscribe/)
    assert.match(ex.body, /DeviceMotionEvent/)
    assert.match(ex.body, /unsupported/)
    assert.doesNotMatch(ex.body, /reason: 'preview'/)
    assert.match(ex.body, /capabilities: \['shake'\]/)
    assert.match(ex.body, /\{ t, strength \}/)
    assert.match(ex.body, /Do not probe DeviceMotionEvent/)
    assert.doesNotMatch(ex.body, /Math\.sqrt\(ax \* ax \+ ay \* ay \+ az \* az\)/)
    assert.doesNotMatch(ex.body, /addEventListener\([^)]*devicemotion/i)
    assert.doesNotMatch(ex.body, /reading\.ax/)
    assert.match(AGENT_SYSTEM_PROMPT, /motion-shake/)
  })

  it('files-save documents sepzok.files and sepzok-files', () => {
    const ex = readPlatformExample('files-save')
    assert.match(ex.body, /requests host consent/)
    for (const method of ['readPrivate', 'writePrivate', 'removePrivate']) {
      assert.ok(ex.body.includes('sepzok.files.' + method))
    }
    assert.match(ex.body, /sepzok\.files/)
    assert.match(ex.body, /sepzok-files/)
    assert.match(ex.body, /files_save/)
    assert.match(ex.body, /256KB/)
    assert.match(ex.body, /64MB/)
    assert.match(ex.body, /Do not pass dest/)
    assert.match(ex.body, /share\.send/)
    assert.match(ex.body, /Do not probe SepzokAndroid/)
    assert.match(ex.body, /localStorage/)
    assert.match(AGENT_SYSTEM_PROMPT, /files-save/)
  })

  it('media-pick documents sepzok.media and sepzok-media', () => {
    const ex = readPlatformExample('media-pick')
    assert.match(ex.body, /sepzok\.media/)
    assert.match(ex.body, /sepzok-media/)
    assert.match(ex.body, /media_pick/)
    assert.match(ex.body, /getUserMedia/)
    assert.match(ex.body, /media_images/)
    assert.match(ex.body, /scanQr/)
    assert.match(ex.body, /jsQR/)
    assert.match(ex.body, /No live preview/)
    assert.match(ex.body, /installed Android\/iOS/)
    assert.match(ex.body, /purpose/)
    assert.match(ex.body, /display/)
    assert.match(ex.body, /相册与拍照/)
    assert.match(ex.body, /sepzok\.camera/)
    assert.match(ex.body, /sepzok\.detect/)
    assert.match(ex.body, /sepzok\.media\.ingest/)
    assert.match(ex.body, /ingestFromFiles/)
    assert.match(ex.body, /Paste \/ drag-and-drop/)
  })

  it('camera-preview transfers ImageBitmap and forbids iframe getUserMedia', () => {
    const ex = readPlatformExample('camera-preview')
    assert.match(ex.body, /sepzok-camera/)
    assert.match(ex.body, /camera_preview/)
    assert.match(ex.body, /sepzok\.camera\.start/)
    assert.match(ex.body, /subscribe/)
    assert.match(ex.body, /ImageBitmap|bitmap\.close/)
    assert.match(ex.body, /getUserMedia/)
    assert.doesNotMatch(ex.body, /getUserMedia\s*\(/)
    assert.doesNotMatch(ex.body, /toDataURL|image\/jpeg|frame\.dataUrl/)
    assert.doesNotMatch(ex.body, /请在安装版|打不开相机|Open live camera in the installed/)
    assert.match(ex.body, /sepzok\.camera 未注入/)
    assert.match(ex.body, /sepzok\.detect/)
    assert.match(ex.body, /我的设备/)
  })

  it('session-data uses sepzok.session and never types ports', () => {
    const ex = readPlatformExample('session-data')
    assert.match(ex.body, /sepzok-session/)
    assert.match(ex.body, /session_data/)
    assert.match(ex.body, /sepzok\.session/)
    assert.match(ex.body, /\.open\(/)
    assert.match(ex.body, /\.search\(/)
    assert.doesNotMatch(ex.body, /4531|127\.0\.0\.1|x-user-groups|baseUrl/)
  })

  it('detect examples return boxes only and never send pixels', () => {
    const still = readPlatformExample('detect-still')
    const watch = readPlatformExample('detect-watch')
    assert.match(still.body, /sepzok-detect/)
    assert.match(still.body, /sepzok\.detect\.detect/)
    assert.match(still.body, /source: 'album'/)
    assert.match(still.body, /source: 'camera'/)
    assert.doesNotMatch(still.body, /source:\s*'dataUrl'|mlkit|yolov8|ultralytics/i)
    assert.match(watch.body, /sepzok\.detect\.watch/)
    assert.match(watch.body, /onFrame/)
    assert.match(watch.body, /need_live_preview|无预览/)
    assert.doesNotMatch(watch.body, /getUserMedia\s*\(|source:\s*'dataUrl'/)
  })

  it('local-storage-prefix documents host bridge + try/catch', () => {
    const ex = readPlatformExample('local-storage-prefix')
    assert.match(ex.body, /no allow-same-origin/)
    assert.match(ex.body, /localStorage bridge/)
    assert.match(ex.body, /try\/catch|try \{/)
    assert.match(ex.body, /空间不足或隐私模式/)
    assert.match(ex.body, /files-save/)
    assert.match(ex.body, /data URL/)
  })

  it('data-schema-migrate documents inspect then up/down without wipe', () => {
    const ex = readPlatformExample('data-schema-migrate')
    assert.match(ex.body, /list_app_storage/)
    assert.match(ex.body, /run_data_migration/)
    assert.match(ex.body, /data-schema\.json/)
    assert.match(ex.body, /migrations\/2\.js/)
    assert.match(ex.body, /APP_MIGRATIONS/)
    assert.match(ex.body, /up:\s*function/)
    assert.match(ex.body, /down:\s*function/)
    assert.match(ex.body, /does not wipe|不清空/)
  })

  it('formats list and example content', () => {
    const list = formatPlatformExampleList()
    assert.match(list, /remind-schedule/)
    assert.match(list, /alert-call/)
    assert.match(list, /mobile-safe-layout/)
    assert.match(list, /lan-room/)
    assert.match(list, /openclaw-weixin-channel/)
    assert.match(list, /connections-reuse/)
    assert.match(list, /weixin-desk-cloud/)
    assert.match(list, /companion-act/)
    assert.match(list, /weixin-chat-cloud/)
    assert.match(list, /cloud-api-base/)
    assert.match(list, /约束包升级项/)
    assert.match(list, /read_platform_example/)

    const merged = formatMergedPlatformExampleList(undefined, [
      {
        id: 'remind-schedule',
        title: 'overridden title',
        description: 'from pack',
      },
      {
        id: 'remote-only-example',
        title: 'remote only',
        description: 'pack-only id',
      },
    ])
    assert.match(merged, /remind-schedule：overridden title — from pack/)
    assert.match(merged, /remote-only-example：remote only — pack-only id/)

    const body = formatPlatformExample('remind-schedule')
    assert.match(body, /sepzok\.remind/)
    assert.match(body, /id=remind-schedule/)
    assert.match(body, /auto-close|brief/)
    assert.match(body, /persist/)

    const alertBody = formatPlatformExample('alert-call')
    assert.match(alertBody, /sepzok\.alert/)
    assert.match(alertBody, /id=alert-call/)
    assert.match(alertBody, /present/)
    assert.match(alertBody, /getCapabilities/)
    assert.match(alertBody, /requestPermission/)
    assert.match(alertBody, /backgroundReliable/)
    assert.match(alertBody, /SepzokAndroid/)
    assert.match(alertBody, /onAction/)

    const layout = formatPlatformExample('mobile-safe-layout')
    assert.match(layout, /installKeyboardAssist/)
    assert.match(layout, /safe-area-inset-top/)
    assert.match(layout, /var\(--safe-t/)
    assert.match(layout, /visualViewport/)
    assert.match(layout, /--keyboard-inset/)
    assert.match(layout, /LAYOUT_ASSIST|--vvh/)
    assert.match(layout, /__sepzokLayoutAssistInjected/)
    assert.match(layout, /overflow-wrap:break-word/)
    assert.match(layout, /100vw/)
    assert.match(layout, /open \? vv\.height : window\.innerHeight/)

    const dense = formatPlatformExample('mobile-dense-workbench')
    assert.match(dense, /id=mobile-dense-workbench/)
    assert.match(dense, /grid-template-rows:auto minmax\(0,1fr\) auto/)
    assert.match(dense, /\.workspace-scroll\{height:100%;min-height:0;overflow:auto/)
    assert.match(dense, /\.tool-body\{min-height:0;overflow:auto/)
    assert.match(dense, /class="tool-group"/)
    assert.match(dense, /\.tool-sheet\[hidden\]\{display:none/)
    assert.match(dense, /bottom:var\(--dock-h\)/)
    assert.match(dense, /@media\(min-width:768px\)/)
    assert.match(dense, /禁止纵向卡片流/)
    assert.match(AGENT_SYSTEM_PROMPT, /mobile-dense-workbench：/)
    assert.match(AGENT_SYSTEM_PROMPT, /禁止纵向卡片流/)

    const denseScale = formatPlatformExample('mobile-dense-workbench-scale')
    assert.match(denseScale, /先读 mobile-dense-workbench/)
    assert.match(denseScale, /sceneId: 'intro'/)
    assert.match(denseScale, /selectedId/)
    assert.match(denseScale, /rememberComplexView/)
    assert.match(denseScale, /COMPLEX_ACTIONS\[selected \? selected\.type : 'none'\]/)
    assert.match(denseScale, /\['对象', '编辑', '效果', '导出', '更多操作'\]/)
    assert.match(denseScale, /command-search/)
    assert.match(denseScale, /addEventListener\('input'/)
    assert.match(denseScale, /textContent\.includes\(query\)/)
    assert.match(denseScale, /data-list-open/)
    assert.match(denseScale, /role="tab" class="scene-tab"/)
    assert.match(denseScale, /<div role="tablist">/)
    assert.match(AGENT_SYSTEM_PROMPT, /mobile-dense-workbench-scale：/)
    assert.match(AGENT_SYSTEM_PROMPT, /固定模式最多五项/)

    const orientation = formatPlatformExample('preferred-orientation')
    assert.match(orientation, /preferredOrientation/)
    assert.match(orientation, /landscape/)
    assert.match(orientation, /勿让用户改系统旋转/)
    assert.match(orientation, /set_meta/)
    assert.match(orientation, /standalone/)
    assert.match(orientation, /打开横屏/)
    assert.match(orientation, /workbench/)
    assert.match(orientation, /Studio edit chrome stays portrait/)
    assert.match(orientation, /overlay-modal-center/)
    assert.match(orientation, /Do NOT try to patch host #root/)

    const overlay = formatPlatformExample('overlay-modal-center')
    assert.match(overlay, /id=overlay-modal-center/)
    assert.match(overlay, /OUT OF SCOPE/)
    assert.match(overlay, /#root/)
    assert.match(overlay, /overflow:hidden/)
    assert.match(overlay, /panel-actions/)
    assert.match(overlay, /max\(12px,var\(--safe-t\),var\(--safe-b\)\)/)
    assert.match(overlay, /--pocket-preview-safe-t/)

    const device = formatPlatformExample('device-wake-haptic')
    assert.match(device, /sepzok\.device/)
    assert.match(device, /keepAwake/)
    assert.match(device, /vibrate/)
    assert.match(device, /getCapabilities/)
    assert.match(device, /id=device-wake-haptic/)
    assert.match(device, /Vibrator|screen flag/)

    const activity = formatPlatformExample('activity-steps')
    assert.match(activity, /sepzok\.activity/)
    assert.match(activity, /getSteps/)
    assert.match(activity, /id=activity-steps/)
    assert.match(activity, /unsupported/)

    const motion = formatPlatformExample('motion-tilt')
    assert.match(motion, /sepzok\.motion/)
    assert.match(motion, /getReading/)
    assert.match(motion, /id=motion-tilt/)
    assert.match(motion, /DeviceMotionEvent/)
    assert.match(motion, /unsupported/)
    assert.match(motion, /Do not probe DeviceMotionEvent/)

    const canvas2d = formatPlatformExample('canvas-2d-game')
    assert.match(canvas2d, /id=canvas-2d-game/)
    assert.match(canvas2d, /Use when the chosen approach is DOM or Canvas 2D/)
    assert.match(canvas2d, /Do not start Three\.js/)
    assert.match(canvas2d, /getContext\('2d'\)/)
    assert.match(canvas2d, /requestAnimationFrame/)
    assert.doesNotMatch(canvas2d, /THREE/)

    const clipboard = formatPlatformExample('clipboard-write')
    assert.match(clipboard, /sepzok\.clipboard/)
    assert.match(clipboard, /clipboard\.write/)
    assert.match(clipboard, /id=clipboard-write/)

    const media = formatPlatformExample('media-pick')
    assert.match(media, /sepzok\.media/)
    assert.match(media, /media\.pick/)
    assert.match(media, /sepzok-media/)
    assert.match(media, /id=media-pick/)

    const filesSave = formatPlatformExample('files-save')
    assert.match(filesSave, /sepzok\.files/)
    assert.match(filesSave, /files\.save/)
    assert.match(filesSave, /sepzok-files/)
    assert.match(filesSave, /id=files-save/)

    const statusBar = formatPlatformExample('status-bar-theme')
    assert.match(statusBar, /themeColor/)
    assert.match(statusBar, /colorScheme/)
    assert.match(statusBar, /set_meta/)
    assert.match(statusBar, /systemUiRpc/)
    assert.match(statusBar, /themeColor: '#f4f6fa', colorScheme: 'light'/)
    assert.match(statusBar, /mountThemedShell\(app, '#f4f6fa', 'light'\)/)
    assert.match(statusBar, /Games \/ night-use immersive/)

    const themeSwitch = formatPlatformExample('app-theme-switch')
    assert.match(themeSwitch, /prefers-color-scheme/)
    assert.match(themeSwitch, /跟随系统/)
    assert.match(themeSwitch, /#f4f6fa/)

    const lan = formatPlatformExample('lan-room')
    assert.match(lan, /sepzok\.lan/)
    assert.match(lan, /createRoom/)
    assert.match(lan, /joinText/)
    assert.match(lan, /isAvailable/)
    assert.match(lan, /npm run dev/)
    assert.doesNotMatch(lan, /Studio preview → unavailable/)

    const webSearch = formatPlatformExample('web-search')
    assert.match(webSearch, /sepzok-web/)
    assert.match(webSearch, /web_search/)
    assert.match(webSearch, /news_headlines/)
    assert.match(webSearch, /CLOUD_WSA_API_KEY|预览/)

    const speechTts = formatPlatformExample('speech-tts')
    assert.match(speechTts, /sepzok\.speech/)
    assert.match(speechTts, /speech_synthesis/)
    assert.match(speechTts, /sepzok-speech/)
    assert.match(speechTts, /勿硬编码/)
    assert.match(speechTts, /getSpeakers/)
    assert.match(speechTts, /selectSpeaker/)
    assert.match(speechTts, /getEmotions/)
    assert.match(speechTts, /selectEmotion/)
    assert.match(speechTts, /空列表/)
    assert.match(speechTts, /style/)
    assert.match(speechTts, /用说书的语气/)
    assert.match(speechTts, /speed/)
    assert.match(speechTts, /分段合成/)
    assert.match(speechTts, /prepare/)
    assert.match(speechTts, /assets/)
    assert.match(speechTts, /speech-tts-cache/)
    assert.match(speechTts, /浏览器已下载本机模型/)
    assert.match(speechTts, /投屏客人页打开设备内语音/)
    assert.doesNotMatch(speechTts, /豆包/)

    const speechTtsCache = formatPlatformExample('speech-tts-cache')
    assert.match(speechTtsCache, /sepzok\.speech\.prepare/)
    assert.match(speechTtsCache, /sepzok\.speech\.speak/)
    assert.doesNotMatch(speechTtsCache, /write_file/)
    assert.match(speechTtsCache, /勿把 TTS/)

    const speechAsr = formatPlatformExample('speech-asr')
    assert.match(speechAsr, /sepzok\.speech/)
    assert.match(speechAsr, /speech_recognize/)
    assert.match(speechAsr, /sepzok\.speech\.record/)
    assert.match(speechAsr, /openHostAppSettings/)
    assert.match(speechAsr, /设置 → 语音|语音下载|已下载本机模型/)
    assert.match(speechAsr, /浏览器已下载本机模型/)
    assert.match(speechAsr, /投屏客人页打开设备内语音/)
    assert.match(speechAsr, /startHoldToTalkLive|按住说话/)
    assert.match(speechAsr, /松手停止|松手必须停/)
    assert.match(speechAsr, /bindHoldToTalk/)
    assert.match(speechAsr, /pointerup/)
    assert.match(speechAsr, /lostpointercapture/)
    assert.match(speechAsr, /stopWanted/)
    assert.match(speechAsr, /\.stop\(/)
    assert.match(speechAsr, /立刻有 \{ stop \}|returns \{ stop \} immediately/)
    assert.doesNotMatch(speechAsr, /短点当作开关/)
    assert.match(speechAsr, /sepzok\.speech\.listen/)
    assert.match(speechAsr, /onPartial/)
    assert.match(speechAsr, /后台识别/)
    assert.doesNotMatch(speechAsr, /getUserMedia\s*\(/)
    assert.doesNotMatch(speechAsr, /new MediaRecorder/)

    const speechMicLevel = formatPlatformExample('speech-mic-level')
    assert.match(speechMicLevel, /sepzok\.speech\.record/)
    assert.match(speechMicLevel, /\.level\(/)
    assert.match(speechMicLevel, /startAmbientMeter|roughDbFromRms/)
    assert.match(speechMicLevel, /speech_recognize/)
    assert.match(speechMicLevel, /openHostAppSettings/)
    assert.match(speechMicLevel, /勿.*getUserMedia|Do not getUserMedia/)
    assert.doesNotMatch(speechMicLevel, /navigator\.mediaDevices\.getUserMedia/)
    assert.doesNotMatch(speechMicLevel, /new MediaRecorder/)

    const speechMicProbe = formatPlatformExample('speech-mic-probe')
    assert.match(speechMicProbe, /sepzok\.speech\.record/)
    assert.match(speechMicProbe, /\.probe\(/)
    assert.match(speechMicProbe, /subscribe/)
    assert.match(speechMicProbe, /startProbeMeter|roughSpectrumBars|startPcmStream/)
    assert.match(speechMicProbe, /speech_recognize/)
    assert.match(speechMicProbe, /dropped/)
    assert.match(speechMicProbe, /勿.*getUserMedia|Do not iframe getUserMedia|Do not getUserMedia/)
    assert.doesNotMatch(speechMicProbe, /navigator\.mediaDevices\.getUserMedia/)
    assert.doesNotMatch(speechMicProbe, /new MediaRecorder/)

    const speechAsrWeb = formatPlatformExample('speech-asr-webaudio')
    assert.match(speechAsrWeb, /sepzok\.speech/)
    assert.match(speechAsrWeb, /speech_recognize/)
    assert.match(speechAsrWeb, /openHostAppSettings/)
    assert.match(speechAsrWeb, /已停用|retired|speech-asr/)
    assert.doesNotMatch(speechAsrWeb, /getUserMedia\s*\(/)
    assert.doesNotMatch(speechAsrWeb, /new MediaRecorder/)
    assert.doesNotMatch(speechAsrWeb, /豆包/)

    const speechIme = formatPlatformExample('speech-ime')
    assert.match(speechIme, /sepzok\.ime/)
    assert.match(speechIme, /claim\(\)/)
    assert.match(speechIme, /acceptKeyboard/)
    assert.match(speechIme, /set_meta/)
    assert.match(speechIme, /showPicker cycles Sepzok keyboards/)
    assert.match(speechIme, /surface === 'keyboard'/)
    assert.match(speechIme, /commit/)
    assert.match(speechIme, /setComposing/)
    assert.match(speechIme, /surrounding/)
    assert.match(speechIme, /sendKey/)
    assert.match(speechIme, /field\(\)\.secret/)
    assert.match(speechIme, /status\(\)\.available/)
    assert.match(speechIme, /安装版才能当手机键盘/)
    assert.match(speechIme, /Do not probe SepzokAndroid/)
    assert.match(speechIme, /dictateOnce/)
    assert.doesNotMatch(speechIme, /iframe 键盘/)
    assert.match(speechIme, /ime-pinyin/)
    assert.match(speechIme, /ime-pad-keys/)
    assert.match(speechIme, /ime-pad-fit/)
    assert.match(speechIme, /ime-pad-chrome/)
    assert.match(speechIme, /ime-keyboard-skeleton/)
    assert.match(AGENT_SYSTEM_PROMPT, /acceptKeyboard/)
    assert.match(AGENT_SYSTEM_PROMPT, /ime-pad-keys/)
    assert.match(AGENT_SYSTEM_PROMPT, /ime-pad-fit/)
    assert.match(AGENT_SYSTEM_PROMPT, /ime-pad-chrome/)
    assert.match(AGENT_SYSTEM_PROMPT, /ime-keyboard-skeleton/)
    assert.match(AGENT_SYSTEM_PROMPT, /键盘应用除外/)
    assert.match(AGENT_SYSTEM_PROMPT, /host-capability-fit/)
    assert.match(AGENT_SYSTEM_PROMPT, /明显少做一步/)
    assert.match(AGENT_SYSTEM_PROMPT, /换算、计分、纯清单/)
    assert.match(AGENT_SYSTEM_PROMPT, /按这些做/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /要不要加 AI/)

    const imePadKeys = formatPlatformExample('ime-pad-keys')
    assert.match(imePadKeys, /data-ime-key/)
    assert.match(imePadKeys, /data-ime-hold/)
    assert.match(imePadKeys, /pointerdown/)
    assert.match(imePadKeys, /pointerId/)
    assert.match(imePadKeys, /__sepzokImePadPointers/)
    assert.match(imePadKeys, /one click per finger|按下即|\.key/)
    assert.match(imePadKeys, /ime-pad-fit/)

    const imePadFit = formatPlatformExample('ime-pad-fit')
    assert.match(imePadFit, /setHeight/)
    assert.match(imePadFit, /100vh/)
    assert.match(imePadFit, /280/)
    assert.match(imePadFit, /640/)
    assert.match(imePadFit, /height:100%/)
    assert.match(imePadFit, /__sepzokImeSurface/)
    assert.match(imePadFit, /ime-pad-chrome/)

    const imePadChrome = formatPlatformExample('ime-pad-chrome')
    assert.match(imePadChrome, /data-ime-key="space"/)
    assert.match(imePadChrome, /data-ime-key="enter"/)
    assert.match(imePadChrome, /data-ime-key="delete"/)
    assert.match(imePadChrome, /data-ime-key="switch"/)
    assert.match(imePadChrome, /\.key-wide|\.key-space/)
    assert.match(imePadChrome, /ime-keyboard-skeleton/)
    assert.doesNotMatch(imePadChrome, /class="btn/)

    const imePinyin = formatPlatformExample('ime-pinyin')
    assert.match(imePinyin, /sepzok\.ime\.pinyin/)
    assert.match(imePinyin, /ime-pinyin/)
    assert.match(imePinyin, /ime\.pinyin/)
    assert.match(imePinyin, /type\(/)
    assert.match(imePinyin, /pick\(/)
    assert.match(imePinyin, /finish\(/)
    assert.match(imePinyin, /勿.*词库|do not bundle/i)
    assert.match(imePinyin, /field\(\)\.secret|密码框/)
    assert.doesNotMatch(imePinyin, /SepzokAndroid/)
    assert.match(imePinyin, /native host object/)
    assert.match(imePinyin, /ime-pad-keys/)
    assert.match(imePinyin, /我爱你|woaini/)
    assert.match(imePinyin, /adjacent-key typo|邻键/)
    assert.match(imePinyin, /fuzzy matcher|模糊/)
    assert.match(imePinyin, /网页里只在随造里打字/)

    const imeSlm = formatPlatformExample('ime-reply-polish')
    assert.match(imeSlm, /sepzok\.reply/)
    assert.match(imeSlm, /surrounding/)
    assert.match(imeSlm, /chat\(/)
    assert.match(imeSlm, /commit/)
    assert.match(imeSlm, /skipped/)
    assert.match(imeSlm, /deleteBackward/)
    assert.doesNotMatch(imeSlm, /chatStream\s*\(/)

    const clipboardRead = formatPlatformExample('clipboard-read')
    assert.match(clipboardRead, /sepzok\.clipboard/)
    assert.match(clipboardRead, /clipboard\.read/)
    assert.match(clipboardRead, /id=clipboard-read/)
    assert.match(clipboardRead, /密码框不开放给轻应用|secret/)
    assert.match(clipboardRead, /host asks/)

    const oneshot = formatPlatformExample('ai-chat-oneshot')
    assert.match(oneshot, /sepzok\.ai\.chat/)
    assert.match(oneshot, /requestedCapabilities/)
    assert.match(oneshot, /勿硬编码/)
    assert.match(oneshot, /sepzok\.slm|reply-chat-oneshot/)
    assert.match(oneshot, /getProviders/)
    assert.match(oneshot, /chatStream/)

    const stream = formatPlatformExample('ai-chat-stream')
    assert.match(stream, /sepzok\.ai\.chatStream/)
    assert.match(stream, /cancel/)
    assert.match(stream, /配置 AI/)
    assert.match(stream, /sepzok\.slm|reply-chat-stream/)
    assert.match(stream, /getProviders/)

    const videoEdit = formatPlatformExample('video-edit')
    assert.match(videoEdit, /sepzok\.video\.edit/)
    assert.match(videoEdit, /sepzok-video/)
    assert.match(videoEdit, /sideBySide/)
    assert.match(videoEdit, /trim/)
    assert.match(videoEdit, /concat/)
    assert.match(videoEdit, /cancelled: true/)
    assert.match(videoEdit, /请在安装版使用视频剪辑/)
    assert.doesNotMatch(videoEdit, /base64/)
    assert.doesNotMatch(videoEdit, /FFmpegKit|getUserMedia\s*\(/)
    assert.doesNotMatch(videoEdit, /new MediaRecorder/)

    const ocrRec = formatPlatformExample('ocr-recognize')
    assert.match(ocrRec, /sepzok\.ocr\.recognize/)
    assert.match(ocrRec, /sepzok-ocr/)
    assert.match(ocrRec, /设置 → 语音与模型下载/)
    assert.match(ocrRec, /source:\s*'album'/)
    assert.match(ocrRec, /source:\s*'camera'/)
    assert.match(ocrRec, /recognizeFromAlbum/)
    assert.match(ocrRec, /recognizeFromCamera/)
    assert.match(ocrRec, /chooseThenRecognize/)
    assert.match(ocrRec, /拍照/)
    assert.match(ocrRec, /从相册选择/)
    assert.match(ocrRec, /getUserMedia/)
    assert.match(ocrRec, /请从相册或相机选一张图/)
    assert.doesNotMatch(ocrRec, /dataUrl|base64/)
    assert.doesNotMatch(ocrRec, /recognizeLive|scanOcr|source:\s*'live'/)
    assert.doesNotMatch(ocrRec, /getUserMedia\s*\(/)
    assert.doesNotMatch(ocrRec, /pocket-api|mlkit|tesseract/i)

    const imageGen = formatPlatformExample('ondevice-image-generate')
    assert.match(imageGen, /sepzok\.image\.generate/)
    assert.match(imageGen, /sepzok-image/)
    assert.match(imageGen, /设置 → 语音与模型下载/)
    assert.match(imageGen, /引擎会随模型一起装/)
    assert.match(imageGen, /steps: 4/)
    assert.match(imageGen, /cfg: 1/)
    assert.doesNotMatch(imageGen, /sepzok\.ai\.chat/)
    assert.doesNotMatch(imageGen, /pocket-api/)
    assert.doesNotMatch(imageGen, /云端出图/)

    const slmOneshot = formatPlatformExample('reply-chat-oneshot')
    assert.match(slmOneshot, /sepzok\.reply\.chat/)
    assert.match(slmOneshot, /sepzok-reply/)
    assert.match(slmOneshot, /tier:\s*'standard'/)
    assert.match(slmOneshot, /fast \/ standard \/ high/)
    assert.doesNotMatch(slmOneshot, /sepzok\.ai\.chat/)
    assert.doesNotMatch(slmOneshot, /getProviders/)
    assert.doesNotMatch(slmOneshot, /设置 → 本机模型/)
    assert.match(slmOneshot, /当场补齐|download-and-enable/)

    const slmStream = formatPlatformExample('reply-chat-stream')
    assert.match(slmStream, /sepzok\.reply\.chatStream/)
    assert.match(slmStream, /tier:\s*'standard'/)
    assert.match(slmStream, /cancel/)
    assert.doesNotMatch(slmStream, /sepzok\.ai\.chatStream/)
    assert.doesNotMatch(slmStream, /getProviders/)

    const translate = formatPlatformExample('translate-oneshot')
    assert.match(translate, /sepzok\.translate/)
    assert.match(translate, /sepzok-translate/)
    assert.match(translate, /id=translate-oneshot/)

    const withImage = formatPlatformExample('ai-chat-with-image')
    assert.match(withImage, /ai-chat-with-image/)
    assert.match(withImage, /capture/)
    assert.match(withImage, /image_url/)
    assert.match(withImage, /visual_understanding|omits|不能识图|caption/)
    assert.match(withImage, /no silent random official fallback|no silent/)
    assert.match(withImage, /sepzok\.reply/)
    assert.match(withImage, /do not mix/i)
    assert.match(withImage, /media_images|camera/)
    assert.match(withImage, /sepzok-host-perm|录音桥/)
    assert.match(withImage, /ensureCameraPermission/)
    assert.doesNotMatch(withImage, /ensureMediaPermission/)
    assert.match(withImage, /PICK_INPUT_FOCUS_CANCEL_MS\s*=\s*1500/)
    assert.match(withImage, /图片文件为空/)

    const shape = formatPlatformExample('story-local-shape')
    assert.match(shape, /story-local:/)
    assert.match(shape, /enqueueChapterJobs/)
    assert.match(shape, /sepzok\.share\.send/)

    const harness = formatPlatformExample('harness-archive')
    assert.match(harness, /sepzok\.harness/)
    assert.match(harness, /archiveSession/)
    assert.match(harness, /勿清空本地消息/)
    assert.match(harness, /search_harness_rules/)
    assert.doesNotMatch(harness, /auto-inject/i)

    const summarize = formatPlatformExample('summarize-code')
    assert.match(summarize, /summarize_installed_app/)
    assert.match(summarize, /list_installed_apps/)
    assert.match(summarize, /NOT a light-app API/)
    assert.match(summarize, /no sepzok\.apps\.\*/)

    const assets = formatPlatformExample('webgl-starter-assets', {
      allowHeavy: true,
    })
    assert.match(assets, /PocketWebGLAssets/)
    assert.match(assets, /listGroup/)
    assert.match(assets, /ground\.grass\.albedo/)
    assert.match(assets, /quality:\s*'medium'|quality/)
    assert.match(assets, /textures-hi/)
    assert.match(assets, /禁 write_file\/edit_file\/delete_file/)
    assert.match(assets, /ensure 写入完整脚本/)
    assert.match(assets, /ensure_asset_module\(\{ id: "textures-core" \}\)/)
    assert.match(assets, /id=webgl-starter-assets/)

    const lite = formatPlatformExample('webgl-scene-lite', { allowHeavy: true })
    assert.match(lite, /PocketWebGLPretty/)
    assert.match(lite, /applySkyAndEnv/)
    assert.match(lite, /id=webgl-scene-lite/)
    assert.match(lite, /setSize\([^)]*,\s*true\s*\)/)
    assert.match(lite, /ResizeObserver/)

    const full = formatPlatformExample('webgl-scene-full', { allowHeavy: true })
    assert.match(full, /GLTFLoader/)
    assert.match(full, /TEXCOORD_0|unitBoxWithUv/)
    assert.match(full, /id=webgl-scene-full/)

    const charKit = formatPlatformExample('webgl-character-kit', {
      allowHeavy: true,
    })
    assert.match(charKit, /PocketWebGLCharacter/)
    assert.match(charKit, /createHero/)
    assert.match(charKit, /attack|hit|death/)
    assert.match(charKit, /look:\s*'adventurer'|look.*adventurer/)
    assert.match(charKit, /scout|mage|tank|runner/)
    assert.match(charKit, /quality:\s*'medium'/)
    assert.match(charKit, /source:\s*'procedural'|procedural\|embedded/)
    assert.match(charKit, /createHeroAsync/)
    assert.match(charKit, /id=webgl-character-kit/)
    assert.match(charKit, /inverseBindMatrices/)

    const avatarFace = formatPlatformExample('webgl-avatar-face', {
      allowHeavy: true,
    })
    assert.match(avatarFace, /id=webgl-avatar-face/)
    assert.match(avatarFace, /setFace/)
    assert.match(avatarFace, /faceKeys/)
    assert.match(avatarFace, /applySkyAndEnv/)

    const sfxKit = formatPlatformExample('webgl-sfx-kit', { allowHeavy: true })
    assert.match(sfxKit, /PocketWebGLSfx/)
    assert.match(sfxKit, /sfx\.ui_confirm|sfx\.reload/)
    assert.match(sfxKit, /createPlayer|unlock/)
    assert.match(sfxKit, /quality:\s*'medium'|createPlayer\(\{\s*quality/)
    assert.match(sfxKit, /sfx-core/)
    assert.match(sfxKit, /id=webgl-sfx-kit/)
    assert.match(sfxKit, /ensure_asset_module/)

    const bgmKit = formatPlatformExample('webgl-bgm-kit', { allowHeavy: true })
    assert.match(bgmKit, /PocketWebGLBgm/)
    assert.match(bgmKit, /explore|battle/)
    assert.match(bgmKit, /quality:\s*'medium'|createPlayer\(\{\s*quality/)
    assert.match(bgmKit, /id=webgl-bgm-kit/)

    const propsKit = formatPlatformExample('webgl-props-kit', {
      allowHeavy: true,
    })
    assert.match(propsKit, /PocketWebGLProps/)
    assert.match(propsKit, /spawn/)
    assert.match(propsKit, /barrel|ore_node/)
    assert.match(propsKit, /quality:\s*'medium'|quality/)
    assert.match(propsKit, /id=webgl-props-kit/)

    const vfxKit = formatPlatformExample('webgl-vfx-kit', { allowHeavy: true })
    assert.match(vfxKit, /PocketWebGLVfx/)
    assert.match(vfxKit, /spawnBurst/)
    assert.match(vfxKit, /quality:\s*'medium'|quality/)
    assert.match(vfxKit, /禁 write_file\/edit_file\/delete_file/)
    assert.match(vfxKit, /id=webgl-vfx-kit/)



    const actor2d = formatPlatformExample('actor2d-starter', {
      allowHeavy: true,
    })
    assert.match(actor2d, /PocketActor2D/)
    assert.match(actor2d, /actor2d-core/)
    assert.match(actor2d, /NOT Cubism/)
    assert.match(actor2d, /demo\.anime\.breath/)
    assert.match(actor2d, /demo\.hero\.grid/)
    assert.match(actor2d, /id=actor2d-starter/)
    assert.match(actor2d, /firstLoopingMotion/)
    assert.match(actor2d, /setExpression/)
    assert.match(actor2d, /setViseme/)
    assert.match(actor2d, /applySpeech/)
    assert.match(actor2d, /evaluate/)

    const actor2dStudio = formatPlatformExample('actor2d-studio', {
      allowHeavy: true,
    })
    assert.match(actor2dStudio, /PocketActor2DPack/)
    assert.match(actor2dStudio, /paintMeshWeights/)
    assert.match(actor2dStudio, /loadAnimeBreathStarter/)
    assert.match(actor2dStudio, /id=actor2d-studio/)
    assert.match(actor2dStudio, /cutout/)
    assert.match(actor2dStudio, /paintMeshWeights skips verts outside/)
    assert.match(actor2dStudio, /setHeadCutout/)
    assert.match(actor2dStudio, /PocketActor2DMotionEdit/)
    assert.match(actor2dStudio, /addLoopingMotion/)
    assert.match(actor2dStudio, /captureExpression/)
    assert.match(actor2dStudio, /setVisemeTargets/)
    assert.match(actor2dStudio, /wirePhysicsGroup/)

    const actor2dLookNod = formatPlatformExample('actor2d-look-nod', {
      allowHeavy: true,
    })
    assert.match(actor2dLookNod, /id=actor2d-look-nod/)
    assert.match(actor2dLookNod, /ensureLookAndNod/)
    assert.match(actor2dLookNod, /seedLookX/)
    assert.match(actor2dLookNod, /seedNod/)
    assert.match(actor2dLookNod, /chin stays|下沿/)
    assert.match(actor2dLookNod, /\[0, 1\]/)
    assert.match(AGENT_SYSTEM_PROMPT, /actor2d-look-nod/)
    assert.match(HEAVY_PROJECTS_ADDENDUM, /actor2d-look-nod/)
    assert.match(HEAVY_PROJECTS_ADDENDUM, /本机素材包/)
    assert.doesNotMatch(HEAVY_PROJECTS_ADDENDUM, /离线内置仅/)

    const enemyKit = formatPlatformExample('webgl-enemy-kit', {
      allowHeavy: true,
    })
    assert.match(enemyKit, /PocketWebGLEnemy/)
    assert.match(enemyKit, /createEnemy/)
    assert.match(enemyKit, /grunt|flyer|brute/)
    assert.match(enemyKit, /quality:\s*'medium'|quality/)
    assert.match(enemyKit, /id=webgl-enemy-kit/)


    const envKit = formatPlatformExample('webgl-env-kit', {
      allowHeavy: true,
    })
    assert.match(envKit, /PocketWebGLEnv/)
    assert.match(envKit, /spawn/)
    assert.match(envKit, /ruin_pillar|crystal_spire/)
    assert.match(envKit, /quality:\s*'medium'|quality/)
    assert.match(envKit, /id=webgl-env-kit/)

    const portraitKit = formatPlatformExample('webgl-portrait-kit', {
      allowHeavy: true,
    })
    assert.match(portraitKit, /PocketWebGLPortrait/)
    assert.match(portraitKit, /url\(/)
    assert.match(portraitKit, /hero|villain/)
    assert.match(portraitKit, /quality:\s*'medium'|quality/)
    assert.match(portraitKit, /禁 write_file\/edit_file\/delete_file/)
    assert.match(portraitKit, /id=webgl-portrait-kit/)


    const cc0Pbr = formatPlatformExample('webgl-cc0-pbr', { allowHeavy: true })
    assert.match(cc0Pbr, /PocketWebGLCc0Pbr/)
    assert.match(cc0Pbr, /ensure_asset_module\(\{\s*id:\s*['"]cc0-pbr['"]/)
    assert.match(cc0Pbr, /禁 write_file\/edit_file\/delete_file/)
    assert.match(cc0Pbr, /id=webgl-cc0-pbr/)

    const cc0Hdri = formatPlatformExample('webgl-cc0-hdri', { allowHeavy: true })
    assert.match(cc0Hdri, /PocketWebGLCc0Hdri/)
    assert.match(cc0Hdri, /cc0-hdri/)
    assert.match(cc0Hdri, /id=webgl-cc0-hdri/)

    const cc0PbrWorld = formatPlatformExample('webgl-cc0-pbr-world', {
      allowHeavy: true,
    })
    assert.match(cc0PbrWorld, /PocketWebGLCc0PbrNature/)
    assert.match(cc0PbrWorld, /ensure_asset_module\(\{\s*id:\s*['"]cc0-pbr-nature['"]/)
    assert.match(cc0PbrWorld, /id=webgl-cc0-pbr-world/)

    const cc0HdriWorld = formatPlatformExample('webgl-cc0-hdri-world', {
      allowHeavy: true,
    })
    assert.match(cc0HdriWorld, /PocketWebGLCc0HdriWorld/)
    assert.match(cc0HdriWorld, /cc0-hdri-world/)
    assert.match(cc0HdriWorld, /id=webgl-cc0-hdri-world/)

    const game = formatPlatformExample('webgl-game-loop', { allowHeavy: true })
    assert.match(game, /joystick|installTouchControls/)
    assert.match(game, /AABB|resolveAABB/)
    assert.match(game, /AudioContext/)
    assert.match(game, /visibilitychange/)
    assert.match(game, /highScore|HighScore/)
    assert.match(game, /id=webgl-game-loop/)

    const royale = formatPlatformExample('webgl-royale-loop', {
      allowHeavy: true,
    })
    assert.match(royale, /shrinkZone|outsideZoneDamage/)
    assert.match(royale, /updateBotAi/)
    assert.match(royale, /id=webgl-royale-loop/)

    const moba = formatPlatformExample('webgl-moba-loop', { allowHeavy: true })
    assert.match(moba, /canHitTower|WAVE_SEC|minion/i)
    assert.match(moba, /id=webgl-moba-loop/)

    const wilds = formatPlatformExample('webgl-wilds-loop', { allowHeavy: true })
    assert.match(wilds, /biomeWeight|tryDiscoverLandmark|questProgress/)
    assert.match(wilds, /webgl-scene-wilds\.progress|sfx\.discover|worldKit/)
    assert.match(wilds, /id=webgl-wilds-loop/)

    const runner = formatPlatformExample('webgl-runner-loop', {
      allowHeavy: true,
    })
    assert.match(runner, /shiftLane|maybeSpawnChunk|hitTestLane/)
    assert.match(runner, /sepzok-webgl-runner-bestDist|LANES/)
    assert.match(runner, /id=webgl-runner-loop/)

    const defense = formatPlatformExample('webgl-defense-loop', {
      allowHeavy: true,
    })
    assert.match(defense, /advanceCreep|pickTowerTarget|COST_BUILD/)
    assert.match(defense, /sepzok-webgl-defense-bestWave/)
    assert.match(defense, /id=webgl-defense-loop/)
  })

  it('rejects heavy ids when allowHeavy is off', () => {
    assert.throws(
      () => readPlatformExample('webgl-scene-lite'),
      /立体游戏/,
    )
    assert.doesNotMatch(
      formatPlatformExampleList(),
      /webgl-scene-lite/,
    )
  })

  it('reads heavy examples when this-turn need resolves allowHeavy', async () => {
    const { resolveAllowHeavyProjects } = await import(
      '../studio/heavyProjects.ts'
    )
    const accounting = resolveAllowHeavyProjects({
      optedIn: false,
      userPrompt: '做个记账本',
    })
    assert.equal(accounting, false)
    assert.equal(
      listPlatformExamples({ allowHeavy: accounting }).some(
        (e) => e.id === 'webgl-scene-lite',
      ),
      false,
    )

    const geometry = resolveAllowHeavyProjects({
      optedIn: false,
      userPrompt: '提供一道初中立体几何题并做3d演示让用户明白原理',
    })
    assert.equal(geometry, true)
    const lite = readPlatformExample('webgl-scene-lite', { allowHeavy: geometry })
    assert.equal(lite.id, 'webgl-scene-lite')
    assert.match(formatPlatformExampleList({ allowHeavy: geometry }), /webgl-scene-lite/)
  })

  it('does not tell the agent to turn on the 立体游戏 switch', () => {
    const listed = formatPlatformExampleList({ allowHeavy: true })
    assert.doesNotMatch(listed, /须打开立体游戏/)
    assert.doesNotMatch(listed, /已打开立体游戏/)
    const lite = readPlatformExample('webgl-scene-lite', { allowHeavy: true })
    assert.doesNotMatch(lite.body, /须打开立体游戏/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /Studio 已打开立体游戏/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT_EN, /already has Quoin 3D games open/)
  })

  it('rejects path traversal and unknown ids', () => {
    assert.throws(() => readPlatformExample('../secrets'), /非法示例 id/)
    assert.throws(() => readPlatformExample('nope'), /未知平台示例/)
  })

  it('accepts id with .js suffix', () => {
    const ex = readPlatformExample('share-receive.js')
    assert.equal(ex.id, 'share-receive')
  })
})

describe('platform example agent tools', () => {
  const emptyWs = () =>
    createWorkspace(
      { 'index.html': '<!doctype html>' },
      { name: 't', description: '', entry: 'index.html' },
    )

  it('list_platform_example alias lists the same catalog', async () => {
    const schemaNames = AGENT_TOOLS.map((row) => row.function.name)
    assert.ok(schemaNames.includes('list_platform_examples'))
    assert.ok(!schemaNames.includes('list_platform_example'))
    assert.equal(canonicalAgentToolName('list_platform_example'), 'list_platform_examples')
    assert.equal(canonicalAgentToolName('list_platform_examples'), 'list_platform_examples')

    const official = await executeTool(emptyWs(), {
      id: 'alias-list-official',
      name: 'list_platform_examples',
      arguments: '{}',
    })
    const aliased = await executeTool(emptyWs(), {
      id: 'alias-list',
      name: 'list_platform_example',
      arguments: '{}',
    })
    assert.equal(official.isError, undefined)
    assert.equal(aliased.isError, undefined)
    assert.doesNotMatch(aliased.content, /未知工具/)
    assert.equal(aliased.content, official.content)
    assert.match(aliased.content, /capability-invoke/)
  })

  it('read_platform_examples alias reads the same snippet', async () => {
    assert.equal(canonicalAgentToolName('read_platform_examples'), 'read_platform_example')
    const official = await executeTool(emptyWs(), {
      id: 'alias-read-official',
      name: 'read_platform_example',
      arguments: JSON.stringify({ id: 'capability-invoke' }),
    })
    const aliased = await executeTool(emptyWs(), {
      id: 'alias-read',
      name: 'read_platform_examples',
      arguments: JSON.stringify({ id: 'capability-invoke' }),
    })
    assert.equal(official.isError, undefined)
    assert.equal(aliased.isError, undefined)
    assert.doesNotMatch(aliased.content, /未知工具/)
    assert.equal(aliased.content, official.content)
    assert.match(aliased.content, /sepzok\.capability/)
  })

  it('list_platform_examples returns catalog index', async () => {
    const result = await executeTool(emptyWs(), {
      id: '1',
      name: 'list_platform_examples',
      arguments: '{}',
    })
    assert.equal(result.isError, undefined)
    assert.match(result.content, /capability-invoke/)
    assert.match(result.content, /speech-tts/)
    assert.match(result.content, /speech-tts-cache/)
    assert.match(result.content, /speech-asr/)
    assert.match(result.content, /speech-asr-webaudio/)
    assert.match(result.content, /speech-ime/)
    assert.match(result.content, /ime-pad-keys/)
    assert.match(result.content, /ime-pad-fit/)
    assert.match(result.content, /ime-pad-chrome/)
    assert.match(result.content, /ime-pinyin/)
    assert.match(result.content, /ime-reply-polish/)
    assert.match(result.content, /clipboard-read/)
    assert.match(result.content, /list-preview/)
    assert.match(result.content, /home-quick-actions/)
    assert.match(result.content, /app-as-capability/)
    assert.match(result.content, /light-app-action-provide/)
    assert.match(result.content, /light-app-action-invoke/)
    assert.match(result.content, /scan-dispatch/)
    assert.match(result.content, /canvas-2d-game/)
  })

  it('list_asset_kits and ensure_asset_module write workspace', async () => {
    injectTexturesCoreForEnsureTests()
    try {
    const list = await executeTool(emptyWs(), {
      id: 'ak1',
      name: 'list_asset_kits',
      arguments: '{}',
    })
    assert.equal(list.isError, undefined)
    assert.match(list.content, /textures-core/)
    assert.match(list.content, /textures-core|sfx-core/)
    assert.match(list.content, /bgm-kit/)
    assert.match(list.content, /ensure_asset_module/)

    const ws = createWorkspace(
      {
        'index.html':
          '<!doctype html><html><body>\n' +
          '<script src="./lib/three.min.js"></script>\n' +
          '<script src="./main.js"></script>\n' +
          '</body></html>',
        'main.js': 'void 0',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ensure = await executeTool(ws, {
      id: 'ak2',
      name: 'ensure_asset_module',
      arguments: JSON.stringify({ id: 'textures-core' }),
    })
    assert.equal(ensure.isError, undefined)
    assert.match(ensure.content, /已写入 lib\/starterAssets\.js/)
    assert.match(ensure.content, /插入|已含该脚本/)
    assert.ok(ws.files['lib/starterAssets.js']?.startsWith('/* sepzap-asset-kit:'))
    assert.match(ws.files['lib/starterAssets.js'] || '', /id=textures-core/)
    assert.match(ws.files['index.html'] || '', /starterAssets\.js/)
    assert.ok(
      (ws.files['index.html'] || '').indexOf('starterAssets.js') <
        (ws.files['index.html'] || '').indexOf('main.js'),
    )

    const again = await executeTool(ws, {
      id: 'ak3',
      name: 'ensure_asset_module',
      arguments: JSON.stringify({ id: 'textures-core' }),
    })
    assert.equal(again.isError, undefined)
    assert.match(again.content, /已有/)
    } finally {
      resetBuiltinAssetKitForTests()
      resetActiveAssetKitCache()
    }
  })

  it('list_official_templates and read_official_template_file', async () => {
    const list = await executeTool(emptyWs(), {
      id: 'ot1',
      name: 'list_official_templates',
      arguments: JSON.stringify({ tier: 'simple', domain: 'platform' }),
    })
    assert.equal(list.isError, undefined)
    assert.match(list.content, /demo-remind/)
    const read = await executeTool(emptyWs(), {
      id: 'ot2',
      name: 'read_official_template_file',
      arguments: JSON.stringify({
        templateId: 'demo-remind',
        path: 'main.js',
      }),
    })
    assert.equal(read.isError, undefined)
    assert.match(read.content, /sepzok\.remind|Studio tutorial/)
    const cloud = await executeTool(emptyWs(), {
      id: 'ot3',
      name: 'read_official_template_file',
      arguments: JSON.stringify({
        templateId: 'today-workbench',
        path: 'main.js',
      }),
    })
    assert.equal(cloud.isError, true)
    assert.match(cloud.content, /内置例子|read_platform_example/)
  })

  it('list_official_templates uses English names and query on English UI', async () => {
    setLocaleForTests('en')
    const list = await executeTool(emptyWs(), {
      id: 'ot-en',
      name: 'list_official_templates',
      arguments: JSON.stringify({ query: 'Reminder' }),
    })
    assert.equal(list.isError, undefined)
    assert.match(list.content, /Official templates/)
    assert.match(list.content, /Reminder demo/)
    assert.doesNotMatch(list.content, /官方模板/)
    const zhQuery = await executeTool(emptyWs(), {
      id: 'ot-en-zh',
      name: 'list_official_templates',
      arguments: JSON.stringify({ query: '提醒' }),
    })
    assert.equal(zhQuery.isError, undefined)
    assert.match(zhQuery.content, /demo-remind/)
  })

  it('read_platform_example returns snippet', async () => {
    const result = await executeTool(emptyWs(), {
      id: '2',
      name: 'read_platform_example',
      arguments: JSON.stringify({ id: 'capability-invoke' }),
    })
    assert.equal(result.isError, undefined)
    assert.match(result.content, /sepzok\.capability/)
    assert.match(result.content, /listCapabilities/)
    assert.match(result.content, /gateway paired/)
    assert.doesNotMatch(result.content, /Studio preview cannot invoke/)
  })

  it('read_platform_example rejects traversal via tool', async () => {
    const result = await executeTool(emptyWs(), {
      id: '3',
      name: 'read_platform_example',
      arguments: JSON.stringify({ id: '../../package.json' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /非法示例 id|未知平台示例/)
  })

  it('tools hide heavy examples unless allowHeavyProjects', async () => {
    const denied = await executeTool(
      emptyWs(),
      {
        id: '4',
        name: 'read_platform_example',
        arguments: JSON.stringify({ id: 'webgl-scene-lite' }),
      },
      { allowHeavyProjects: false },
    )
    assert.equal(denied.isError, true)
    assert.match(denied.content, /立体游戏/)

    const listOff = await executeTool(emptyWs(), {
      id: '5',
      name: 'list_platform_examples',
      arguments: '{}',
    })
    assert.doesNotMatch(listOff.content, /webgl-scene-lite/)

    const actor2dOk = await executeTool(
      emptyWs(),
      {
        id: '5b',
        name: 'read_platform_example',
        arguments: JSON.stringify({ id: 'actor2d-starter' }),
      },
      { allowHeavyProjects: false },
    )
    assert.equal(actor2dOk.isError, undefined)
    assert.match(actor2dOk.content, /PocketActor2D/)

    const ok = await executeTool(
      emptyWs(),
      {
        id: '6',
        name: 'read_platform_example',
        arguments: JSON.stringify({ id: 'webgl-scene-full' }),
      },
      { allowHeavyProjects: true },
    )
    assert.equal(ok.isError, undefined)
    assert.match(ok.content, /GLTFLoader/)
  })
})