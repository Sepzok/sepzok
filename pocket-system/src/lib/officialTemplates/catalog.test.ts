import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  getOfficialTemplate,
  listOfficialTemplates,
  OFFICIAL_TEMPLATES,
  resolveOfficialTemplateFiles,
} from './index.ts'
import { shelfGroupsPresent } from './shelfGroup.ts'
import { resolveOfficialTemplateFilesFromDisk } from './resolveFromDisk.ts'
import { OFFICIAL_TEMPLATE_CLOUD_ONLY } from './resolve.ts'
import { DEMO_PRESET_FILES } from './demoPresets.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const docsDir = path.join(root, 'docs/official-apps')

describe('officialTemplates catalog', () => {
  it('has unique ids', () => {
    const ids = OFFICIAL_TEMPLATES.map((t) => t.id)
    assert.equal(ids.length, new Set(ids).size)
  })

  it('every template has a docs page', () => {
    for (const t of OFFICIAL_TEMPLATES) {
      const doc = path.join(docsDir, `${t.id}.md`)
      assert.ok(existsSync(doc), `missing doc ${t.id}`)
    }
  })

  it('docs source field matches catalog when present', () => {
    for (const t of OFFICIAL_TEMPLATES) {
      const body = readFileSync(path.join(docsDir, `${t.id}.md`), 'utf8')
      const m = body.match(/\|\s*source\s*\|\s*`([^`]+)`\s*\|/i)
      if (!m) continue
      assert.equal(m[1], t.source, `${t.id} docs source`)
    }
  })

  it('docs folder has README and _template', () => {
    assert.ok(existsSync(path.join(docsDir, 'README.md')))
    assert.ok(existsSync(path.join(docsDir, '_template.md')))
  })

  it('ready app/domain/home templates resolve files', () => {
    const resolvable = listOfficialTemplates({
      includeHeavy: true,
    }).filter(
      (t) =>
        t.status === 'ready' &&
        (t.kind === 'app' || t.kind === 'domain' || t.kind === 'home') &&
        t.id !== 'hello-official',
    )
    for (const t of resolvable) {
      const resolved = resolveOfficialTemplateFilesFromDisk(t.id)
      assert.ok(resolved.files['index.html'], `${t.id} missing index.html`)
      assert.ok(resolved.entry)
    }
  })

  it('share-receive demo copy does not say 消费', () => {
    const html = DEMO_PRESET_FILES['demo-share-receive']?.files?.['index.html'] ?? ''
    assert.match(html, /读取系统分享/)
    assert.doesNotMatch(html, /消费/)
  })

  it('install package only embeds builtin demos', () => {
    const resolved = resolveOfficialTemplateFiles('demo-remind')
    assert.ok(resolved.files['index.html'])
    for (const slug of Object.keys(DEMO_PRESET_FILES)) {
      assert.ok(slug.startsWith('demo-'), slug)
    }
    assert.ok(!('pocket-ledger' in DEMO_PRESET_FILES))
    assert.ok(!('sepzok-ledger' in DEMO_PRESET_FILES))
    assert.ok(!('today-workbench' in DEMO_PRESET_FILES))
    assert.ok(!('ai-chat' in DEMO_PRESET_FILES))
    for (const id of ['pocket-ledger', 'ai-chat', 'webgl-lite', 'today-workbench', 'speech-ime']) {
      assert.throws(
        () => resolveOfficialTemplateFiles(id),
        (err: unknown) =>
          err instanceof Error &&
          err.message.startsWith(`${OFFICIAL_TEMPLATE_CLOUD_ONLY}:`),
      )
    }
    const apkCatalog = JSON.parse(
      readFileSync(path.join(root, 'public/packages/catalog.json'), 'utf8'),
    ) as { packages: { slug: string }[] }
    const apkSlugs = new Set(apkCatalog.packages.map((p) => p.slug))
    assert.ok(apkSlugs.has('demo-remind'))
    assert.ok(apkSlugs.has('demo-activity-steps'))
    assert.ok(apkSlugs.has('demo-clipboard'))
    assert.ok(apkSlugs.has('demo-translate'))
    assert.ok(apkSlugs.has('demo-decision'))
    assert.ok(apkSlugs.has('demo-quick-actions'))
    assert.ok(apkSlugs.has('demo-action-provide'))
    assert.ok(apkSlugs.has('demo-action-invoke'))
    assert.ok(apkSlugs.has('demo-scan-dispatch'))
    assert.ok(apkSlugs.has('demo-list-preview'))
    assert.ok(apkSlugs.has('demo-home-widget'))
    assert.ok(!apkSlugs.has('demo-mascot-menu'))
    assert.ok(apkSlugs.has('demo-home-info'))
    assert.ok(apkSlugs.has('demo-web-search'))
    assert.ok(apkSlugs.has('demo-device-wake'))
    assert.ok(apkSlugs.has('demo-connections'))
    assert.ok(apkSlugs.has('home-v1'))
    assert.ok(!apkSlugs.has('pocket-ledger'))
    assert.ok(!apkSlugs.has('sepzok-ledger'))
    assert.ok(!apkSlugs.has('today-workbench'))
    assert.ok(!apkSlugs.has('ai-chat'))
    assert.ok(!apkSlugs.has('speech-ime'))
    assert.ok(!apkSlugs.has('demo-mascot-live-chat'))
    assert.ok(!apkSlugs.has('mascot-live-chat'))
  })

  it('filters by tier and domain', () => {
    const simple = listOfficialTemplates({ tier: 'simple' })
    assert.ok(simple.every((t) => t.tier === 'simple'))
    assert.ok(getOfficialTemplate('demo-remind'))
    assert.ok(getOfficialTemplate('ai-rewrite'))
  })

  it('craft versions: demos stay 1.1.0; Wave6 polished apps at 1.2.0', () => {
    assert.equal(getOfficialTemplate('demo-remind')?.version, '1.1.0')
    assert.equal(getOfficialTemplate('req-board')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('fitness-log')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('news-clip')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('journal-sticker')?.version, '1.3.0')
    assert.equal(getOfficialTemplate('tutor-quiz')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('fraction-story')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('ai-rewrite')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('xiangqi-drill')?.version, '1.2.0')
    assert.equal(getOfficialTemplate('moba-minimap')?.version, '1.2.0')
  })

  it('commercial cloud shelf has enough consumer apps and games', () => {
    const cloud = OFFICIAL_TEMPLATES.filter(
      (t) => t.source === 'cloud' && t.kind === 'app' && t.domain !== 'platform',
    )
    assert.ok(cloud.length >= 24, `expected >=24 consumer cloud apps, got ${cloud.length}`)
    for (const id of [
      'water-sip',
      'habit-dots',
      'focus-timer',
      'snake-lane',
      'word-guess',
      'mines-grid',
      'tetris-drop',
      'idiom-chain',
    ]) {
      const meta = getOfficialTemplate(id)
      assert.ok(meta, id)
      assert.equal(meta!.source, 'cloud', id)
      assert.notEqual(meta!.name, id, `${id} must have a commercial name`)
    }
  })

  it('builtin apps are platform demos only; consumer apps sit on the cloud shelf', () => {
    const builtinApps = OFFICIAL_TEMPLATES.filter(
      (t) => t.source === 'builtin' && t.kind === 'app',
    )
    assert.ok(builtinApps.length > 0)
    for (const t of builtinApps) {
      assert.ok(
        t.id.startsWith('demo-'),
        `builtin app ${t.id} must be a platform demo`,
      )
      assert.equal(t.domain, 'platform', t.id)
    }
    const groups = shelfGroupsPresent(builtinApps)
    assert.ok(groups.length >= 5, 'builtin demos must be categorized')
    assert.ok(!groups.includes('platform'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-remind'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-ai-chat'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-ai-chat-vision'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-reply-chat'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-reply-chat-stream'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-mine-host-chat'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-mine-host-dictation'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-decision'))
    assert.ok(builtinApps.some((t) => t.id === 'demo-lan-room'))
    for (const id of [
      'pocket-ledger',
      'today-workbench',
      'ai-chat',
      'story-local',
      'webgl-lite',
      'xiangqi-drill',
    ]) {
      const meta = getOfficialTemplate(id)
      assert.ok(meta, id)
      assert.equal(meta!.source, 'cloud', id)
    }
  })

  it('every kind=app has an explicit shelfRole; builtin is example', () => {
    const CLOUD_EXAMPLES = [
      'hello-official',
      'webgl-lite',
      'webgl-asset-showcase',
    ]
    for (const t of OFFICIAL_TEMPLATES) {
      if (t.kind !== 'app') continue
      assert.ok(t.shelfRole === 'example' || t.shelfRole === 'app', t.id)
      if (t.source === 'builtin') {
        assert.equal(t.shelfRole, 'example', t.id)
      }
    }
    for (const id of CLOUD_EXAMPLES) {
      const meta = getOfficialTemplate(id)
      assert.ok(meta, id)
      assert.equal(meta!.shelfRole, 'example', id)
      assert.equal(meta!.source, 'cloud', id)
    }
    const speech = getOfficialTemplate('speech-ime')
    assert.equal(speech?.shelfRole, 'app')
    const ledger = getOfficialTemplate('pocket-ledger')
    assert.equal(ledger?.shelfRole, 'app')
  })

  it('weixin-chat is the cloud-shelf 口信 messenger', () => {
    const meta = getOfficialTemplate('weixin-chat')
    assert.ok(meta)
    assert.equal(meta!.name, '口信')
    assert.doesNotMatch(meta!.description, /仿微信|微信|OpenClaw|WeChat/i)
    assert.equal(meta!.source, 'cloud')
    assert.equal(meta!.domain, 'life')
    assert.equal(meta!.packageSlug, 'weixin-chat')
    assert.ok(meta!.platformExampleIds?.includes('weixin-chat-cloud'))
    assert.ok(meta!.platformExampleIds?.includes('share-send'))
    const files = resolveOfficialTemplateFilesFromDisk('weixin-chat')
    assert.match(files.files['main.js'] || '', /weixin-chat\/profiles/)
    assert.match(files.files['main.js'] || '', /pocket-weixin-chat-/)
    assert.match(files.files['main.js'] || '', /sepzok\.cloud\.getApiBase/)
    assert.match(files.files['main.js'] || '', /openclawQrcode/)
    assert.match(files.files['main.js'] || '', /sepzok\.connections/)
    assert.match(files.files['main.js'] || '', /openclawUserToken/)
    assert.match(files.files['index.html'] || '', /btn-oc-reuse/)
    assert.ok(meta!.platformExampleIds?.includes('connections-reuse'))
    assert.match(files.files['index.html'] || '', /口信/)
    assert.match(files.files['main.js'] || '', /口信/)
    assert.doesNotMatch(files.files['index.html'] || '', /微信|WeChat|OpenClaw/)
    assert.ok(files.files['parseQr.js'])
    assert.doesNotMatch(files.files['index.html'] || '', /随造云地址/)
    assert.doesNotMatch(files.files['index.html'] || '', /不用填任何地址/)
    assert.doesNotMatch(files.files['index.html'] || '', /type=["']module["']/)
    assert.match(files.files['index.html'] || '', /<script src="\.\/parseQr\.js">/)
    assert.match(files.files['index.html'] || '', /id="offline-stage">/)
    assert.deepEqual(files.acceptScan, {
      prefixes: ['/v1/weixin-chat/g/', '/v1/openclaw-weixin/q/'],
    })
    assert.doesNotMatch(files.files['main.js'] || '', /^\s*import\s/m)
    assert.match(files.files['main.js'] || '', /main-stage.+\.hidden = offline \|\| Boolean\(thread\)/)
    assert.match(files.files['parseQr.js'] || '', /^function parseQrInput/m)
    assert.ok(meta!.platformExampleIds?.includes('cloud-api-base'))
    assert.ok(meta!.platformExampleIds?.includes('openclaw-weixin-channel'))
    assert.ok(meta!.platformExampleIds?.includes('media-pick'))
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-media'))
  })

  it('weixin-desk is the cloud-shelf shopfront', () => {
    const meta = getOfficialTemplate('weixin-desk')
    assert.ok(meta)
    assert.equal(meta!.name, '店招')
    assert.doesNotMatch(meta!.name + meta!.description, /微信|WeChat|OpenClaw/i)
    assert.equal(meta!.source, 'cloud')
    assert.equal(meta!.domain, 'life')
    assert.equal(meta!.packageSlug, 'weixin-desk')
    assert.ok(meta!.platformExampleIds?.includes('weixin-desk-cloud'))
    assert.ok(meta!.platformExampleIds?.includes('share-send'))
    const files = resolveOfficialTemplateFilesFromDisk('weixin-desk')
    assert.match(files.files['main.js'] || '', /weixin-desk\/shops/)
    assert.match(files.files['main.js'] || '', /pocket-weixin-desk-/)
    assert.match(files.files['main.js'] || '', /sepzok\.cloud\.getApiBase/)
    assert.match(files.files['main.js'] || '', /owner_required/)
    assert.match(files.files['index.html'] || '', /id="setup-stage"/)
    assert.match(files.files['index.html'] || '', /id="btn-open"/)
    assert.doesNotMatch(files.files['index.html'] || '', /微信|WeChat|OpenClaw/)
    assert.match(files.files['index.html'] || '', /店招在已认领的 peer 上，请先登录线上服务/)
    assert.doesNotMatch(files.files['index.html'] || '', /设置里添加我的服务/)
    assert.match(files.files['main.js'] || '', /shop_selfhost_only/)
    assert.match(files.files['main.js'] || '', /btn\.disabled = true/)
    assert.doesNotMatch(files.files['index.html'] || '', /随造云地址/)
    assert.doesNotMatch(files.files['index.html'] || '', /不用填任何地址/)
    assert.doesNotMatch(files.files['main.js'] || '', /await openShop\('未命名店招'\)/)
    assert.ok(meta!.platformExampleIds?.includes('cloud-api-base'))
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-llm'))
  })

  it('shensui-ban is the cloud-shelf personal assistant', () => {
    const meta = getOfficialTemplate('shensui-ban')
    assert.ok(meta)
    assert.equal(meta!.name, '随身办')
    assert.equal(meta!.source, 'cloud')
    assert.equal(meta!.domain, 'tools')
    assert.equal(meta!.packageSlug, 'shensui-ban')
    assert.ok(meta!.platformExampleIds?.includes('companion-act'))
    assert.ok(meta!.platformExampleIds?.includes('ai-chat-stream'))
    const files = resolveOfficialTemplateFilesFromDisk('shensui-ban')
    assert.match(files.files['main.js'] || '', /pocket-shensui-ban-/)
    assert.match(files.files['main.js'] || '', /你是随身办/)
    assert.match(files.files['act.js'] || '', /parseActBlocks/)
    assert.match(files.files['index.html'] || '', /随身办/)
    assert.doesNotMatch(files.files['index.html'] || '', /微信|WeChat|OpenClaw/)
    assert.doesNotMatch(files.files['main.js'] || '', /微信|WeChat|OpenClaw/)
    assert.doesNotMatch(files.files['index.html'] || '', /type=["']module["']/)
    assert.match(files.files['index.html'] || '', /<script src="\.\/act\.js">/)
    assert.match(files.files['index.html'] || '', /<script src="\.\/skills\.js">/)
    assert.match(files.files['index.html'] || '', /<script src="\.\/main\.js">/)
    assert.doesNotMatch(files.files['main.js'] || '', /sk-[A-Za-z0-9]{10,}/)
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-llm'))
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-speech'))
    assert.ok(files.acceptShare?.mimeTypes?.includes('text/plain'))
  })

  it('demo-media-pick is the builtin camera/album demo', () => {
    const meta = getOfficialTemplate('demo-media-pick')
    assert.ok(meta)
    assert.equal(meta!.name, '相册与拍照演示')
    assert.equal(meta!.source, 'builtin')
    assert.ok(meta!.platformExampleIds?.includes('media-pick'))
    const files = resolveOfficialTemplateFilesFromDisk('demo-media-pick')
    assert.match(files.files['main.js'] || '', /sepzok\.media\.pick/)
    assert.match(files.files['main.js'] || '', /purpose: 'display'/)
    assert.match(files.files['index.html'] || '', /相册与拍照/)
    assert.doesNotMatch(files.files['main.js'] || '', /4MB.*拒/)
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-media'))
  })

  it('demo-camera-preview is the builtin live camera demo', () => {
    const meta = getOfficialTemplate('demo-camera-preview')
    assert.ok(meta)
    assert.equal(meta!.name, '实时开镜')
    assert.equal(meta!.source, 'builtin')
    assert.ok(meta!.platformExampleIds?.includes('camera-preview'))
    const files = resolveOfficialTemplateFilesFromDisk('demo-camera-preview')
    assert.match(files.files['main.js'] || '', /sepzok\.camera\.start/)
    assert.match(files.files['main.js'] || '', /subscribe/)
    assert.match(files.files['index.html'] || '', /实时开镜/)
    assert.doesNotMatch(files.files['main.js'] || '', /getUserMedia\s*\(/)
    const caps = files.requestedCapabilities || []
    assert.ok(
      caps.some(
        (c) =>
          c.connectionId === 'sepzok-camera' &&
          (c.capabilities || []).includes('camera_preview'),
      ),
    )
  })

  it('demo-session-data is the builtin session data demo', () => {
    const meta = getOfficialTemplate('demo-session-data')
    assert.ok(meta)
    assert.equal(meta!.name, '会话数据演示')
    assert.equal(meta!.source, 'builtin')
    assert.ok(meta!.platformExampleIds?.includes('session-data'))
    const files = resolveOfficialTemplateFilesFromDisk('demo-session-data')
    assert.match(files.files['main.js'] || '', /sepzok\.session\.open/)
    assert.match(files.files['main.js'] || '', /note\.note/)
    assert.match(files.files['index.html'] || '', /会话数据/)
    assert.doesNotMatch(files.files['main.js'] || '', /spaceId|127\.0\.0\.1:4531/)
    const caps = files.requestedCapabilities || []
    assert.ok(
      caps.some(
        (c) =>
          c.connectionId === 'sepzok-session' &&
          (c.capabilities || []).includes('session_data') &&
          (c.capabilities || []).includes('session_data_write'),
      ),
    )
  })

  it('ai-translate uses sepzok.translate and does not request sepzok-llm', () => {
    const meta = getOfficialTemplate('ai-translate')
    assert.ok(meta)
    assert.equal(meta!.name, '中英互译')
    assert.equal(meta!.source, 'cloud')
    assert.equal(meta!.version, '1.3.0')
    assert.equal(meta!.packageSlug, 'ai-translate')
    const files = resolveOfficialTemplateFilesFromDisk('ai-translate')
    assert.match(files.files['main.js'] || '', /sepzok\.translate/)
    assert.match(files.files['main.js'] || '', /现在不能翻译。/)
    assert.doesNotMatch(files.files['main.js'] || '', /sepzok\.ai\.chat/)
    assert.doesNotMatch(files.files['main.js'] || '', /sepzok-llm/)
    assert.doesNotMatch(files.files['index.html'] || '', /宿主 AI 未就绪/)
    assert.doesNotMatch(files.files['index.html'] || '', /宿主 LLM/)
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-translate' && c.capabilities.includes('translate')))
    assert.ok(!caps.some((c) => c.connectionId === 'sepzok-llm'))
    const packPath = path.join(root, 'vendor/sepzok-samples/ai-translate.sepzok.json')
    const pack = JSON.parse(readFileSync(packPath, 'utf8')) as {
      app?: { requestedCapabilities?: { connectionId?: string; capabilities?: string[] }[] }
    }
    const packCaps = pack.app?.requestedCapabilities || []
    assert.ok(
      packCaps.some((c) => c.connectionId === 'sepzok-translate' && (c.capabilities || []).includes('translate')),
    )
    assert.ok(!packCaps.some((c) => c.connectionId === 'sepzok-llm'))
  })

  it('demo-activity-steps is the builtin pedometer demo', () => {
    const meta = getOfficialTemplate('demo-activity-steps')
    assert.ok(meta)
    assert.equal(meta!.name, '步数演示')
    assert.equal(meta!.source, 'builtin')
    assert.ok(meta!.platformExampleIds?.includes('activity-steps'))
    const files = resolveOfficialTemplateFilesFromDisk('demo-activity-steps')
    assert.match(files.files['main.js'] || '', /sepzok\.activity\.getSteps/)
    assert.match(files.files['index.html'] || '', /今日步数/)
    assert.doesNotMatch(files.files['main.js'] || '', /Health Connect/)
    assert.doesNotMatch(files.files['main.js'] || '', /预览不可用/)
    const caps = files.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-activity'))
  })

  it('cloud official catalog stamps sha256 for every on-disk pack', () => {
    const catalogPath = path.join(root, 'vendor/sepzok-samples/catalog.json')
    const officialDir = path.dirname(catalogPath)
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
      apps: { id: string; file?: string; sha256?: string }[]
    }
    assert.ok(Array.isArray(catalog.apps) && catalog.apps.length > 0)
    const required = ['openclaw-weixin', 'weixin-chat', 'speech-ime']
    for (const id of required) {
      assert.ok(
        catalog.apps.some((a) => a.id === id),
        `missing catalog row ${id}`,
      )
    }
    for (const row of catalog.apps) {
      if (!row.file) continue
      const packPath = path.join(officialDir, row.file)
      if (!existsSync(packPath)) continue
      // Fat WebGL packs are gitignored; local rebuilds must not fail the tracked catalog.
      if (/^webgl-.*\.sepzap\.json$/.test(row.file)) continue
      const sha = createHash('sha256')
        .update(readFileSync(packPath, 'utf8'))
        .digest('hex')
      assert.match(row.sha256 || '', /^[a-f0-9]{64}$/, `${row.id} missing sha256`)
      assert.equal(row.sha256, sha, `${row.id} sha256 mismatch`)
    }
  })

  it('openclaw-weixin uses host API root and pairing QR, not a typed URL', () => {
    const meta = getOfficialTemplate('openclaw-weixin')
    assert.ok(meta)
    assert.equal(meta!.name, '电脑会话')
    assert.doesNotMatch(meta!.name + meta!.description, /微信|WeChat|OpenClaw/i)
    assert.equal(meta!.packageSlug, 'openclaw-weixin')
    assert.ok(meta!.platformExampleIds?.includes('openclaw-weixin-channel'))
    assert.ok(meta!.platformExampleIds?.includes('cloud-api-base'))
    const files = resolveOfficialTemplateFilesFromDisk('openclaw-weixin')
    assert.match(files.files['main.js'] || '', /sepzok\.cloud\.getApiBase/)
    assert.doesNotMatch(files.files['index.html'] || '', /微信|WeChat|OpenClaw/)
    assert.doesNotMatch(files.files['index.html'] || '', /连接地址/)
    assert.doesNotMatch(files.files['index.html'] || '', /不用填任何地址/)
    assert.doesNotMatch(files.files['main.js'] || '', /不用填任何地址/)
    assert.deepEqual(files.acceptScan, {
      prefixes: ['/v1/openclaw-weixin/q/', 'https://liteapp.weixin.qq.com'],
    })
  })

  it('pocket-ledger is the cloud-shelf ledger', () => {
    const meta = getOfficialTemplate('pocket-ledger')
    assert.ok(meta)
    assert.equal(meta!.id, 'sepzok-ledger')
    assert.equal(meta!.name, '记账')
    assert.equal(meta!.source, 'cloud')
    assert.equal(meta!.version, '2.1.0')
    assert.ok(meta!.platformExampleIds?.includes('local-storage-prefix'))
    assert.ok(meta!.platformExampleIds?.includes('share-send'))
    assert.ok(meta!.platformExampleIds?.includes('list-preview'))
  })

  it('local-status apps expose list-preview', () => {
    for (const id of [
      'today-workbench',
      'water-sip',
      'habit-dots',
      'focus-timer',
      'plant-care',
      'countdown-board',
      'grocery-run',
      'packing-kit',
      'fitness-log',
      'journal-sticker',
      'gift-notes',
      'cloud-todo-store',
      'cloud-todo-client',
      'weixin-desk',
      'weixin-chat',
      'shensui-ban',
      'news-clip',
      'stretch-desk',
      'breath-box',
      'recipe-box',
      'movie-pick',
      'tip-split',
      'req-board',
    ]) {
      const meta = getOfficialTemplate(id)
      assert.ok(meta, id)
      assert.ok(meta!.platformExampleIds?.includes('list-preview'), id)
    }
  })

  it('webgl templates map simple component + standard app on the cloud shelf', () => {
    const lite = getOfficialTemplate('webgl-lite')
    const full = getOfficialTemplate('webgl-full')
    const character = getOfficialTemplate('webgl-character')
    const avatar = getOfficialTemplate('webgl-avatar-studio')
    const modelStudio = getOfficialTemplate('webgl-model-studio')
    const game = getOfficialTemplate('webgl-game')
    const royale = getOfficialTemplate('webgl-royale')
    const moba = getOfficialTemplate('webgl-moba')
    const wilds = getOfficialTemplate('webgl-wilds')
    const runner = getOfficialTemplate('webgl-runner')
    const defense = getOfficialTemplate('webgl-defense')
    assert.ok(lite)
    assert.ok(full)
    assert.ok(character)
    assert.ok(avatar)
    assert.ok(modelStudio)
    assert.ok(game)
    assert.ok(royale)
    assert.ok(moba)
    assert.ok(wilds)
    assert.ok(runner)
    assert.ok(defense)
    assert.equal(lite!.tier, 'simple')
    assert.equal(full!.tier, 'standard')
    assert.equal(character!.tier, 'standard')
    assert.equal(avatar!.tier, 'standard')
    assert.equal(modelStudio!.tier, 'standard')
    assert.equal(game!.tier, 'standard')
    assert.equal(royale!.tier, 'standard')
    assert.equal(moba!.tier, 'standard')
    assert.equal(wilds!.tier, 'standard')
    assert.equal(runner!.tier, 'standard')
    assert.equal(defense!.tier, 'standard')
    assert.equal(lite!.heavy, true)
    assert.equal(full!.heavy, true)
    assert.equal(character!.heavy, true)
    assert.equal(avatar!.heavy, true)
    assert.equal(modelStudio!.heavy, true)
    assert.equal(game!.heavy, true)
    assert.equal(royale!.heavy, true)
    assert.equal(moba!.heavy, true)
    assert.equal(wilds!.heavy, true)
    assert.equal(runner!.heavy, true)
    assert.equal(defense!.heavy, true)
    assert.equal(lite!.domain, 'creative')
    assert.equal(full!.domain, 'creative')
    assert.equal(character!.domain, 'creative')
    assert.equal(avatar!.domain, 'creative')
    assert.equal(modelStudio!.domain, 'creative')
    assert.equal(game!.domain, 'creative')
    assert.equal(royale!.domain, 'creative')
    assert.equal(moba!.domain, 'creative')
    assert.equal(wilds!.domain, 'creative')
    assert.equal(runner!.domain, 'creative')
    assert.equal(defense!.domain, 'creative')
    assert.equal(lite!.source, 'cloud')
    assert.equal(full!.source, 'cloud')
    assert.equal(character!.source, 'cloud')
    assert.equal(avatar!.source, 'cloud')
    assert.equal(modelStudio!.source, 'cloud')
    assert.equal(game!.source, 'cloud')
    assert.equal(royale!.source, 'cloud')
    assert.equal(moba!.source, 'cloud')
    assert.equal(wilds!.source, 'cloud')
    assert.equal(runner!.source, 'cloud')
    assert.equal(defense!.source, 'cloud')
    // Keep in sync when vendored Three / scene code changes (trial file refresh).
    assert.equal(lite!.version, '1.0.3')
    assert.equal(full!.version, '1.0.4')
    assert.equal(character!.version, '1.0.1')
    assert.equal(avatar!.version, '1.0.1')
    assert.equal(modelStudio!.version, '1.0.1')
    assert.equal(game!.version, '1.0.4')
    assert.equal(royale!.version, '1.0.6')
    assert.equal(moba!.version, '1.0.2')
    assert.equal(wilds!.version, '1.0.2')
    assert.equal(runner!.version, '1.0.2')
    assert.equal(defense!.version, '1.0.2')
    assert.equal(getOfficialTemplate('webgl-asset-showcase')?.version, '1.0.1')
    assert.ok(character!.platformExampleIds?.includes('webgl-character-kit'))
    assert.ok(character!.platformExampleIds?.includes('webgl-sfx-kit'))
    assert.ok(avatar!.platformExampleIds?.includes('webgl-avatar-face'))
    assert.equal(avatar!.packageSlug, 'webgl-avatar-studio')
    assert.equal(modelStudio!.packageSlug, 'webgl-model-studio')
    const avatarFiles = resolveOfficialTemplateFilesFromDisk('webgl-avatar-studio')
    assert.match(avatarFiles.files['main.js'] || '', /setFace|sepzok-webgl-avatar-studio/)
    const modelFiles = resolveOfficialTemplateFilesFromDisk('webgl-model-studio')
    assert.match(modelFiles.files['main.js'] || '', /sepzok-webgl-model-studio/)
    assert.ok(modelFiles.files['lib/modelExport.js']?.includes('writeGLB'))
    assert.ok(avatarFiles.files['lib/characterKit.js']?.includes('setFace'))
    assert.ok(game!.platformExampleIds?.includes('webgl-character-kit'))
    assert.ok(game!.platformExampleIds?.includes('webgl-game-loop'))
    assert.ok(royale!.platformExampleIds?.includes('webgl-royale-loop'))
    assert.ok(royale!.platformExampleIds?.includes('device-wake-haptic'))
    assert.ok(moba!.platformExampleIds?.includes('webgl-moba-loop'))
    assert.ok(moba!.platformExampleIds?.includes('device-wake-haptic'))
    assert.ok(wilds!.platformExampleIds?.includes('webgl-wilds-loop'))
    assert.ok(wilds!.platformExampleIds?.includes('device-wake-haptic'))
    assert.ok(runner!.platformExampleIds?.includes('webgl-runner-loop'))
    assert.ok(defense!.platformExampleIds?.includes('webgl-defense-loop'))
    assert.equal(wilds!.packageSlug, 'webgl-scene-wilds')
    assert.equal(runner!.packageSlug, 'webgl-scene-runner')
    assert.equal(defense!.packageSlug, 'webgl-scene-defense')
    const wildsFiles = resolveOfficialTemplateFilesFromDisk('webgl-wilds')
    assert.ok(wildsFiles.files['lib/worldKit.js']?.includes('PocketWorldKit'))
    assert.ok(wildsFiles.files['lib/wildsAssets.js']?.includes('PocketWildsAssets'))
    assert.match(wildsFiles.files['main.js'] || '', /STORAGE_KEY|地标|sfx\.discover/)
    const runnerFiles = resolveOfficialTemplateFilesFromDisk('webgl-runner')
    assert.ok(runnerFiles.files['lib/three.min.js']?.includes('THREE'))
    assert.match(runnerFiles.files['main.js'] || '', /LANES|sepzok-webgl-runner/)
    const defenseFiles = resolveOfficialTemplateFilesFromDisk('webgl-defense')
    assert.match(defenseFiles.files['main.js'] || '', /PATH|sepzok-webgl-defense/)
  })

  it('doc count matches catalog (+ README/_template)', () => {
    const md = readdirSync(docsDir).filter((f) => f.endsWith('.md'))
    assert.ok(md.includes('README.md'))
    assert.ok(md.includes('_template.md'))
    const perId = md.filter(
      (f) => f !== 'README.md' && f !== '_template.md' && f !== 'display-cast.md',
    )
    assert.equal(perId.length, OFFICIAL_TEMPLATES.length)
  })
})

describe('officialTemplates copy helpers', () => {
  it('speech demos resolve and declare sepzok.speech', () => {
    const asr = getOfficialTemplate('demo-speech-asr')
    const asrWeb = getOfficialTemplate('demo-speech-asr-webaudio')
    const tts = getOfficialTemplate('demo-speech-tts')
    assert.ok(asr)
    assert.ok(asrWeb)
    assert.ok(tts)
    assert.equal(asr!.source, 'builtin')
    assert.equal(asrWeb!.source, 'builtin')
    assert.equal(tts!.source, 'builtin')
    assert.ok(asr!.platformExampleIds?.includes('speech-asr'))
    assert.ok(asrWeb!.platformExampleIds?.includes('speech-asr-webaudio'))
    assert.ok(tts!.platformExampleIds?.includes('speech-tts'))
    const asrFiles = resolveOfficialTemplateFiles('demo-speech-asr')
    const asrWebFiles = resolveOfficialTemplateFiles('demo-speech-asr-webaudio')
    const ttsFiles = resolveOfficialTemplateFiles('demo-speech-tts')
    assert.match(asrFiles.files['main.js'] || '', /sepzok\.speech\.record/)
    assert.match(asrFiles.files['main.js'] || '', /sepzok\.speech\.recognize/)
    assert.match(asrFiles.files['main.js'] || '', /startLivePump/)
    assert.match(asrFiles.files['main.js'] || '', /snapshot/)
    assert.match(asrFiles.files['main.js'] || '', /hasRecordedAudio/)
    assert.match(asrFiles.files['main.js'] || '', /录音太短/)
    assert.match(asrFiles.files['main.js'] || '', /installSpeechProviderSwitcher/)
    assert.match(asrFiles.files['speech-provider-ui.js'] || '', /getProviders/)
    assert.match(asrFiles.files['index.html'] || '', /speech-provider-ui\.js/)
    assert.doesNotMatch(asrFiles.files['main.js'] || '', /sepzok\.speech\.speak/)
    assert.doesNotMatch(asrFiles.files['main.js'] || '', /setPane/)
    assert.doesNotMatch(asrFiles.files['main.js'] || '', /getUserMedia\s*\(/)
    assert.doesNotMatch(asrWebFiles.files['main.js'] || '', /getUserMedia\s*\(/)
    assert.match(asrWebFiles.files['main.js'] || '', /sepzok\.speech\.record/)
    assert.match(asrWebFiles.files['main.js'] || '', /sepzok\.speech\.recognize/)
    assert.match(asrWebFiles.files['main.js'] || '', /hasRecordedAudio/)
    assert.match(asrWebFiles.files['main.js'] || '', /录音太短/)
    assert.match(ttsFiles.files['main.js'] || '', /sepzok\.speech\.speak/)
    assert.match(ttsFiles.files['main.js'] || '', /请先输入要朗读的文字/)
    assert.match(ttsFiles.files['main.js'] || '', /installSpeechProviderSwitcher/)
    assert.match(ttsFiles.files['main.js'] || '', /installSpeechSpeakerSwitcher/)
    assert.match(ttsFiles.files['index.html'] || '', /speech-speaker-ui\.js/)
    assert.match(ttsFiles.files['speech-speaker-ui.js'] || '', /getSpeakers/)
    assert.doesNotMatch(ttsFiles.files['main.js'] || '', /setPane/)
    assert.doesNotMatch(ttsFiles.files['main.js'] || '', /sepzok\.speech\.record/)
    assert.doesNotMatch(asrFiles.files['main.js'] || '', /new MediaRecorder/)
    assert.doesNotMatch(asrWebFiles.files['main.js'] || '', /new MediaRecorder/)
    const asrCaps = asrFiles.requestedCapabilities || []
    const asrWebCaps = asrWebFiles.requestedCapabilities || []
    const ttsCaps = ttsFiles.requestedCapabilities || []
    assert.ok(asrCaps.some((c) => c.capabilities?.includes('speech_recognize')))
    assert.ok(!asrCaps.some((c) => c.capabilities?.includes('speech_synthesis')))
    assert.ok(asrWebCaps.some((c) => c.capabilities?.includes('speech_recognize')))
    assert.ok(ttsCaps.some((c) => c.capabilities?.includes('speech_synthesis')))
    assert.ok(!ttsCaps.some((c) => c.capabilities?.includes('speech_recognize')))
  })

  it('speech-ime official app is a cloud keyboard that claims sepzok.ime', () => {
    const ime = getOfficialTemplate('speech-ime')
    assert.ok(ime)
    assert.equal(ime!.source, 'cloud')
    assert.equal(ime!.name, '随造听写')
    assert.ok(ime!.platformExampleIds?.includes('speech-ime'))
    assert.ok(ime!.platformExampleIds?.includes('ime-pinyin'))
    assert.ok(ime!.platformExampleIds?.includes('ime-pad-keys'))
    assert.ok(ime!.platformExampleIds?.includes('ime-pad-fit'))
    assert.ok(ime!.platformExampleIds?.includes('ime-pad-chrome'))
    const files = resolveOfficialTemplateFilesFromDisk('speech-ime')
    assert.equal(files.acceptKeyboard, true)
    assert.match(files.files['main.js'] || '', /sepzok\.ime\.claim/)
    assert.match(files.files['main.js'] || '', /sepzok\.ime\.commit/)
    assert.match(files.files['main.js'] || '', /sepzok\.speech\.record/)
    assert.match(files.files['main.js'] || '', /field\.secret/)
    assert.match(files.files['main.js'] || '', /__sepzokImeSurface/)
  })

  it('demo-ai-chat declares sepzok-llm capability in files or meta', () => {
    const r = resolveOfficialTemplateFiles('demo-ai-chat')
    const caps = r.requestedCapabilities || []
    const has =
      caps.some((c) => c.connectionId === 'sepzok-llm') ||
      r.files['main.js']?.includes('sepzok.ai')
    assert.ok(has)
  })

  it('demo-ai-chat embeds model switcher and vision demo asks with images', () => {
    const chat = resolveOfficialTemplateFiles('demo-ai-chat')
    assert.ok(chat.files['llm-provider-ui.js']?.includes('installLlmProviderSwitcher'))
    const vision = resolveOfficialTemplateFiles('demo-ai-chat-vision')
    assert.ok(vision.files['main.js']?.includes('image_url'))
    assert.ok(vision.files['llm-provider-ui.js']?.includes('installLlmProviderSwitcher'))
    const caps = vision.requestedCapabilities || []
    assert.ok(caps.some((c) => c.connectionId === 'sepzok-llm'))
  })

  it('demo-reply-chat is sepzok-reply only and never calls sepzok.ai', () => {
    const chat = resolveOfficialTemplateFiles('demo-reply-chat')
    const stream = resolveOfficialTemplateFiles('demo-reply-chat-stream')
    const chatCaps = chat.requestedCapabilities || []
    const streamCaps = stream.requestedCapabilities || []
    assert.ok(chatCaps.some((c) => c.connectionId === 'sepzok-reply'))
    assert.ok(!chatCaps.some((c) => c.connectionId === 'sepzok-llm'))
    assert.ok(streamCaps.some((c) => c.connectionId === 'sepzok-reply'))
    assert.ok(chat.files['reply-provider-ui.js']?.includes('installReplyProviderSwitcher'))
    assert.ok(chat.files['main.js']?.includes('sepzok.reply.chat'))
    assert.ok(!chat.files['main.js']?.includes('sepzok.ai.chat'))
    assert.ok(stream.files['main.js']?.includes('sepzok.reply.chatStream'))
    assert.ok(!stream.files['main.js']?.includes('sepzok.ai.chatStream'))
  })

  it('new builtin demos resolve files and host meta', () => {
    const translate = resolveOfficialTemplateFiles('demo-translate')
    assert.ok(translate.files['index.html'])
    assert.match(translate.files['main.js'] || '', /sepzok\.translate/)
    assert.ok(
      (translate.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-translate',
      ),
    )
    const decision = resolveOfficialTemplateFiles('demo-decision')
    assert.ok(decision.files['index.html'])
    assert.match(decision.files['main.js'] || '', /sepzok\.decision\.systemOne/)
    assert.ok(!decision.files['main.js']?.includes('sepzok.ai'))
    assert.ok(
      (decision.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-decision',
      ),
    )
    const clipboard = resolveOfficialTemplateFiles('demo-clipboard')
    assert.match(clipboard.files['main.js'] || '', /clipboard\.write/)
    assert.match(clipboard.files['main.js'] || '', /clipboard\.read/)
    const overlay = resolveOfficialTemplateFiles('demo-overlay-modal')
    assert.match(overlay.files['styles.css'] || '', /overlay-center/)
    const theme = resolveOfficialTemplateFiles('demo-app-theme')
    assert.match(theme.files['main.js'] || '', /prefers-color-scheme/)
    const canvas = resolveOfficialTemplateFiles('demo-canvas-2d')
    assert.match(canvas.files['main.js'] || '', /getContext\('2d'\)/)
    const quick = resolveOfficialTemplateFiles('demo-quick-actions')
    assert.deepEqual(quick.quickActions, [
      { id: 'write', label: '写一句' },
      { id: 'last', label: '看上次' },
    ])
    assert.match(quick.files['main.js'] || '', /添加到应用库/)
    const provide = resolveOfficialTemplateFiles('demo-action-provide')
    assert.equal(provide.packageKey, 'demo-action-provide')
    assert.deepEqual(provide.quickActions, [{ id: 'write', label: '记一条' }])
    assert.match(provide.files['main.js'] || '', /quickAction\.consume/)
    assert.match(provide.files['main.js'] || '', /其它应用送来/)
    assert.ok(
      getOfficialTemplate('demo-action-provide')?.platformExampleIds?.includes(
        'light-app-action-provide',
      ),
    )
    const invoke = resolveOfficialTemplateFiles('demo-action-invoke')
    assert.deepEqual(invoke.requestedCapabilities, [
      {
        connectionId: 'pkg:demo-action-provide',
        capabilities: ['write'],
        description: '记一条',
      },
    ])
    assert.match(invoke.files['main.js'] || '', /pkg:demo-action-provide/)
    assert.match(
      invoke.files['main.js'] || '',
      /capability\.invoke\(TARGET\.connectionId/,
    )
    assert.doesNotMatch(invoke.files['main.js'] || '', /invokeStream/)
    assert.match(invoke.files['main.js'] || '', /加到应用库/)
    const packedProvide = JSON.parse(
      readFileSync(
        path.join(root, 'public/packages/demo-action-provide.sepzok.json'),
        'utf8',
      ),
    ) as { app?: { packageKey?: string; quickActions?: unknown } }
    assert.equal(packedProvide.app?.packageKey, 'demo-action-provide')
    assert.deepEqual(packedProvide.app?.quickActions, [
      { id: 'write', label: '记一条' },
    ])
    const packedInvoke = JSON.parse(
      readFileSync(
        path.join(root, 'public/packages/demo-action-invoke.sepzok.json'),
        'utf8',
      ),
    ) as {
      app?: { requestedCapabilities?: unknown }
    }
    assert.deepEqual(packedInvoke.app?.requestedCapabilities, [
      {
        connectionId: 'pkg:demo-action-provide',
        capabilities: ['write'],
        description: '记一条',
      },
    ])
    assert.ok(
      getOfficialTemplate('demo-action-invoke')?.platformExampleIds?.includes(
        'light-app-action-invoke',
      ),
    )
    const scan = resolveOfficialTemplateFiles('demo-scan-dispatch')
    assert.deepEqual(scan.acceptScan, { prefixes: ['demosc:'] })
    assert.match(scan.files['main.js'] || '', /demosc:/)
    const listPreview = resolveOfficialTemplateFiles('demo-list-preview')
    assert.match(listPreview.files['main.js'] || '', /添加到应用库/)
    assert.match(listPreview.files['main.js'] || '', /listPreview\.set/)
    assert.ok(listPreview.files['widget.html'])
    assert.match(listPreview.files['widget.html'] || '', /overflow-x:\s*hidden/)
    assert.doesNotMatch(listPreview.files['widget.html'] || '', /100vh|100dvh/)
    assert.deepEqual(listPreview.homeWidget, { entry: 'widget.html', size: 's' })
    assert.ok(
      getOfficialTemplate('demo-list-preview')?.platformExampleIds?.includes(
        'home-widget',
      ),
    )
    const homeWidget = resolveOfficialTemplateFiles('demo-home-widget')
    assert.match(homeWidget.files['main.js'] || '', /加到应用库/)
    assert.ok(homeWidget.files['widget.html'])
    assert.match(homeWidget.files['widget.html'] || '', /overflow-x:\s*hidden/)
    assert.match(homeWidget.files['widget.html'] || '', /stopPropagation/)
    assert.doesNotMatch(homeWidget.files['widget.html'] || '', /100vh|100dvh/)
    assert.deepEqual(homeWidget.homeWidget, { entry: 'widget.html', size: 's' })
    assert.ok(
      getOfficialTemplate('demo-home-widget')?.platformExampleIds?.includes(
        'home-widget',
      ),
    )
    assert.equal(getOfficialTemplate('demo-mascot-say'), undefined)
    assert.equal(getOfficialTemplate('demo-first-run-slogan'), undefined)
    const mascotSay = resolveOfficialTemplateFiles('demo-home-info')
    assert.match(mascotSay.files['main.js'] || '', /sepzok\.home\.info/)
    assert.doesNotMatch(mascotSay.files['main.js'] || '', /sepzok\.mascot/)
    const mascotLive = resolveOfficialTemplateFilesFromDisk(
      'demo-mascot-live-chat',
    )
    assert.match(mascotLive.files['main.js'] || '', /sepzok\.speech/)
    assert.match(mascotLive.files['main.js'] || '', /sepzok\.reply\.chat/)
    assert.doesNotMatch(mascotLive.files['main.js'] || '', /sepzok\.slm/)
    assert.match(mascotLive.files['main.js'] || '', /sepzok\.home\.info/)
    assert.doesNotMatch(mascotLive.files['main.js'] || '', /sepzok\.mascot\.say/)
    assert.ok(
      (mascotLive.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-reply',
      ),
    )
    assert.ok(
      (mascotLive.requestedCapabilities || []).some(
        (c) =>
          c.connectionId === 'sepzok-speech' &&
          c.capabilities?.includes('speech_recognize') &&
          c.capabilities?.includes('speech_synthesis') &&
          !c.capabilities?.includes('speech_speak'),
      ),
    )
    assert.equal(
      (mascotLive.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-mascot',
      ),
      false,
    )
    assert.equal(getOfficialTemplate('demo-mascot-live-chat')?.source, 'cloud')
    const liveChat = resolveOfficialTemplateFilesFromDisk('mascot-live-chat')
    assert.match(liveChat.files['main.js'] || '', /sepzok\.speech/)
    assert.match(liveChat.files['main.js'] || '', /sepzok\.reply\.chat/)
    assert.doesNotMatch(liveChat.files['main.js'] || '', /sepzok\.slm/)
    assert.match(liveChat.files['main.js'] || '', /sepzok\.home\.info/)
    assert.doesNotMatch(liveChat.files['main.js'] || '', /sepzok\.mascot/)
    assert.doesNotMatch(liveChat.files['index.html'] || '', /sepzok-mascot/)
    assert.ok(
      (liveChat.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-reply',
      ),
    )
    assert.ok(
      (liveChat.requestedCapabilities || []).some(
        (c) =>
          c.connectionId === 'sepzok-speech' &&
          c.capabilities?.includes('speech_recognize') &&
          c.capabilities?.includes('speech_synthesis'),
      ),
    )
    assert.equal(
      (liveChat.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-mascot',
      ),
      false,
    )
    assert.equal(getOfficialTemplate('mascot-live-chat')?.source, 'cloud')
    assert.ok(
      getOfficialTemplate('mascot-live-chat')?.platformExampleIds?.includes(
        'home-info',
      ),
    )
    const webSearch = resolveOfficialTemplateFiles('demo-web-search')
    assert.match(webSearch.files['main.js'] || '', /sepzok\.web/)
    assert.ok(
      (webSearch.requestedCapabilities || []).some(
        (c) => c.connectionId === 'sepzok-web',
      ),
    )
    const deviceWake = resolveOfficialTemplateFiles('demo-device-wake')
    assert.match(deviceWake.files['main.js'] || '', /keepAwake/)
    const connections = resolveOfficialTemplateFiles('demo-connections')
    assert.match(connections.files['main.js'] || '', /sepzok\.connections/)
    assert.match(connections.files['main.js'] || '', /口信/)
  })
})

describe('docs README mentions CLOUD_LLM', () => {
  it('README documents live key source', () => {
    const readme = readFileSync(path.join(docsDir, 'README.md'), 'utf8')
    assert.match(readme, /CLOUD_LLM_API_KEY/)
  })
})
