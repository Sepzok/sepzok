import assert from 'node:assert/strict'
import type { PocketPackage } from '../../types.ts'
import { readFileSync } from 'node:fs'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import {
  applyHostChromeFromBackup,
  assertNoSessionTokens,
  assertUserBackupSize,
  buildUserBackup,
  collectHostChromeForBackup,
  formatBackupSize,
  formatUserBackupProgress,
  gunzipToText,
  gzipUserBackup,
  omitBackupRestorePoints,
  packUserBackup,
  parseUserBackup,
  restoreUserBackup,
  sanitizeUserBackup,
  USER_BACKUP_FORMAT,
  USER_BACKUP_MAX_BYTES,
  UserBackupSessionTokenError,
  UserBackupTooLargeError,
  type UserBackupProgress,
} from './userBackup.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  installDurableTestVfs,
  resetDurableRuntime,
  bootMemoryTreeForTests,
} from '../durableStore/runtime.ts'
import { LOCALE_STORAGE_KEY } from '../i18n/storage.ts'
import { LAYOUT_STORAGE_KEY, loadLayoutId } from '../layout.ts'
import { loadSpeechIoPrefs, SPEECH_IO_PREF_KEY } from '../speech/ioPrefs.ts'
import { loadSpeechOnDevicePrefs } from '../../../plugins/ondevice-engine-sherpa/web/ondevice/prefs.ts'
import { loadSkinId, SKIN_STORAGE_KEY } from '../skin.ts'
import { HOST_HOME_PLUGIN_KEY } from '../hostHome.ts'
import {
  __resetIssueJournalMemoryForTests,
  clearIssueJournal,
} from '../diagnostics/issueJournal.ts'
import { CONNECTIONS_STORAGE_KEY } from '../connectionsHost.ts'
import {
  CONNECTIONS_SECRET_KEY,
  hostSecretGet,
  isAllowedSecureKvKey,
  SETTINGS_SECRET_KEY,
} from '../durableStore/secureKv.ts'

function backupPackageApp(name: string, indexHtml: string): PocketPackage['app'] {
  return {
    name,
    description: '',
    entry: 'index.html',
    messages: [],
    files: { 'index.html': indexHtml },
  }
}

function mockLocalStorage(seed: Record<string, string> = {}) {
  const store = new Map(Object.entries(seed))
  const api = {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
    key() {
      return null
    },
    get length() {
      return store.size
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: api,
  })
}

describe('userBackup', () => {
  it('gunzipToText accepts already-decoded JSON', async () => {
    const json = JSON.stringify({
      format: USER_BACKUP_FORMAT,
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [],
    })
    const text = await gunzipToText(new TextEncoder().encode(json))
    assert.equal(text, json)
  })

  it('gzip roundtrip preserves document', async () => {
    const doc = {
      format: USER_BACKUP_FORMAT,
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      apps: [
        {
          package: {
            format: 'sepzok-app' as const,
            version: 1 as const,
            exportedAt: new Date().toISOString(),
            app: backupPackageApp('Demo', '<!doctype html>'),
          },
          localAppId: 'app_demo',
        },
      ],
    }
    const { body, sha256 } = await gzipUserBackup(doc)
    assert.equal(body[0], 0x1f)
    assert.equal(sha256.length, 64)
    assertUserBackupSize(body)
    const text = await gunzipToText(body)
    const parsed = parseUserBackup(text)
    assert.equal(parsed.apps.length, 1)
    assert.equal(parsed.apps[0]?.package.app.name, 'Demo')
  })

  it('gzips without CompressionStream', async () => {
    const CompressionStreamWas = globalThis.CompressionStream
    const DecompressionStreamWas = globalThis.DecompressionStream
    delete globalThis.CompressionStream
    delete globalThis.DecompressionStream
    try {
      const doc = {
        format: USER_BACKUP_FORMAT,
        version: 1 as const,
        exportedAt: new Date().toISOString(),
        apps: [],
      }
      const { body } = await gzipUserBackup(doc)
      assert.equal(body[0], 0x1f)
      const parsed = parseUserBackup(await gunzipToText(body))
      assert.equal(parsed.format, USER_BACKUP_FORMAT)
    } finally {
      if (CompressionStreamWas) globalThis.CompressionStream = CompressionStreamWas
      if (DecompressionStreamWas) {
        globalThis.DecompressionStream = DecompressionStreamWas
      }
    }
  })

  it('assertUserBackupSize rejects oversize gzip', () => {
    assert.throws(
      () => assertUserBackupSize(new Uint8Array(USER_BACKUP_MAX_BYTES + 1)),
      (err: unknown) => err instanceof UserBackupTooLargeError,
    )
  })

  it('parses v1 and v2', () => {
    const v1 = parseUserBackup(
      JSON.stringify({
        format: USER_BACKUP_FORMAT,
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        apps: [],
      }),
    )
    assert.equal(v1.version, 1)
    const v2 = parseUserBackup(
      JSON.stringify({
        format: USER_BACKUP_FORMAT,
        version: 2,
        exportedAt: '2026-01-01T00:00:00.000Z',
        apps: [],
        scenes: [],
        hostSettings: { settings: '{"apiKey":"sk"}' },
      }),
    )
    assert.equal(v2.version, 2)
    assert.equal(v2.hostSettings?.settings, '{"apiKey":"sk"}')
    const v3 = parseUserBackup(
      JSON.stringify({
        format: USER_BACKUP_FORMAT,
        version: 3,
        exportedAt: '2026-09-01T00:00:00.000Z',
        apps: [],
        journal: [{ id: 'j1', kind: 'preview_runtime', message: 'x', at: 1 }],
        gateway: { grants: [{ principal: 'app:a', connectionId: 'pocket-llm', capabilities: ['chat_completions'] }] },
      }),
    )
    assert.equal(v3.version, 3)
    assert.equal(v3.journal?.[0]?.id, 'j1')
    assert.equal(v3.gateway?.grants?.[0]?.connectionId, 'pocket-llm')
  })

  it('writes sepzok-user-backup and rejects other formats', () => {
    assert.equal(USER_BACKUP_FORMAT, 'sepzok-user-backup')
    assert.throws(
      () =>
        parseUserBackup(
          JSON.stringify({
            format: 'pocket-user-backup',
            version: 1,
            exportedAt: '2026-01-01T00:00:00.000Z',
            apps: [],
          }),
        ),
      /unrecognized user backup format/,
    )
    assert.throws(
      () =>
        parseUserBackup(
          JSON.stringify({
            version: 1,
            exportedAt: '2026-01-01T00:00:00.000Z',
            apps: [],
          }),
        ),
      /unrecognized user backup format/,
    )
  })

  it('rejects cloud session tokens in the pack', () => {
    assert.throws(
      () =>
        assertNoSessionTokens({
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [],
          hostSettings: {
            settings: 'zaoget.cloud.sessionToken=leak',
          },
        }),
      (err: unknown) => err instanceof UserBackupSessionTokenError,
    )
    assert.throws(
      () =>
        assertNoSessionTokens({
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [],
          hostSettings: {
            settings: 'pocket.cloud.refreshToken=leak',
          },
        }),
      (err: unknown) => err instanceof UserBackupSessionTokenError,
    )
  })

  it('strips leftover journal session key names so packing can proceed', async () => {
    mockLocalStorage()
    await bootMemoryTreeForTests()
    try {
      localStorage.setItem(
        'sepzok.diagnostics.journal.v1',
        JSON.stringify([
          {
            id: 'j-store',
            ts: 1,
            kind: 'cloud',
            level: 'error',
            message: 'store: store_unreadable: zaoget.cloud.sessionToken',
            formatted: JSON.stringify({
              reason: 'zaoget.cloud.sessionToken',
              extra: 'pocket.cloud.refreshToken',
            }),
            tags: ['cloud_login', 'store'],
            count: 1,
          },
        ]),
      )
      __resetIssueJournalMemoryForTests()
      const doc = await buildUserBackup([], {
        includeWorks: false,
        includeHostSettings: false,
      })
      assert.ok(doc.journal?.length)
      assert.doesNotMatch(
        JSON.stringify(doc),
        /(?:pocket|zaoget)\.cloud\.(sessionToken|refreshToken)/,
      )
      const packed = await gzipUserBackup(doc)
      assert.equal(packed.body[0], 0x1f)
    } finally {
      clearIssueJournal()
      __resetIssueJournalMemoryForTests()
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('drops session token fields from host settings before packing', async () => {
    const dirty = {
      format: USER_BACKUP_FORMAT,
      version: 2 as const,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [],
      hostSettings: {
        settings: JSON.stringify({
          'zaoget.cloud.sessionToken': 'eyJleak-session',
          theme: 'hum',
        }),
      },
    }
    const clean = sanitizeUserBackup(dirty)
    assert.equal(JSON.parse(clean.hostSettings?.settings || '{}').theme, 'hum')
    assert.doesNotMatch(JSON.stringify(clean), /eyJleak-session/)
    assert.doesNotMatch(
      JSON.stringify(clean),
      /(?:pocket|zaoget)\.cloud\.(sessionToken|refreshToken)/,
    )
    const packed = await gzipUserBackup(dirty)
    const parsed = parseUserBackup(await gunzipToText(packed.body))
    assert.equal(JSON.parse(parsed.hostSettings?.settings || '{}').theme, 'hum')
    assert.doesNotMatch(JSON.stringify(parsed), /eyJleak-session/)
  })

  it('drops a live sepzok session key and its JWT from a backup', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.sig'
    const dirty = {
      format: USER_BACKUP_FORMAT,
      version: 2 as const,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [],
      hostSettings: {
        settings: JSON.stringify({
          'sepzok.cloud.sessionToken': jwt,
          theme: 'hum',
        }),
        connections: `sepzok.cloud.refreshToken=${jwt}`,
      },
    }
    const clean = sanitizeUserBackup(dirty)
    const settings = JSON.parse(clean.hostSettings?.settings || '{}') as {
      theme?: string
    }
    assert.equal(settings.theme, 'hum')
    assert.equal('sepzok.cloud.sessionToken' in settings, false)
    const raw = JSON.stringify(clean)
    assert.doesNotMatch(raw, /eyJhbGci/)
    assert.doesNotMatch(raw, /sepzok\.cloud\.(sessionToken|refreshToken)/)
  })

  it('omits host settings unless includeHostSettings is explicitly true', async () => {
    mockLocalStorage({
      'sepzok.settings.v1': JSON.stringify({ theme: 'secret-theme', apiKey: 'sk-test' }),
      'sepzok.connections.v1': JSON.stringify({ items: [{ id: 'c1' }] }),
    })
    await bootMemoryTreeForTests()
    try {
      const omitted = await buildUserBackup([], { includeWorks: false })
      assert.equal(omitted.hostSettings, undefined)
      assert.doesNotMatch(JSON.stringify(omitted), /sk-test|secret-theme/)

      const off = await buildUserBackup([], {
        includeWorks: false,
        includeHostSettings: false,
      })
      assert.equal(off.hostSettings, undefined)

      const on = await buildUserBackup([], {
        includeWorks: false,
        includeHostSettings: true,
      })
      const settings = JSON.parse(on.hostSettings?.settings || '{}') as {
        theme?: string
        apiKey?: string
      }
      assert.equal(settings.theme, 'secret-theme')
      assert.equal(settings.apiKey, 'sk-test')
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('reads only the live settings key when packing host settings', async () => {
    assert.equal(SETTINGS_SECRET_KEY, 'sepzok.settings.v1')
    assert.equal(CONNECTIONS_SECRET_KEY, 'sepzok.connections.v1')
    assert.equal(CONNECTIONS_STORAGE_KEY, CONNECTIONS_SECRET_KEY)
    assert.equal(isAllowedSecureKvKey('zaoget.settings.v1'), false)
    assert.equal(isAllowedSecureKvKey('sepzok.settings.v1'), true)
    assert.equal(isAllowedSecureKvKey('sepzok.cloud.sessionToken'), true)
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyIn0.sig'
    mockLocalStorage({
      'sepzok.settings.v1': JSON.stringify({
        theme: 'from-live',
        'sepzok.cloud.sessionToken': jwt,
      }),
      'zaoget.settings.v1': JSON.stringify({ theme: 'from-old' }),
    })
    await bootMemoryTreeForTests()
    try {
      const doc = await buildUserBackup([], {
        includeWorks: false,
        includeHostSettings: true,
      })
      const settings = JSON.parse(doc.hostSettings?.settings || '{}') as {
        theme?: string
      }
      assert.equal(settings.theme, 'from-live')
      const raw = JSON.stringify(doc)
      assert.doesNotMatch(raw, /from-old/)
      assert.doesNotMatch(raw, /eyJhbGci/)
      assert.doesNotMatch(raw, /sepzok\.cloud\.sessionToken/)
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('restores host settings under the live key', async () => {
    mockLocalStorage()
    await bootMemoryTreeForTests()
    try {
      await restoreUserBackup(
        {
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [],
          hostSettings: { settings: JSON.stringify({ theme: 'restored' }) },
        },
        {
          async installOrUpdateFromPackage() {
            return {
              app: {
                id: 'unused',
                name: 'unused',
                description: '',
                files: {},
                entry: 'index.html',
                messages: [],
                createdAt: 1,
                updatedAt: 1,
                role: 'app' as const,
              },
              updated: false,
            }
          },
          async clearAppStorage() {},
          async applyAppStorageMutation() {},
        },
      )
      assert.equal(
        hostSecretGet(SETTINGS_SECRET_KEY),
        JSON.stringify({ theme: 'restored' }),
      )
      assert.equal(
        (globalThis as { localStorage: Storage }).localStorage.getItem(
          'zaoget.settings.v1',
        ),
        null,
      )
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('still rejects session key names inside app files', async () => {
    await assert.rejects(
      () =>
        gzipUserBackup({
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [
            {
              package: {
                format: 'sepzok-app',
                version: 1,
                exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('Demo', 'sepzok.cloud.sessionToken'),
              },
            },
          ],
        }),
      (err: unknown) => err instanceof UserBackupSessionTokenError,
    )
  })

  it('restores at localAppId and remaps play packages and reminders', async () => {
    const tree = await bootMemoryTreeForTests()
    try {
      const playBytes = new Uint8Array([9, 8, 7])
      const b64 = Buffer.from(playBytes).toString('base64')
      let seenPreferred: string | undefined
      const result = await restoreUserBackup(
        {
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [
            {
              package: {
                format: 'sepzok-app',
                version: 1,
                exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('Demo', '<!doctype html>'),
              },
              localAppId: 'old-id',
            },
          ],
          playPackages: [{ appId: 'old-id', b64 }],
          reminders: [
            {
              id: 'r1',
              appId: 'old-id',
              fireAt: 10,
              title: 't',
              body: 'b',
              tag: 'tag',
              vibrate: false,
              createdAt: 1,
            },
          ],
        },
        {
          async installOrUpdateFromPackage(_pkg, opts) {
            seenPreferred = opts?.preferredId
            return {
              app: {
                id: 'merged-id',
                name: 'Demo',
                description: '',
                files: { 'index.html': '<!doctype html>' },
                entry: 'index.html',
                messages: [],
                createdAt: 1,
                updatedAt: 2,
                role: 'app',
              },
              updated: true,
            }
          },
          async clearAppStorage() {},
          async applyAppStorageMutation() {},
        },
      )
      assert.equal(result.restored, 1)
      assert.equal(seenPreferred, 'old-id')
      assert.equal(await tree.getPlayPackage('old-id'), undefined)
      const play = await tree.getPlayPackage('merged-id')
      assert.ok(play)
      assert.deepEqual([...new Uint8Array(play)], [9, 8, 7])
      const reminders = await tree.listReminders()
      assert.equal(reminders.length, 1)
      assert.equal(reminders[0]?.appId, 'merged-id')
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('rewrites leftover pocket-home / pocket-ledger ids and storage prefixes on restore', async () => {
    mockLocalStorage()
    const tree = await bootMemoryTreeForTests()
    try {
      let seenPreferred: string | undefined
      const result = await restoreUserBackup(
        {
          format: USER_BACKUP_FORMAT,
          version: 3,
          exportedAt: '2026-09-01T00:00:00.000Z',
          apps: [
            {
              package: {
                format: 'sepzok-app',
                version: 1,
                exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('记账', '<!doctype html>'),
              },
              localAppId: 'pocket-ledger',
              appStorage: { 'pocket-ledger-rows': '[]' },
            },
          ],
          library: {
            recentAppIds: ['pocket-home-v2', 'pocket-ledger'],
            iconOrder: ['pocket-ledger'],
          },
        },
        {
              async installOrUpdateFromPackage(_pkg, opts) {
            seenPreferred = opts?.preferredId
            return {
              app: {
                id: 'sepzok-ledger',
                name: '记账',
                description: '',
                files: { 'index.html': '<!doctype html>' },
                entry: 'index.html',
                messages: [],
                createdAt: 1,
                updatedAt: 2,
                role: 'app',
              },
              updated: true,
            }
          },
          async clearAppStorage() {},
          async applyAppStorageMutation() {},
        },
      )
      assert.equal(result.restored, 1)
      assert.equal(seenPreferred, 'sepzok-ledger')
      const snap = await tree.getAppStorageSnapshot('sepzok-ledger')
      assert.equal(snap['sepzok-ledger-rows'], '[]')
      assert.equal(snap['pocket-ledger-rows'], undefined)
      const recent = JSON.parse(localStorage.getItem('sepzok.recentAppIds.v1') || '[]')
      assert.deepEqual(recent, ['sepzok-home-v2', 'sepzok-ledger'])
      const iconOrder = JSON.parse(
        localStorage.getItem('sepzok.launcher.iconOrder') || '[]',
      )
      assert.deepEqual(iconOrder, ['sepzok-ledger'])
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('collects appearance and speech chrome without installed packs or service urls', () => {
    mockLocalStorage()
    localStorage.setItem(LOCALE_STORAGE_KEY, 'en')
    localStorage.setItem(SKIN_STORAGE_KEY, 'hum')
    localStorage.setItem(LAYOUT_STORAGE_KEY, 'layout-home-v2')
    localStorage.setItem(
      SPEECH_IO_PREF_KEY,
      JSON.stringify({
        preferVoiceInput: false,
        preferVoicePlayback: true,
        autoMicConsent: 'deny',
        ioAsked: true,
        asrPresenceLevel: 20,
        asrPresenceCeil: 90,
      }),
    )
    localStorage.setItem(
      'sepzok.speech.ondevice.v1',
      JSON.stringify({
        speechAsrPluginId: 'speech-asr',
        speechTtsPluginId: 'speech-tts',
        installedPackIds: ['speech-asr-ondevice-zh'],
        speechTtsSpeakerByPlugin: { 'speech-tts': 'zh_female' },
      }),
    )
    localStorage.setItem(
      'zaoget.cloud.service.v1',
      JSON.stringify({
        profile: 'selfhost',
        selfhostApiBase: 'https://my-pocket.example',
        selfhostServers: [{ id: 'home', label: 'Home', apiBase: 'https://my-pocket.example' }],
      }),
    )
    const chrome = collectHostChromeForBackup()
    assert.equal(chrome.locale, 'en')
    assert.equal(chrome.skinId, 'hum')
    assert.equal(chrome.layoutId, 'layout-home-v2')
    assert.equal(chrome.speechIo?.preferVoiceInput, false)
    assert.equal(chrome.speech?.speechTtsSpeakerByPlugin?.['speech-tts'], 'zh_female')
    assert.equal(
      'installedPackIds' in (chrome.speech || {}),
      false,
    )
    const dumped = JSON.stringify(chrome)
    assert.equal(dumped.includes('my-pocket.example'), false)
    assert.equal(dumped.includes('selfhostApiBase'), false)
  })

  it('applies host chrome and remaps archived apps', async () => {
    mockLocalStorage()
    const tree = await bootMemoryTreeForTests()
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'zh-CN')
      localStorage.setItem(SKIN_STORAGE_KEY, 'plain')
      localStorage.setItem(LAYOUT_STORAGE_KEY, 'layout-home-in-use')
      applyHostChromeFromBackup({
        locale: 'en',
        skinId: 'hum',
        layoutId: 'layout-home-v3',
        speechIo: {
          preferVoiceInput: false,
          preferVoicePlayback: true,
          autoMicConsent: 'unset',
          ioAsked: true,
          asrPresenceLevel: 10,
          asrPresenceCeil: 80,
        },
        speech: {
          speechTtsSpeakerByPlugin: { 'speech-tts': 'restored-voice' },
        },
      })
      assert.equal(localStorage.getItem(LOCALE_STORAGE_KEY), 'en')
      assert.equal(loadSkinId(), 'hum')
      assert.equal(loadLayoutId(), 'layout-home-v3')
      assert.equal(localStorage.getItem(HOST_HOME_PLUGIN_KEY), 'home-v3')
      assert.equal(loadSpeechIoPrefs().preferVoicePlayback, true)
      assert.equal(
        loadSpeechOnDevicePrefs().speechTtsSpeakerByPlugin?.['speech-tts'],
        'restored-voice',
      )

      const app = {
        id: 'merged-id',
        name: 'Demo',
        description: '',
        files: { 'index.html': '<!doctype html>' },
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 2,
        role: 'app' as const,
      }
      await tree.putApp(app)
      await restoreUserBackup(
        {
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [
            {
              package: {
                format: 'sepzok-app',
                version: 1,
                exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('Demo', '<!doctype html>'),
              },
              localAppId: 'old-id',
              archivedAt: 99,
            },
          ],
        },
        {
          async installOrUpdateFromPackage() {
            return { app: await tree.getApp('merged-id') ?? app, updated: true }
          },
          async clearAppStorage() {},
          async applyAppStorageMutation() {},
        },
      )
      assert.equal((await tree.getApp('merged-id'))?.archivedAt, 99)

      await restoreUserBackup(
        {
          format: USER_BACKUP_FORMAT,
          version: 2,
          exportedAt: '2026-01-01T00:00:00.000Z',
          apps: [
            {
              package: {
                format: 'sepzok-app',
                version: 1,
                exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('Demo', '<!doctype html>'),
              },
              localAppId: 'old-id',
            },
          ],
        },
        {
          async installOrUpdateFromPackage() {
            return { app: (await tree.getApp('merged-id')) ?? app, updated: true }
          },
          async clearAppStorage() {},
          async applyAppStorageMutation() {},
        },
      )
      assert.equal((await tree.getApp('merged-id'))?.archivedAt, 99)
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('backs up and restores the previous app version pair', async () => {
    const tree = await bootMemoryTreeForTests()
    try {
      const app = {
        id: 'app-keep',
        name: '记账',
        description: '',
        files: { 'index.html': 'v2' },
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 2,
        role: 'app' as const,
        restorePoint: {
          createdAt: 50,
          entry: 'index.html',
          files: { 'index.html': 'v1' },
          packageVersion: '1.0.0',
          appStorage: { note: 'old' },
        },
        restorePointAt: 50,
      }
      await tree.putApp(app)
      const listed = (await tree.listApps())[0]
      assert.equal(listed?.restorePoint, undefined)
      assert.equal(listed?.restorePointAt, undefined)
      const doc = await buildUserBackup([listed!], { includeWorks: false })
      assert.equal(doc.apps[0]?.restorePoint?.files['index.html'], 'v1')
      await restoreUserBackup(doc, {
        async installOrUpdateFromPackage() {
          return {
            app: {
              ...app,
              restorePoint: undefined,
              restorePointAt: undefined,
            },
            updated: true,
          }
        },
        async clearAppStorage() {},
        async applyAppStorageMutation() {},
      })
      const got = await tree.getApp('app-keep', { restorePoint: true })
      assert.equal(got?.restorePoint?.files['index.html'], 'v1')
      assert.deepEqual(got?.restorePoint?.appStorage, { note: 'old' })
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('drops previous versions when they are what pushes the pack over the cap', async () => {
    const noise = Buffer.from(
      crypto.getRandomValues(new Uint8Array(6000)),
    ).toString('base64')
    const doc = {
      format: USER_BACKUP_FORMAT,
      version: 2 as const,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [
        {
          package: {
            format: 'sepzok-app' as const,
            version: 1 as const,
            exportedAt: '2026-01-01T00:00:00.000Z',
            app: backupPackageApp('记账', '<p>now</p>'),
          },
          restorePoint: {
            createdAt: 1,
            entry: 'index.html',
            files: { 'index.html': noise },
            appStorage: {},
          },
        },
      ],
    }
    const full = await gzipUserBackup(doc, { maxBytes: null })
    const slim = omitBackupRestorePoints(doc)
    assert.equal(slim.omitted, 1)
    const packed = await packUserBackup(doc, {
      maxBytes: Math.max(200, full.body.length - 50),
    })
    assert.equal(packed.omittedRestorePointCount, 1)
    assert.ok(packed.body.length < full.body.length)
    const parsed = parseUserBackup(await gunzipToText(packed.body))
    assert.equal(parsed.apps[0]?.restorePoint, undefined)
    assert.equal(parsed.apps[0]?.package.app.files['index.html'], '<p>now</p>')
  })

  it('asks to drop storage only after current apps still do not fit', async () => {
    const noise = Buffer.from(
      crypto.getRandomValues(new Uint8Array(8000)),
    ).toString('base64')
    const doc = {
      format: USER_BACKUP_FORMAT,
      version: 2 as const,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [
        {
          package: {
            format: 'sepzok-app' as const,
            version: 1 as const,
            exportedAt: '2026-01-01T00:00:00.000Z',
            app: backupPackageApp('大应用', noise),
          },
        },
      ],
    }
    await assert.rejects(
      () => packUserBackup(doc, { maxBytes: 80 }),
      (err: unknown) => err instanceof UserBackupTooLargeError,
    )
  })

  it('reports per-app and compress progress while packing two apps', async () => {
    const tree = await bootMemoryTreeForTests()
    try {
      const events: UserBackupProgress[] = []
      const a = {
        id: 'app-a',
        name: '日程',
        description: '',
        files: { 'index.html': '<p>a</p>' },
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 2,
        role: 'app' as const,
      }
      const b = {
        ...a,
        id: 'app-b',
        name: '手帐',
        files: { 'index.html': '<p>b</p>' },
      }
      await tree.putApp(a)
      await tree.putApp(b)
      const listed = await tree.listApps()
      const doc = await buildUserBackup(listed, {
        includeWorks: false,
        includeHostSettings: false,
        onProgress: (ev) => events.push(ev),
      })
      assert.deepEqual(
        events.filter((ev) => ev.phase === 'app').map((ev) => ({
          current: ev.current,
          total: ev.total,
          name: ev.name,
        })),
        [
          { current: 1, total: 2, name: listed[0]?.name },
          { current: 2, total: 2, name: listed[1]?.name },
        ],
      )
      assert.ok(events.some((ev) => ev.phase === 'host'))
      const packEvents: UserBackupProgress[] = []
      await packUserBackup(doc, {
        onProgress: (ev) => packEvents.push(ev),
      })
      assert.equal(packEvents[0]?.phase, 'compress')
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('reports omit_restore when previous versions must be dropped', async () => {
    const noise = Buffer.from(
      crypto.getRandomValues(new Uint8Array(6000)),
    ).toString('base64')
    const doc = {
      format: USER_BACKUP_FORMAT,
      version: 2 as const,
      exportedAt: '2026-01-01T00:00:00.000Z',
      apps: [
        {
          package: {
            format: 'sepzok-app' as const,
            version: 1 as const,
            exportedAt: '2026-01-01T00:00:00.000Z',
            app: backupPackageApp('记账', '<p>now</p>'),
          },
          restorePoint: {
            createdAt: 1,
            entry: 'index.html',
            files: { 'index.html': noise },
            appStorage: {},
          },
        },
      ],
    }
    const full = await gzipUserBackup(doc, { maxBytes: null })
    const events: UserBackupProgress[] = []
    await packUserBackup(doc, {
      maxBytes: Math.max(200, full.body.length - 50),
      onProgress: (ev) => events.push(ev),
    })
    assert.ok(events.some((ev) => ev.phase === 'compress'))
    assert.ok(events.some((ev) => ev.phase === 'omit_restore'))
  })

  it('reports restore progress for two apps', async () => {
    const events: UserBackupProgress[] = []
    const result = await restoreUserBackup(
      {
        format: USER_BACKUP_FORMAT,
        version: 2,
        exportedAt: '2026-01-01T00:00:00.000Z',
        apps: [
          {
            package: {
              format: 'sepzok-app',
              version: 1,
              exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('日程', '<!doctype html>'),
            },
            localAppId: 'app-a',
          },
          {
            package: {
              format: 'sepzok-app',
              version: 1,
              exportedAt: '2026-01-01T00:00:00.000Z',
                app: backupPackageApp('手帐', '<!doctype html>'),
            },
            localAppId: 'app-b',
          },
        ],
      },
      {
        async installOrUpdateFromPackage(pkg, opts) {
          return {
            app: {
              id: opts?.preferredId || 'x',
              name: pkg.app.name,
              description: '',
              files: pkg.app.files,
              entry: 'index.html',
              messages: [],
              createdAt: 1,
              updatedAt: 2,
              role: 'app',
            },
            updated: false,
          }
        },
        async clearAppStorage() {},
        async applyAppStorageMutation() {},
        onProgress: (ev) => events.push(ev),
      },
    )
    assert.equal(result.restored, 2)
    assert.deepEqual(
      events.filter((ev) => ev.phase === 'restore_app'),
      [
        { phase: 'restore_app', current: 1, total: 2, name: '日程' },
        { phase: 'restore_app', current: 2, total: 2, name: '手帐' },
      ],
    )
  })

  it('formats backup progress for one app and many apps', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      formatUserBackupProgress({
        phase: 'app',
        current: 1,
        total: 1,
        name: '日程',
      }),
      '正在打包 1/1：日程',
    )
    assert.equal(
      formatUserBackupProgress({
        phase: 'restore_app',
        current: 2,
        total: 8,
        name: '手帐',
      }),
      '正在恢复 2/8：手帐',
    )
    assert.match(formatUserBackupProgress({ phase: 'compress' }), /压缩/)
    assert.match(
      formatUserBackupProgress({ phase: 'upload', bytes: 2 * 1024 * 1024 }),
      /2\.0 MB/,
    )
    setLocaleForTests('en')
    assert.equal(
      formatUserBackupProgress({
        phase: 'app',
        current: 1,
        total: 1,
        name: 'Notes',
      }),
      'Packing 1/1: Notes',
    )
    assert.equal(
      formatUserBackupProgress({
        phase: 'restore_app',
        current: 2,
        total: 8,
        name: 'Journal',
      }),
      'Restoring 2/8: Journal',
    )
    assert.equal(formatBackupSize(512), '512 B')
    assert.equal(formatBackupSize(2048), '2 KB')
    setLocaleForTests('zh-CN')
  })

  it('round-trips object store collections and blobs in backup', async () => {
    mockLocalStorage()
    const { MemoryVfs } = await import('../durableStore/memoryVfs.ts')
    const { DB_SCHEMA_FILE } = await import('../runtime/storeContract.ts')
    const { requireDbSchema } = await import('../durableStore/appObjectStore.ts')
    const vfs = new MemoryVfs()
    installDurableTestVfs(vfs)
    resetDurableRuntime()
    const tree = await bootMemoryTreeForTests()
  const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    const dbSchema = JSON.stringify({
      version: 1,
      collections: {
        notes: {
          fields: {
            title: { type: 'string', required: true },
            cover: { type: 'blobRef' },
          },
        },
      },
    })
    try {
      const app = {
        id: 'store-backup-app',
        name: 'Store backup',
        description: '',
        files: {
          'index.html': '<!doctype html><title>x</title>',
          [DB_SCHEMA_FILE]: dbSchema,
        },
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 2,
        role: 'app' as const,
      }
      await tree.putApp(app)
      const caps = { read: true, write: true, blob: true }
      const put = (await tree.runAppObjectStore(app.id, app.files, 'putBlob', {
        mime: 'image/png',
        dataUrl: tinyPng,
      }, caps)) as { blobId: string }
      await tree.runAppObjectStore(app.id, app.files, 'create', {
        collection: 'notes',
        values: { title: '{ "a": 1 }', cover: put.blobId },
      }, caps)

      const doc = await buildUserBackup([app], {
        includeWorks: false,
        includeHostSettings: false,
      })
      assert.ok(doc.apps[0]?.appDb)
      assert.equal(doc.apps[0]!.appDb!.collections.notes?.length, 1)
      assert.ok(doc.apps[0]!.appDb!.blobs?.[put.blobId])

      const packed=await gzipUserBackup(doc)
      const parsed=parseUserBackup(await gunzipToText(packed.body))
      await tree.vfs.rmrf('apps/'+app.id+'/db')


      await restoreUserBackup(parsed, {
        async installOrUpdateFromPackage() {
          return { app: (await tree.getApp(app.id)) ?? app, updated: true }
        },
        async clearAppStorage() {},
        async applyAppStorageMutation() {},
      })

      requireDbSchema(app.files)
      const listed = (await tree.runAppObjectStore(
        app.id,
        app.files,
        'search',
        { collection: 'notes' },
        caps,
      )) as { total: number; records: { cover?: string }[] }
      assert.equal(listed.total, 1)
      assert.equal(listed.records[0]?.cover, put.blobId)
      assert.equal((listed.records[0] as {title?:string}).title,'{ "a": 1 }')
      const got = (await tree.runAppObjectStore(
        app.id,
        app.files,
        'getBlob',
        { id: put.blobId },
        caps,
      )) as { dataUrl: string }
      assert.match(got.dataUrl, /^data:image\/png;base64,/)
    } finally {
      installDurableTestVfs(null)
      resetDurableRuntime()
    }
  })

  it('does not let host secret reads abort an export', () => {
    const src = readFileSync(new URL('./userBackup.ts', import.meta.url), 'utf8')
    assert.match(src, /function readHostSecretForBackup/)
    assert.match(src, /readHostSecretForBackup\(SETTINGS_SECRET_KEY\)/)
    assert.match(src, /readHostSecretForBackup\(CONNECTIONS_SECRET_KEY\)/)
    assert.doesNotMatch(src, /readHostSecretForBackup\('zaoget\./)
  })
})
