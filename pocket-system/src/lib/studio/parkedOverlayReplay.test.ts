import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  applyBoundParkedOverlayReplay,
  bindParkedOverlayReplayInstaller,
  isParkedOverlayReplayAppId,
  loadParkedOverlayReplay,
  loadParkedOverlayReplays,
  PARKED_OVERLAY_BUSY_APP_ID,
  PARKED_OVERLAY_CONTINUE_APP_ID,
  PARKED_OVERLAY_CONTINUE_B_APP_ID,
  PARKED_OVERLAY_CONTINUE_B_SPEECH,
  PARKED_OVERLAY_CONTINUE_SPEECH,
  PARKED_OVERLAY_EDGE_APP_ID,
  PARKED_OVERLAY_EDGE_APP_NAME,
  publishParkedOverlayReplay,
  publishParkedOverlayReplays,
  readParkedOverlayReplayQuery,
  startParkedOverlayReplayFromQuery,
} from './parkedOverlayReplay.ts'
import {
  listStudioOverlayAppIds,
  readStudioSession,
  readStudioSessionActions,
  resetStudioSessionForTests,
  shouldShowStudioParkedSession,
  studioOverlayStatus,
} from './session.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('parked overlay replay', () => {
  afterEach(() => {
    bindParkedOverlayReplayInstaller(null)
    resetStudioSessionForTests()
  })

  it('builds a multi fixture with one ask lead and no extra Popals', () => {
    const fixtures = loadParkedOverlayReplays('multi')
    assert.equal(fixtures.length, 3)
    assert.equal(
      fixtures.some((row) => row.app.id === PARKED_OVERLAY_EDGE_APP_ID),
      true,
    )
    assert.equal(
      fixtures.some((row) => row.app.id === PARKED_OVERLAY_BUSY_APP_ID),
      true,
    )
    assert.equal(
      fixtures.filter((row) => row.snapshot.awaitingUser).length,
      1,
    )
    assert.equal(
      fixtures.filter((row) => row.snapshot.busy).length,
      1,
    )
    assert.equal(
      fixtures.filter((row) => row.snapshot.pendingContinue).length,
      1,
    )
    assert.equal(
      fixtures.find((row) => row.snapshot.pendingContinue)?.snapshot.bubbleOpen,
      true,
    )
    assert.equal(readParkedOverlayReplayQuery('?pocket-parked-overlay=multi'), 'multi')
  })

  it('builds two continue fixtures and wires dismiss so the next card can close', () => {
    const fixtures = loadParkedOverlayReplays('continues')
    assert.equal(fixtures.length, 2)
    assert.deepEqual(
      fixtures.map((row) => row.app.id),
      [PARKED_OVERLAY_CONTINUE_APP_ID, PARKED_OVERLAY_CONTINUE_B_APP_ID],
    )
    assert.equal(fixtures[0]?.snapshot.speech?.text, PARKED_OVERLAY_CONTINUE_SPEECH)
    assert.equal(fixtures[1]?.snapshot.speech?.text, PARKED_OVERLAY_CONTINUE_B_SPEECH)
    assert.equal(
      fixtures.every((row) => row.snapshot.pendingContinue && row.snapshot.bubbleOpen),
      true,
    )
    assert.equal(readParkedOverlayReplayQuery('?pocket-parked-overlay=continues'), 'continues')
    assert.equal(isParkedOverlayReplayAppId(PARKED_OVERLAY_CONTINUE_APP_ID), true)
    assert.equal(isParkedOverlayReplayAppId(PARKED_OVERLAY_CONTINUE_B_APP_ID), true)
    assert.equal(isParkedOverlayReplayAppId('user-app'), false)
    publishParkedOverlayReplays(fixtures)
    const first = readStudioSessionActions(PARKED_OVERLAY_CONTINUE_APP_ID)
    assert.equal(typeof first?.onContinue, 'function')
    assert.equal(typeof first?.onDismissContinue, 'function')
    first?.onDismissContinue?.()
    assert.equal(
      shouldShowStudioParkedSession(readStudioSession(PARKED_OVERLAY_CONTINUE_APP_ID)),
      false,
    )
    assert.equal(
      shouldShowStudioParkedSession(readStudioSession(PARKED_OVERLAY_CONTINUE_B_APP_ID)),
      true,
    )
    readStudioSessionActions(PARKED_OVERLAY_CONTINUE_B_APP_ID)?.onContinue?.()
    assert.equal(
      shouldShowStudioParkedSession(readStudioSession(PARKED_OVERLAY_CONTINUE_B_APP_ID)),
      false,
    )
  })

  it('builds an ask edge fixture named Quick Key Finder', () => {
    const fixture = loadParkedOverlayReplay('edge')
    assert.equal(fixture.id, 'edge')
    assert.equal(fixture.app.id, PARKED_OVERLAY_EDGE_APP_ID)
    assert.equal(fixture.app.name, PARKED_OVERLAY_EDGE_APP_NAME)
    assert.equal(fixture.snapshot.busy, false)
    assert.equal(fixture.snapshot.awaitingUser, true)
    assert.equal(fixture.snapshot.pendingContinue, false)
    assert.equal(fixture.snapshot.bubbleOpen, true)
    assert.equal(fixture.snapshot.speech?.kind, 'ask')
    assert.equal(studioOverlayStatus(fixture.snapshot), 'ask')
  })

  it('DEV query only starts when enabled and known', () => {
    assert.equal(readParkedOverlayReplayQuery('?pocket-parked-overlay=edge'), 'edge')
    assert.equal(readParkedOverlayReplayQuery('?pocket-parked-overlay=nope'), null)
    assert.equal(
      startParkedOverlayReplayFromQuery({
        dev: false,
        search: '?pocket-parked-overlay=edge',
      }),
      null,
    )
    assert.equal(
      startParkedOverlayReplayFromQuery({
        dev: true,
        search: '?pocket-parked-overlay=nope',
      }),
      null,
    )
    assert.equal(
      startParkedOverlayReplayFromQuery({
        dev: true,
        search: '?pocket-parked-overlay=edge',
      }),
      'edge',
    )
  })

  it('bound installer publishes the ask snapshot', () => {
    resetStudioSessionForTests()
    bindParkedOverlayReplayInstaller(null)
    assert.deepEqual(applyBoundParkedOverlayReplay(), {
      ok: false,
      error: 'unbound',
    })
    bindParkedOverlayReplayInstaller(() => {
      publishParkedOverlayReplay(loadParkedOverlayReplay('edge'))
      return true
    })
    assert.deepEqual(applyBoundParkedOverlayReplay(), { ok: true, id: 'edge' })
    const row = readStudioSession(PARKED_OVERLAY_EDGE_APP_ID)
    assert.equal(row?.appName, PARKED_OVERLAY_EDGE_APP_NAME)
    assert.equal(row?.bubbleOpen, true)
    assert.equal(row?.awaitingUser, true)
    assert.equal(shouldShowStudioParkedSession(row), true)
    readStudioSessionActions(PARKED_OVERLAY_EDGE_APP_ID)?.onDismissAsk?.()
    assert.equal(
      shouldShowStudioParkedSession(readStudioSession(PARKED_OVERLAY_EDGE_APP_ID)),
      false,
    )
    bindParkedOverlayReplayInstaller(null)
    resetStudioSessionForTests()
  })

  it('does not list an idle parked snapshot', () => {
    resetStudioSessionForTests()
    const idle = loadParkedOverlayReplay('edge')
    publishParkedOverlayReplay({
      ...idle,
      snapshot: {
        ...idle.snapshot,
        awaitingUser: false,
        bubbleOpen: false,
        speech: null,
        speechAsk: null,
      },
    })
    assert.deepEqual(
      listStudioOverlayAppIds({
        viewIsStudio: false,
        activeAppId: null,
        sessions: [{ appId: PARKED_OVERLAY_EDGE_APP_ID, parked: true }],
      }),
      [],
    )
    resetStudioSessionForTests()
  })

  it('overlay ids require a parked session row, not only a snapshot', () => {
    resetStudioSessionForTests()
    publishParkedOverlayReplay(loadParkedOverlayReplay('edge'))
    assert.deepEqual(
      listStudioOverlayAppIds({
        viewIsStudio: false,
        activeAppId: null,
        sessions: [],
      }),
      [],
    )
    assert.deepEqual(
      listStudioOverlayAppIds({
        viewIsStudio: false,
        activeAppId: null,
        sessions: [{ appId: PARKED_OVERLAY_EDGE_APP_ID, parked: true }],
      }),
      [PARKED_OVERLAY_EDGE_APP_ID],
    )
    resetStudioSessionForTests()
  })

  it('launcher parks the session row instead of only publishing a snapshot', () => {
    const launcher = readFileSync(join(here, '../../app/useStudioLauncher.ts'), 'utf8')
    assert.match(launcher, /startParkedOverlayReplayFromQuery/)
    assert.match(launcher, /parked:\s*true/)
    assert.match(launcher, /loadParkedOverlayReplays/)
    assert.match(launcher, /publishParkedOverlayReplays/)
    assert.match(launcher, /bindParkedOverlayReplayInstaller/)
    assert.match(
      launcher,
      /import\.meta\.env\.DEV !== true[\s\S]+bindParkedOverlayReplayInstaller/,
    )
    const replay = readFileSync(join(here, 'parkedOverlayReplay.ts'), 'utf8')
    assert.match(replay, /buildEmptyApp/)
    assert.doesNotMatch(replay, /createEmptyApp|putApp/)
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    assert.match(router, /isParkedOverlayReplayAppId\(entry\.app\.id\)/)
  })

  it('is the documented DEV overlay lab', () => {
    const docs = readFileSync(join(here, '../../../docs/WEB_E2E.md'), 'utf8')
    assert.match(docs, /pocket-parked-overlay/)
    assert.match(docs, /正在提问/)
    assert.match(docs, /pocket-parked-overlay=multi/)
    assert.match(docs, /pocket-parked-overlay=continues/)
    assert.match(docs, /parked-overlay-continues/)
    assert.match(docs, /__sepzokHostProbe\.parkedOverlay/)
    const replay = readFileSync(join(here, 'parkedOverlayReplay.ts'), 'utf8')
    assert.match(replay, /PARKED_OVERLAY_REPLAY_IDS/)
    assert.match(replay, /Official DEV overlay lab/)
    assert.match(replay, /onContinue:\s*\(\) => closeParkedOverlayReplay/)
    assert.match(replay, /onDismissContinue:\s*\(\) => closeParkedOverlayReplay/)
    assert.match(replay, /pendingContinue:\s*mute \? cur\.pendingContinue : false/)
  })
})
