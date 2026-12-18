import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { ApiSettings, ChatMessage } from '../types.ts'
import { t, setLocaleForTests } from './i18n/runtime.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  projectLegacyFields,
} from './llm/aiProviders.ts'
import { ONDEVICE_MODEL_MINICPM5_2B_ID } from './llm/ondevice/ids.ts'
import { configSetsFromEffortBindings } from './llm/configSets.ts'
import { applyLocalSlotBinding } from './llm/slotPrefs.ts'
import {
  HUD_PLAIN_FORBIDDEN_RE,
  hudBusyMainKey,
  hudPlainCompanionKey,
  hudPlainMainKey,
  hudWorkerKey,
  hudWorkerKindFromSettings,
  lastWritePathFromMessages,
  pathToHudJobLane,
  resolveHudJobLane,
  resolveHudPlainState,
  resolveHudWorkerKind,
  toolNameFromMessageDetail,
  toolNameToHudPhase,
  toolPathFromMessageDetail,
} from './studioHudPlain.ts'

function msg(
  partial: Pick<ChatMessage, 'role'> &
    Partial<Pick<ChatMessage, 'kind' | 'detail' | 'content'>>,
): ChatMessage {
  return {
    id: 'm1',
    content: partial.content ?? '',
    createdAt: 0,
    ...partial,
  }
}

describe('studioHudPlain', () => {
  it('maps tool names to plain phases', () => {
    assert.equal(toolNameToHudPhase('read_file'), 'looking')
    assert.equal(toolNameToHudPhase('write_file'), 'editing')
    assert.equal(toolNameToHudPhase('set_meta'), 'card')
    assert.equal(toolNameToHudPhase('check_preview'), 'checking')
    assert.equal(toolNameToHudPhase('run_tests'), 'checking')
    assert.equal(toolNameToHudPhase('finish'), 'almostDone')
    assert.equal(toolNameToHudPhase('unknown_tool'), 'editing')
  })

  it('parses tool name from message detail', () => {
    assert.equal(toolNameFromMessageDetail('工具 write_file\n参数 …'), 'write_file')
    assert.equal(toolNameFromMessageDetail('Tool read_file\nArgs …'), 'read_file')
    assert.equal(toolNameFromMessageDetail(undefined), undefined)
  })

  it('parses tool path from message detail', () => {
    assert.equal(
      toolPathFromMessageDetail('工具 write_file\n参数 {"path":"page.data.json"}'),
      'page.data.json',
    )
    assert.equal(
      toolPathFromMessageDetail('Tool write_file\nArgs {"path":"styles.css"}'),
      'styles.css',
    )
    assert.equal(toolPathFromMessageDetail('工具 write_file\n参数 {}'), undefined)
  })

  it('maps paths to style vs content lanes', () => {
    assert.equal(pathToHudJobLane('page.theme.json'), 'style')
    assert.equal(pathToHudJobLane('./styles.css'), 'style')
    assert.equal(pathToHudJobLane('page.data.json'), 'content')
    assert.equal(pathToHudJobLane('index.md'), 'content')
    assert.equal(pathToHudJobLane('index.html'), null)
  })

  it('editing lane comes from the file path', () => {
    assert.equal(
      resolveHudJobLane({
        phase: 'editing',
        path: 'page.theme.json',
      }),
      'style',
    )
    assert.equal(resolveHudJobLane({ phase: 'thinking' }), null)
    assert.equal(resolveHudJobLane({ phase: 'editing' }), null)
  })

  it('on-device worker follows transport or provider', () => {
    assert.equal(
      resolveHudWorkerKind({ aiTransport: 'ondevice' }),
      'ondevice',
    )
    assert.equal(
      resolveHudWorkerKind({ providerId: ONDEVICE_PROVIDER_ID }),
      'ondevice',
    )
    assert.equal(
      resolveHudWorkerKind({ aiTransport: 'pocket_proxy' }),
      'cloud',
    )
    assert.equal(resolveHudWorkerKind({ aiTransport: 'byok' }), 'byok')
  })

  it('names the busy worker from the write tier, not a stale standard binding', () => {
    const official = createOfficialProvider(['fixture-official'])
    const byok = createByokProvider({ apiKey: 'sk-test' })
    const ondevice = createOnDeviceProvider()
    const effortBindings = {
      turbo: { providerId: byok.id, modelId: byok.models[0]!.id },
      standard: { providerId: ONDEVICE_PROVIDER_ID, modelId: ONDEVICE_MODEL_MINICPM5_2B_ID },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const mixed: ApiSettings = applyLocalSlotBinding(
      {
        providers: [official, byok, ondevice],
        effortBindings,
        configSets: configSetsFromEffortBindings(effortBindings),
        ...projectLegacyFields({
          providers: [official, byok, ondevice],
          effortBindings,
        }),
      },
      'text',
      'turbo',
      { providerId: byok.id, modelId: byok.models[0]!.id },
    )
    assert.equal(
      hudWorkerKindFromSettings({ settings: mixed, writeTier: 'turbo' }),
      'byok',
    )
    assert.equal(
      hudWorkerKindFromSettings({ settings: mixed, writeTier: 'standard' }),
      'ondevice',
    )
  })

  it('busy main key names style vs content', () => {
    assert.equal(hudBusyMainKey('editing', 'style'), 'studio.hud.plain.editingStyle')
    assert.equal(hudBusyMainKey('editing', 'content'), 'studio.hud.plain.editingContent')
    assert.equal(hudBusyMainKey('editing', null), 'studio.hud.plain.editing')
    assert.equal(hudWorkerKey('ondevice'), 'studio.hud.worker.ondevice')
    assert.equal(hudWorkerKey('byok'), 'studio.hud.worker.byok')
    assert.equal(hudWorkerKey('cloud'), 'studio.hud.worker.cloud')
  })

  it('reads last write path from the current turn', () => {
    const messages = [
      msg({ role: 'user', content: '做一张海报' }),
      msg({
        role: 'assistant',
        kind: 'tool',
        detail: '工具 read_file\n参数 {"path":"page.theme.json"}',
      }),
      msg({
        role: 'assistant',
        kind: 'tool',
        detail: '工具 write_file\n参数 {"path":"page.data.json"}',
      }),
    ]
    assert.equal(lastWritePathFromMessages(messages), 'page.data.json')
  })

  it('ignores read paths when inferring the write lane', () => {
    const messages = [
      msg({ role: 'user', content: '做一张海报' }),
      msg({
        role: 'assistant',
        kind: 'tool',
        detail: '工具 read_file\n参数 {"path":"page.theme.json"}',
      }),
    ]
    assert.equal(lastWritePathFromMessages(messages), undefined)
  })

  it('resolves idle when not busy', () => {
    assert.equal(resolveHudPlainState(false, []), 'idle')
  })

  it('prefers live phase when busy', () => {
    assert.equal(resolveHudPlainState(true, [], 'checking'), 'checking')
  })

  it('derives phase from current turn messages', () => {
    const messages = [
      msg({ role: 'user', content: 'make it green' }),
      msg({ role: 'assistant', kind: 'thinking', content: '…' }),
      msg({
        role: 'assistant',
        kind: 'tool',
        content: 'narrative',
        detail: '工具 edit_file\n参数 {}',
      }),
    ]
    assert.equal(resolveHudPlainState(true, messages), 'editing')
  })

  it('plain i18n keys exist in both locales and avoid technical terms', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocaleForTests(locale)
      for (const phase of [
        'thinking',
        'looking',
        'editing',
        'card',
        'checking',
        'almostDone',
      ] as const) {
        const main = t(hudPlainMainKey(phase))
        const companion = t(hudPlainCompanionKey(phase))
        assert.ok(main.length > 0, `${locale} main ${phase}`)
        assert.ok(companion.length > 0, `${locale} companion ${phase}`)
        assert.equal(HUD_PLAIN_FORBIDDEN_RE.test(main), false, main)
        assert.equal(HUD_PLAIN_FORBIDDEN_RE.test(companion), false, companion)
      }
      const collapsed = t('studio.hud.plain.collapsed')
      assert.ok(collapsed.length > 0)
      assert.equal(HUD_PLAIN_FORBIDDEN_RE.test(collapsed), false, collapsed)
      const aiExpect = t('studio.hud.aiExpect')
      assert.ok(aiExpect.length > 0)
      assert.equal(HUD_PLAIN_FORBIDDEN_RE.test(aiExpect), false, aiExpect)
      for (const key of [
        'studio.hud.plain.editingStyle',
        'studio.hud.plain.editingContent',
        'studio.hud.worker.ondevice',
        'studio.hud.worker.byok',
        'studio.hud.worker.cloud',
      ] as const) {
        const text = t(key)
        assert.ok(text.length > 0, `${locale} ${key}`)
        assert.equal(HUD_PLAIN_FORBIDDEN_RE.test(text), false, text)
      }
    }
    setLocaleForTests('zh-CN')
  })

  it('zh HUD wait copy points at preview, not ambiguous 下方', () => {
    setLocaleForTests('zh-CN')
    const snippets = [
      t('studio.hud.plain.companion.editing'),
      t('studio.hud.aiExpect'),
      t('studio.hud.wait.keepForeground'),
      t('studio.hud.wait.keepForegroundShell'),
      t('studio.hud.wait.backgroundTip'),
      t('studio.hud.killedWhileBusy'),
    ]
    for (const text of snippets) {
      assert.equal(text.includes('下方'), false, text)
    }
    assert.ok(t('studio.hud.plain.companion.editing').includes('预览'))
    assert.ok(t('studio.hud.aiExpect').includes('预览'))
    assert.ok(t('studio.hud.plain.editingStyle').includes('样式'))
    assert.ok(t('studio.hud.plain.editingContent').includes('内容'))
    assert.ok(t('studio.hud.worker.ondevice').includes('本机'))
    assert.ok(t('studio.hud.worker.byok').includes('自备密钥'))
    assert.equal(t('studio.hud.worker.byok').includes('本机'), false)
    assert.ok(t('studio.hud.worker.cloud').includes('线上'))
    setLocaleForTests('zh-CN')
  })

  it('keep-foreground copy uses industry-standard foreground guidance', () => {
    setLocaleForTests('zh-CN')
    const zh = t('studio.hud.wait.keepForeground')
    assert.ok(zh.includes('前台'))
    assert.ok(zh.includes('切换') || zh.includes('关闭'))
    setLocaleForTests('en')
    const en = t('studio.hud.wait.keepForeground').toLowerCase()
    assert.ok(en.includes('foreground'))
    assert.ok(en.includes('switch') || en.includes('close'))
    setLocaleForTests('zh-CN')
  })

  it('busy HUD surfaces a persistent keep-foreground notice', () => {
    const source = readFileSync(
      fileURLToPath(
        new URL('../views/studio/StudioCompactHud.tsx', import.meta.url),
      ),
      'utf8',
    )
    assert.match(source, /data-testid="studio-hud-keep-foreground"/)
    assert.match(source, /studio-modify-panel-foreground-notice/)
    assert.match(source, /keepForegroundKey/)
    assert.doesNotMatch(source, /studio-modify-panel-foreground[^-]/)
    const busyIdx = source.indexOf('{busy ? (')
    const noticeIdx = source.indexOf('studio-modify-panel-foreground-notice')
    const progressIdx = source.indexOf('studio-modify-panel-progress')
    assert.ok(busyIdx >= 0 && noticeIdx > busyIdx && progressIdx > noticeIdx)
  })

  it('shell keep-foreground copy mentions notification return', () => {
    setLocaleForTests('zh-CN')
    assert.ok(t('studio.hud.wait.keepForegroundShell').includes('通知'))
    assert.ok(!t('studio.hud.wait.keepForeground').includes('通知'))
    assert.ok(t('studio.hud.wait.backgroundTip').includes('通知'))
    assert.ok(!t('studio.hud.wait.backgroundTip').includes('尽量留在本应用'))
    setLocaleForTests('en')
    assert.ok(
      t('studio.hud.wait.keepForegroundShell').toLowerCase().includes('notification'),
    )
    assert.ok(t('studio.hud.wait.backgroundTip').toLowerCase().includes('notification'))
    assert.ok(!t('studio.hud.wait.backgroundTip').includes('stay in this app'))
    setLocaleForTests('zh-CN')
  })
})
