import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { CloudAccount } from '../cloud/types.ts'
import {
  setCloudSessionToken,
  saveCachedCloudAccount,
} from '../cloud/prefs.ts'
import {
  hostSecretGet,
  hostSecretSet,
  installSecretStoreTestAdapter,
} from '../durableStore/secureKv.ts'
import { DurableTree } from '../durableStore/tree.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'
import { readJson, readText, writeJsonAtomic, writeText } from '../durableStore/vfs.ts'
import { SKIN_STORAGE_KEY } from '../skin.ts'
import { installDurableTestVfs, resetDurableRuntime, wrapWorkspaceVfsForTests } from '../durableStore/runtime.ts'
import { chromePath, snapshotLiveChrome, WORKSPACE_CHROME_KEYS } from './chrome.ts'
import {
  ANONYMOUS_WORKSPACE_ID,
  APPLIED_WORKSPACE_KEY,
  BOUND_CLOUD_KEY,
  cloudWorkspaceId,
  desiredWorkspaceId,
  markBoundCloudWorkspace,
  readAppliedWorkspaceId,
  writeAppliedWorkspaceId,
} from './id.ts'
import {
  adoptAnonymousIfNeeded,
  migrateLegacyRoot,
  workspaceHasWorks,
} from './migrate.ts'
import { PrefixVfs } from './prefixVfs.ts'
import { parkedSecretKey, SETTINGS_SECRET_KEY } from './secrets.ts'
import { applyWorkspaceAfterAccount } from './switch.ts'
import { transferWorkspace } from './transfer.ts'
import {
  voiceChatPath,
  WORKSPACE_VOICE_CHAT_KEYS,
} from './voiceChat.ts'
import { homeSnapshotPath } from './homeSnapshot.ts'
import {
  appendVoiceChatUser,
  blankVoiceChatLive,
  loadVoiceChatMessages,
  resetVoiceChatForTests,
  VOICE_CHAT_STORAGE_KEY,
} from '../voiceChat/store.ts'
import {
  blankHomeSnapshotLive,
  HOME_SNAPSHOT_KEY,
  readHomeSnapshot,
  writeHomeSnapshot,
} from '../homeSnapshot.ts'
import {
  getHomeCustomizeState,
  requestHomeCustomize,
  resetHomeCustomizeForWorkspaceSwitch,
} from '../homeCustomize/session.ts'
import {
  clearStudioSessionsForWorkspaceSwitch,
  listStudioSessions,
  publishStudioSession,
  readStudioSession,
} from '../studio/session.ts'
import {
  clearStudioRunLease,
  readStudioRunLease,
  writeStudioRunLease,
} from '../studioRunLease.ts'
import {
  clearLastOfficialCreateSpend,
  readLastOfficialCreateSpend,
  recordLastOfficialCreateSpend,
} from '../studio/createQuotaRisk.ts'
import {
  clearLibrarySearchRecent,
  pushLibrarySearchRecent,
  readLibrarySearchRecent,
} from '../library/searchRecent.ts'
import {
  isVoiceChatBusy,
  resetVoiceChatTalkForTests,
  setVoiceChatBusyForTests,
} from '../voiceChat/talk.ts'
import {
  clearHostChatPendingSend,
  queueHostChatPendingSend,
  readHostChatPendingSend,
} from '../mobile/hostChatComposerBridge.ts'
import { clearHostChatDraft, readHostChatDraft, setHostChatDraft } from '../mobile/hostChatDraft.ts'
import {
  hasAnyEnabledLightAppGrant,
  listLightAppGrantAudit,
  listLightAppGrants,
  resetLightAppGrantsForTests,
  upsertLightAppGrant,
} from '../capability/lightAppGrants.ts'
import { appIdentityDedupeKey } from '../appsDedupe.ts'
import { slmAppGrantMigrationKey } from '../gateway/migrateSlmAppGrants.ts'
import { userSkinNavTokenMigrationKey } from '../userSkins.ts'

const memory = new Map<string, string>()
const secrets = new Map<string, string>()

function installLs() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: store,
  })
}

function account(id: string): CloudAccount {
  return {
    id,
    email: `${id}@t.test`,
    plan: 'free',
    quotaLimit: 0,
    quotaUsed: 0,
    quotaRemaining: 0,
    hasDiagnosticConsent: false,
    accountStatus: 'active',
  }
}

async function seedApp(root: MemoryVfs, workspaceId: string, appId: string) {
  await writeText(
    root,
    `workspaces/${workspaceId}/apps/${appId}/files/index.html`,
    `<p>${appId}</p>`,
  )
  await writeJsonAtomic(root, `workspaces/${workspaceId}/index.json`, {
    apps: [{ id: appId, name: appId, updatedAt: 1, createdAt: 1, role: 'app' }],
  })
}

afterEach(() => {
  memory.clear()
  secrets.clear()
  installSecretStoreTestAdapter(null)
  installDurableTestVfs(null)
  resetDurableRuntime()
  resetVoiceChatForTests()
  resetVoiceChatTalkForTests()
  clearHostChatDraft()
  clearHostChatPendingSend()
  blankHomeSnapshotLive()
  resetHomeCustomizeForWorkspaceSwitch()
  clearStudioSessionsForWorkspaceSwitch()
  clearStudioRunLease()
  clearLastOfficialCreateSpend()
  clearLibrarySearchRecent()
  resetLightAppGrantsForTests()
})

describe('workspace id', () => {
  it('token without a user id keeps the applied workspace', () => {
    installLs()
    writeAppliedWorkspaceId(ANONYMOUS_WORKSPACE_ID)
    setCloudSessionToken('tok-only')
    assert.equal(desiredWorkspaceId(), ANONYMOUS_WORKSPACE_ID)
    saveCachedCloudAccount(account('user-1'))
    assert.equal(desiredWorkspaceId(), cloudWorkspaceId('user-1'))
  })

  it('e2e mock account keeps the applied workspace (no cloud_e2e-user leaf)', () => {
    installLs()
    writeAppliedWorkspaceId(cloudWorkspaceId('2097437396955459586'))
    setCloudSessionToken('e2e-mock-session')
    saveCachedCloudAccount(account('e2e-user'))
    assert.equal(
      desiredWorkspaceId(),
      cloudWorkspaceId('2097437396955459586'),
    )
    assert.notEqual(desiredWorkspaceId(), cloudWorkspaceId('e2e-user'))
  })

  it('rejects traversal in cloud ids', () => {
    assert.throws(() => cloudWorkspaceId('../x'), /invalid workspace id/)
  })
})

describe('PrefixVfs', () => {
  it('jails two workspaces on one inner store', async () => {
    const inner = new MemoryVfs()
    const anon = new PrefixVfs(inner, 'workspaces/anonymous')
    const cloud = new PrefixVfs(inner, 'workspaces/cloud_a')
    await writeText(anon, 'apps/note/files/index.html', '<p>anon</p>')
    await writeText(cloud, 'apps/note/files/index.html', '<p>cloud</p>')
    assert.equal(await readText(anon, 'apps/note/files/index.html'), '<p>anon</p>')
    assert.equal(await readText(cloud, 'apps/note/files/index.html'), '<p>cloud</p>')
    assert.equal(
      await readText(inner, 'workspaces/anonymous/apps/note/files/index.html'),
      '<p>anon</p>',
    )
  })
})

describe('migrate and adopt', () => {
  it('moves a legacy root into the target workspace', async () => {
    const root = new MemoryVfs()
    await writeText(root, 'apps/old/files/index.html', '<p>old</p>')
    await writeJsonAtomic(root, 'index.json', {
      apps: [{ id: 'old', name: '旧', updatedAt: 1, createdAt: 1, role: 'app' }],
    })
    assert.equal(await migrateLegacyRoot(root, ANONYMOUS_WORKSPACE_ID), true)
    assert.equal(await root.exists('apps'), false)
    assert.equal(
      await readText(root, 'workspaces/anonymous/apps/old/files/index.html'),
      '<p>old</p>',
    )
    assert.equal(await migrateLegacyRoot(root, ANONYMOUS_WORKSPACE_ID), false)
  })

  it('counts extras and chrome as works', async () => {
    const root = new MemoryVfs()
    assert.equal(await workspaceHasWorks(root, ANONYMOUS_WORKSPACE_ID), false)
    await writeText(root, 'workspaces/anonymous/scenes/s1.json', '{}')
    assert.equal(await workspaceHasWorks(root, ANONYMOUS_WORKSPACE_ID), true)
    const other = new MemoryVfs()
    await writeJsonAtomic(other, chromePath(ANONYMOUS_WORKSPACE_ID), {
      [SKIN_STORAGE_KEY]: 'hum',
    })
    assert.equal(await workspaceHasWorks(other, ANONYMOUS_WORKSPACE_ID), true)
  })

  it('first bind adopts anonymous and later accounts do not', async () => {
    installLs()
    const root = new MemoryVfs()
    await seedApp(root, ANONYMOUS_WORKSPACE_ID, 'note-a')
    writeAppliedWorkspaceId(ANONYMOUS_WORKSPACE_ID)
    await transferWorkspace(root, ANONYMOUS_WORKSPACE_ID, cloudWorkspaceId('a'))
    assert.equal(memory.get(BOUND_CLOUD_KEY), '1')
    const meta = await readJson<{ applied: string; boundCloud?: boolean }>(
      root,
      'workspace.json',
    )
    assert.equal(meta?.boundCloud, true)
    assert.equal(meta?.applied, cloudWorkspaceId('a'))
    assert.equal(
      await readText(root, 'workspaces/cloud_a/apps/note-a/files/index.html'),
      '<p>note-a</p>',
    )
    assert.equal(await workspaceHasWorks(root, ANONYMOUS_WORKSPACE_ID), false)
    await writeText(root, 'workspaces/anonymous/apps/note-b/files/index.html', '<p>note-b</p>')
    await writeJsonAtomic(root, 'workspaces/anonymous/index.json', {
      apps: [{ id: 'note-b', name: 'b', updatedAt: 2, createdAt: 2, role: 'app' }],
    })
    await transferWorkspace(root, ANONYMOUS_WORKSPACE_ID, cloudWorkspaceId('b'))
    assert.equal(
      await readText(root, 'workspaces/anonymous/apps/note-b/files/index.html'),
      '<p>note-b</p>',
    )
    assert.equal(await root.exists('workspaces/cloud_b/apps/note-b/files/index.html'), false)
    assert.equal(
      await readText(root, 'workspaces/cloud_a/apps/note-a/files/index.html'),
      '<p>note-a</p>',
    )
  })

  it('does not overwrite an existing cloud workspace on first bind', async () => {
    installLs()
    const root = new MemoryVfs()
    await seedApp(root, ANONYMOUS_WORKSPACE_ID, 'anon-app')
    await seedApp(root, cloudWorkspaceId('a'), 'keep-me')
    writeAppliedWorkspaceId(ANONYMOUS_WORKSPACE_ID)
    const adopted = await adoptAnonymousIfNeeded(root, cloudWorkspaceId('a'))
    assert.equal(adopted, false)
    await transferWorkspace(root, ANONYMOUS_WORKSPACE_ID, cloudWorkspaceId('a'))
    assert.equal(
      await readText(root, 'workspaces/cloud_a/apps/keep-me/files/index.html'),
      '<p>keep-me</p>',
    )
    assert.equal(await root.exists('workspaces/cloud_a/apps/anon-app/files/index.html'), false)
    assert.equal(
      await readText(root, 'workspaces/anonymous/apps/anon-app/files/index.html'),
      '<p>anon-app</p>',
    )
  })
})

describe('chrome and secrets', () => {
  it('parks non-secret chrome and keeps BYOK out of chrome.json', async () => {
    installLs()
    installSecretStoreTestAdapter({
      get: (key) => secrets.get(key) ?? null,
      set: (key, value) => {
        secrets.set(key, value)
      },
      remove: (key) => {
        secrets.delete(key)
      },
    })
    memory.set(SKIN_STORAGE_KEY, 'hum')
    hostSecretSet(SETTINGS_SECRET_KEY, '{"apiKey":"sk-secret"}')
    const root = new MemoryVfs()
    writeAppliedWorkspaceId(ANONYMOUS_WORKSPACE_ID)
    await transferWorkspace(root, ANONYMOUS_WORKSPACE_ID, cloudWorkspaceId('a'))
    const chrome = await readJson<Record<string, string>>(
      root,
      chromePath(cloudWorkspaceId('a')),
    )
    assert.equal(chrome?.[SKIN_STORAGE_KEY], 'hum')
    assert.equal(JSON.stringify(chrome || {}).includes('sk-secret'), false)
    assert.equal(JSON.stringify(chrome || {}).includes(SETTINGS_SECRET_KEY), false)
    assert.equal(
      hostSecretGet(parkedSecretKey(SETTINGS_SECRET_KEY, cloudWorkspaceId('a'))),
      '{"apiKey":"sk-secret"}',
    )
    for (const key of WORKSPACE_CHROME_KEYS) {
      assert.equal(typeof key, 'string')
    }
    assert.equal(snapshotLiveChrome()[SKIN_STORAGE_KEY], 'hum')
  })
})

describe('home voice chat per workspace', () => {
  it('parks account A chat, blanks live during switch, restores on return', async () => {
    installLs()
    markBoundCloudWorkspace()
    const root = new MemoryVfs()
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    appendVoiceChatUser('账号甲的私密话')
    assert.equal(loadVoiceChatMessages().length, 1)

    await transferWorkspace(root, cloudWorkspaceId('a'), cloudWorkspaceId('b'))
    const parkedA = await readJson<Record<string, string>>(
      root,
      voiceChatPath(cloudWorkspaceId('a')),
    )
    assert.match(parkedA?.[VOICE_CHAT_STORAGE_KEY] || '', /账号甲的私密话/)
    assert.equal(loadVoiceChatMessages().length, 0)
    assert.equal(memory.has(VOICE_CHAT_STORAGE_KEY), false)

    appendVoiceChatUser('账号乙的话')
    await transferWorkspace(root, cloudWorkspaceId('b'), cloudWorkspaceId('a'))
    const rows = loadVoiceChatMessages()
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.content, '账号甲的私密话')
    assert.doesNotMatch(JSON.stringify(rows), /账号乙/)
    for (const key of WORKSPACE_VOICE_CHAT_KEYS) {
      assert.equal(typeof key, 'string')
    }
  })

  it('clears draft, pending send, and talk busy on workspace transfer', async () => {
    installLs()
    markBoundCloudWorkspace()
    const root = new MemoryVfs()
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    appendVoiceChatUser('切换前')
    setHostChatDraft('未发送草稿')
    queueHostChatPendingSend({ text: '待发送', images: [] })
    setVoiceChatBusyForTests(true)
    assert.equal(isVoiceChatBusy(), true)
    assert.equal(readHostChatDraft(), '未发送草稿')
    assert.ok(readHostChatPendingSend())

    await transferWorkspace(root, cloudWorkspaceId('a'), cloudWorkspaceId('b'))
    assert.equal(loadVoiceChatMessages().length, 0)
    assert.equal(readHostChatDraft(), '')
    assert.equal(readHostChatPendingSend(), null)
    assert.equal(isVoiceChatBusy(), false)
  })

  it('keeps voice-chat key literals aligned with the store', async () => {
    const { VOICE_CHAT_ARCHIVE_STORAGE_KEY, VOICE_CHAT_CARRY_STORAGE_KEY } =
      await import('../voiceChat/store.ts')
    assert.deepEqual([...WORKSPACE_VOICE_CHAT_KEYS], [
      VOICE_CHAT_STORAGE_KEY,
      VOICE_CHAT_ARCHIVE_STORAGE_KEY,
      VOICE_CHAT_CARRY_STORAGE_KEY,
    ])
  })

  it('does not leave prior account messages in live storage after blank helper', () => {
    installLs()
    appendVoiceChatUser('应被清空')
    blankVoiceChatLive()
    assert.equal(loadVoiceChatMessages().length, 0)
    assert.equal(memory.has(VOICE_CHAT_STORAGE_KEY), false)
  })

  it('parks home snapshot per workspace and blanks live catalog on switch', async () => {
    installLs()
    markBoundCloudWorkspace()
    const root = new MemoryVfs()
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    writeHomeSnapshot([
      {
        id: 'secret-a',
        name: '甲的私密应用',
        description: '',
        files: {},
        entry: 'index.html',
        messages: [],
        createdAt: 1,
        updatedAt: 1,
      },
    ])
    assert.equal(readHomeSnapshot()[0]?.name, '甲的私密应用')

    await transferWorkspace(root, cloudWorkspaceId('a'), cloudWorkspaceId('b'))
    const parked = await readJson<Record<string, string>>(
      root,
      homeSnapshotPath(cloudWorkspaceId('a')),
    )
    assert.match(parked?.[HOME_SNAPSHOT_KEY] || '', /甲的私密应用/)
    assert.equal(readHomeSnapshot().length, 0)

    await transferWorkspace(root, cloudWorkspaceId('b'), cloudWorkspaceId('a'))
    assert.equal(readHomeSnapshot()[0]?.name, '甲的私密应用')
  })

  it('clears customize talk, studio overlay, lease, spend, and search on switch', async () => {
    installLs()
    markBoundCloudWorkspace()
    const root = new MemoryVfs()
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    requestHomeCustomize({ surface: 'home', ask: '整理甲的桌面' })
    assert.equal(getHomeCustomizeState().open, true)
    publishStudioSession('app-a', {
      appId: 'app-a',
      appName: '甲的应用',
      busy: false,
      awaitingUser: true,
      pendingContinue: false,
      hudPhase: null,
      softProgress: 0,
      speech: { kind: 'reply', text: '甲的气泡' },
      speechAsk: null,
      bubbleOpen: true,
      speechMuted: false,
    })
    assert.equal(readStudioSession('app-a')?.appName, '甲的应用')
    writeStudioRunLease({
      appId: 'app-a',
      startedAt: Date.now(),
      lastUserPrompt: '甲的提示词',
    })
    recordLastOfficialCreateSpend(42)
    pushLibrarySearchRecent('甲的搜索词')
    assert.equal(readStudioRunLease()?.lastUserPrompt, '甲的提示词')
    assert.equal(readLastOfficialCreateSpend(), 42)
    assert.ok(readLibrarySearchRecent().includes('甲的搜索词'))

    await transferWorkspace(root, cloudWorkspaceId('a'), cloudWorkspaceId('b'))
    assert.equal(getHomeCustomizeState().lines.length, 0)
    assert.equal(getHomeCustomizeState().open, false)
    assert.equal(readStudioSession('app-a'), null)
    assert.equal(listStudioSessions().length, 0)
    assert.equal(readStudioRunLease(), null)
    assert.equal(readLastOfficialCreateSpend(), null)
    assert.equal(readLibrarySearchRecent().length, 0)
  })
})

describe('light-app grants and migration flags per workspace', () => {
  const grant = (appId: string) => ({
    principal: `app:${appId}`,
    connectionId: 'pkg:/light:camera',
    capabilities: ['capture'],
    enabled: true,
  })

  it('parks grants and audit with the workspace and blanks the next one', async () => {
    installLs()
    markBoundCloudWorkspace()
    const root = new MemoryVfs()
    const a = cloudWorkspaceId('a')
    const b = cloudWorkspaceId('b')
    writeAppliedWorkspaceId(a)
    upsertLightAppGrant(grant('app-a'))
    assert.equal(hasAnyEnabledLightAppGrant('app:app-a', 'pkg:/light:camera'), true)

    await transferWorkspace(root, a, b)
    assert.equal(listLightAppGrants().length, 0)
    assert.equal(listLightAppGrantAudit().length, 0)
    assert.equal(hasAnyEnabledLightAppGrant('app:app-a', 'pkg:/light:camera'), false)
    upsertLightAppGrant(grant('app-b'))

    await transferWorkspace(root, b, a)
    assert.deepEqual(
      listLightAppGrants().map((row) => row.principal),
      ['app:app-a'],
    )
    assert.ok(listLightAppGrantAudit().every((row) => row.principal === 'app:app-a'))

    await transferWorkspace(root, a, b)
    assert.deepEqual(
      listLightAppGrants().map((row) => row.principal),
      ['app:app-b'],
    )
  })

  it('first cloud bind copies grants when the anonymous dir is not adopted', async () => {
    installLs()
    const root = new MemoryVfs()
    const target = cloudWorkspaceId('c')
    await seedApp(root, target, 'already-there')
    upsertLightAppGrant(grant('anon-app'))
    await transferWorkspace(root, ANONYMOUS_WORKSPACE_ID, target)
    assert.deepEqual(
      listLightAppGrants().map((row) => row.principal),
      ['app:anon-app'],
    )
  })

  it('once-flags for workspace data are scoped to the workspace', () => {
    installLs()
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    const a = appIdentityDedupeKey()
    const b = appIdentityDedupeKey(cloudWorkspaceId('b'))
    assert.notEqual(a, b)
    assert.ok(a.endsWith(cloudWorkspaceId('a')))
    assert.notEqual(
      userSkinNavTokenMigrationKey(cloudWorkspaceId('a')),
      userSkinNavTokenMigrationKey(cloudWorkspaceId('b')),
    )
    assert.notEqual(
      slmAppGrantMigrationKey(cloudWorkspaceId('a')),
      slmAppGrantMigrationKey(cloudWorkspaceId('b')),
    )
  })
})

describe('workspace switch', () => {
  it('does not reload when the applied id already matches', async () => {
    installLs()
    const root = new MemoryVfs()
    installDurableTestVfs(root)
    writeAppliedWorkspaceId(cloudWorkspaceId('a'))
    let reloads = 0
    await applyWorkspaceAfterAccount(account('a'), {
      reload: () => {
        reloads += 1
      },
    })
    assert.equal(reloads, 0)
    assert.equal(memory.get(APPLIED_WORKSPACE_KEY), cloudWorkspaceId('a'))
  })

  it('skips e2e mock account so it never binds a cloud leaf', async () => {
    installLs()
    const root = new MemoryVfs()
    installDurableTestVfs(root)
    writeAppliedWorkspaceId(cloudWorkspaceId('real-user'))
    let reloads = 0
    await applyWorkspaceAfterAccount(account('e2e-user'), {
      reload: () => {
        reloads += 1
      },
    })
    assert.equal(reloads, 0)
    assert.equal(memory.get(APPLIED_WORKSPACE_KEY), cloudWorkspaceId('real-user'))
    assert.equal(await root.exists('workspaces/cloud_e2e-user'), false)
  })
})

describe('boot wrap', () => {
  it('migrates a legacy root then jails PrefixVfs before listing apps', async () => {
    installLs()
    const root = new MemoryVfs()
    await writeText(root, 'apps/old/files/index.html', '<p>old</p>')
    await writeJsonAtomic(root, 'index.json', {
      apps: [{ id: 'old', name: '旧', updatedAt: 1, createdAt: 1, role: 'app' }],
    })
    const jailed = await wrapWorkspaceVfsForTests(root)
    assert.equal(await root.exists('apps'), false)
    assert.equal(await readText(jailed, 'apps/old/files/index.html'), '<p>old</p>')
    assert.equal(await root.exists('workspace.json'), true)
    await writeText(jailed, 'apps/new/files/index.html', '<p>new</p>')
    assert.equal(
      await root.exists('workspaces/anonymous/apps/new/files/index.html'),
      true,
    )
    assert.equal(await root.exists('apps/new/files/index.html'), false)
  })
})

describe('clearAllWorks', () => {
  it('drops chrome.json in the current tree', async () => {
    const vfs = new MemoryVfs()
    await writeJsonAtomic(vfs, 'chrome.json', { [SKIN_STORAGE_KEY]: 'hum' })
    const tree = new DurableTree(vfs)
    await tree.clearAllWorks()
    assert.equal(await vfs.exists('chrome.json'), false)
  })
})
