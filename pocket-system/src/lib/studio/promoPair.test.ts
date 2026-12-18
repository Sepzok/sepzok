import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { resetLightAppInvokeForTests, setLightAppListApps } from '../capability/lightAppInvoke.ts'
import { hostBridgeFinishBlockReason } from '../agent/hostBridgeContract.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import {
  installProductRemixReplayForApp,
  loadPromoReplayFixture,
  uninstallCreateReplay,
} from './createReplay.ts'
import type { CreateReplayFixture } from './createReplayTypes.ts'
import {
  PROMO_LEDGER_CONNECTION_ID,
  PROMO_LEDGER_REPLAY_ID,
  promoLedgerActionId,
  promoLedgerAnswerId,
} from './promoPair.ts'

const LIST_ID = 'promo-s4-list'
// The China-mainland store build has no voice. Anything that can raise a
// microphone or speech prompt must stay out of every promo recording except the
// rest timer, whose speech switch is its own story.
const SPEECH_RE =
  /sepzok[-.]speech|speech_recognize|speech_synthesis|getUserMedia|SpeechRecognition|speechSynthesis|acceptKeyboard|speech-ime|read_platform_example[^}]*speech-|requestHostPermission\(\s*['"]microphone/
const NO_SPEECH_IDS = ['promo-s2-whack', PROMO_LEDGER_REPLAY_ID, LIST_ID]

afterEach(() => {
  uninstallCreateReplay()
  resetLightAppInvokeForTests()
  setLocaleForTests('zh-CN')
})

function ledgerApp(
  overrides: Partial<PocketApp> & { name?: string; actionId: string; answerId?: string },
): PocketApp {
  const { actionId, answerId, ...rest } = overrides
  return {
    id: 'app-ledger-1',
    name: '记花销',
    quickActions: [{ id: actionId, label: '记一笔' }],
    ports: answerId
      ? [
          {
            id: answerId,
            direction: 'input',
            payloadType: 'data',
            mimeType: 'application/json',
            handler: 'ports/answer.js',
          },
        ]
      : [],
    updatedAt: 10,
    ...rest,
  } as unknown as PocketApp
}

function metaConnections(fixture: CreateReplayFixture): string[] {
  const out: string[] = []
  const visit = (tools: Array<Record<string, unknown>> | undefined) => {
    for (const tool of tools ?? []) {
      if (tool.name !== 'set_meta') continue
      let parsed: unknown = tool.arguments
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed)
        } catch {
          continue
        }
      }
      const args = parsed as { requestedCapabilities?: Array<{ connectionId?: string }> } | null
      for (const row of args?.requestedCapabilities ?? []) {
        if (row.connectionId) out.push(row.connectionId)
      }
    }
  }
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions ?? []) visit(c.tools as never)
  }
  for (const turn of fixture.promo?.turns ?? []) visit(turn.toolCalls as never)
  return out
}

/** Files as the recording leaves them (write_file, then edit_file in order). */
function finalFiles(fixture: CreateReplayFixture): Record<string, string> {
  const files: Record<string, string> = {}
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions ?? []) {
      for (const tool of c.tools ?? []) {
        let parsed: unknown = tool.arguments ?? {}
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed)
          } catch {
            continue
          }
        }
        const args = (parsed && typeof parsed === 'object' ? parsed : {}) as {
          path?: string
          append?: boolean
          old_string?: string
          new_string?: string
        }
        const path = String(args.path || tool.path || '')
        if (!path) continue
        if (tool.name === 'write_file') {
          const body = String(tool.contents ?? tool.content ?? '')
          // A long file is written in chunks: append continues the file.
          files[path] = args.append === true ? (files[path] ?? '') + body : body
        } else if (
          tool.name === 'edit_file' &&
          typeof args.old_string === 'string' &&
          typeof args.new_string === 'string' &&
          (files[path] ?? '').includes(args.old_string)
        ) {
          files[path] = files[path].replace(args.old_string, args.new_string)
        }
      }
    }
  }
  return files
}

function lastRequestedCapabilities(fixture: CreateReplayFixture): CapabilityRequest[] | undefined {
  let caps: CapabilityRequest[] | undefined
  const visit = (tools: Array<Record<string, unknown>> | undefined) => {
    for (const tool of tools ?? []) {
      if (tool.name !== 'set_meta') continue
      let args: unknown = tool.arguments
      if (typeof args === 'string') {
        try {
          args = JSON.parse(args)
        } catch {
          continue
        }
      }
      if (args && typeof args === 'object' && 'requestedCapabilities' in args) {
        caps = (args as { requestedCapabilities?: CapabilityRequest[] }).requestedCapabilities
      }
    }
  }
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions ?? []) visit(c.tools as never)
  }
  return caps
}

/** Every set_meta args object, in order. */
function metaArgs(fixture: CreateReplayFixture): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = []
  const visit = (tools: Array<Record<string, unknown>> | undefined) => {
    for (const tool of tools ?? []) {
      if (tool.name !== 'set_meta') continue
      let parsed: unknown = tool.arguments
      if (typeof parsed === 'string') {
        try {
          parsed = JSON.parse(parsed)
        } catch {
          continue
        }
      }
      if (parsed && typeof parsed === 'object') {
        out.push(parsed as Record<string, unknown>)
      }
    }
  }
  for (const phase of ['layout', 'layoutIterate', 'fill', 'fillIterate'] as const) {
    for (const c of fixture[phase]?.completions ?? []) visit(c.tools as never)
  }
  for (const turn of fixture.promo?.turns ?? []) visit(turn.toolCalls as never)
  return out
}

function writtenSource(fixture: CreateReplayFixture): string {
  return JSON.stringify([fixture.layout, fixture.layoutIterate, fixture.fill, fixture.fillIterate])
}

describe('promo pair: 购物清单 → 记花销', () => {
  it('the recorded 记花销 declares one receiving action and consumes it', async () => {
    const ledger = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    assert.ok(promoLedgerActionId(ledger))
    assert.match(writtenSource(ledger), /quickAction\.consume/)
    assert.deepEqual(metaConnections(ledger), [])
  })

  it('the recorded 记花销 answers a query: a data port with a handler file and a packageKey', async () => {
    const ledger = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    const answerId = promoLedgerAnswerId(ledger)
    const calls = metaArgs(ledger)
    const ports = calls.flatMap((args) => (args.ports as Array<Record<string, unknown>>) ?? [])
    const port = ports.filter((row) => row.id === answerId).at(-1)
    assert.equal(port?.direction, 'input')
    assert.equal(port?.payloadType, 'data')
    assert.equal(port?.mimeType, 'application/json')
    assert.ok(typeof port?.handler === 'string' && port.handler)
    assert.ok(
      calls.some((args) => typeof args.packageKey === 'string' && args.packageKey.trim()),
      'an answering port only registers with a packageKey',
    )
    const files = finalFiles(ledger)
    assert.ok(
      (files[String(port?.handler)] ?? '').includes('handlePort'),
      'the handler file the port names must be written',
    )
  })

  it('the list connects by the package key the recorded 记花销 declares', async () => {
    const ledger = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    const keys = metaArgs(ledger)
      .map((args) => (typeof args.packageKey === 'string' ? args.packageKey.trim() : ''))
      .filter(Boolean)
    assert.equal(PROMO_LEDGER_CONNECTION_ID, `pkg:${keys.at(-1)}`)
  })

  it('the recorded list calls exactly that action on that connection', async () => {
    const ledger = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    const list = await loadPromoReplayFixture(LIST_ID)
    assert.deepEqual([...new Set(metaConnections(list))], [PROMO_LEDGER_CONNECTION_ID])
    const source = writtenSource(list)
    assert.match(source, /capability\.invoke/)
    assert.ok(
      source.includes(promoLedgerActionId(ledger)),
      'the list must invoke the action id the recorded ledger declares',
    )
    assert.ok(
      source.includes(promoLedgerAnswerId(ledger)),
      'the list must ask the answering port id the recorded ledger declares',
    )
    assert.match(source, /\.result/, 'the list must read the answer from the invoke result')
    // One card, one app: the list app keeps its own rows and never builds the ledger.
    assert.doesNotMatch(source, /quickAction\.consume/)
  })

  it('no promo recording except the rest timer can raise a voice prompt', async () => {
    for (const id of NO_SPEECH_IDS) {
      const fixture = await loadPromoReplayFixture(id)
      const hit = SPEECH_RE.exec(JSON.stringify(fixture))
      assert.equal(hit, null, `${id} touches speech: ${hit?.[0]}`)
    }
  })

  it('the host infers no official connection (speech, model, web) for either app', async () => {
    for (const id of [PROMO_LEDGER_REPLAY_ID, LIST_ID]) {
      const fixture = await loadPromoReplayFixture(id)
      const effective = declaredRequestedCapabilities({
        requestedCapabilities: lastRequestedCapabilities(fixture),
        files: finalFiles(fixture),
      } as never)
      // Push and query may each be one requestedCapabilities row on the same connection.
      const ids = [...new Set(effective.map((row) => row.connectionId))]
      assert.deepEqual(
        ids,
        id === LIST_ID ? [PROMO_LEDGER_CONNECTION_ID] : [],
        `${id} would ask the host for ${ids.join(',') || 'nothing'}`,
      )
    }
  })

  it('the guard regex fires on each voice entry point', () => {
    for (const probe of [
      "connectionId:'sepzok-speech'",
      'sepzok.speech.listen()',
      'speech_recognize',
      'navigator.mediaDevices.getUserMedia',
      "set_meta({acceptKeyboard:true})",
      "requestHostPermission('microphone')",
    ]) {
      assert.ok(SPEECH_RE.test(probe), probe)
    }
  })

  it('the list is a complete app without 记花销: every connection row is optional', async () => {
    const list = await loadPromoReplayFixture(LIST_ID)
    const rows = (lastRequestedCapabilities(list) ?? []).filter(
      (row) => row.connectionId === PROMO_LEDGER_CONNECTION_ID,
    )
    assert.ok(rows.length > 0)
    for (const row of rows) {
      assert.equal(row.optional, true, `${row.connectionId} ${row.capabilities.join(',')} must be optional`)
    }
  })

  it('the recorded list passes the finish gate, which requires optional rows and a not_installed branch', async () => {
    const list = await loadPromoReplayFixture(LIST_ID)
    assert.equal(
      hostBridgeFinishBlockReason({
        files: finalFiles(list),
        requestedCapabilities: lastRequestedCapabilities(list),
      }),
      null,
    )
    assert.match(writtenSource(list), /not_installed/)
  })

  it('creates the list without 记花销 installed: no stop, no second ledger app', async () => {
    setLightAppListApps(async () => [])
    const loaded = await loadPromoReplayFixture(LIST_ID)
    const fixture = installProductRemixReplayForApp(loaded, 'list-pair-app', LIST_ID)
    assert.deepEqual([...new Set(metaConnections(fixture))], [PROMO_LEDGER_CONNECTION_ID])
    assert.doesNotMatch(writtenSource(fixture), /quickAction\.consume/)
  })

  it('installs the same recording whichever 记花销 copy is on the device', async () => {
    const recorded = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    setLightAppListApps(async () => [
      ledgerApp({
        id: 'app-ledger-7',
        actionId: promoLedgerActionId(recorded),
        answerId: promoLedgerAnswerId(recorded),
      }),
    ])
    const loadedList = await loadPromoReplayFixture(LIST_ID)
    const fixture = installProductRemixReplayForApp(loadedList, 'list-pair-2', LIST_ID)
    assert.deepEqual([...new Set(metaConnections(fixture))], [PROMO_LEDGER_CONNECTION_ID])
  })

  it('the ledger card itself needs no other app', async () => {
    const loadedLedger = await loadPromoReplayFixture(PROMO_LEDGER_REPLAY_ID)
    const fixture = installProductRemixReplayForApp(
      loadedLedger,
      'ledger-pair-app',
      PROMO_LEDGER_REPLAY_ID,
    )
    assert.deepEqual(metaConnections(fixture), [])
  })
})
