import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hasDeclaredQuickActions,
  hostBridgeFinishBlockReason,
} from './hostBridgeContract.ts'

it('guides new store apps away from an IndexedDB manifest without gating existing apps', () => {
  const files = {
    'main.js': '// sepzok.store\nindexedDB.open("notes")',
    'db-schema.json': '{"version":1,"models":{"notes":{}}}',
  }
  const declared = [{ connectionId: 'sepzok-store', capabilities: ['store_read'] }]
  const opts = { files, requestedCapabilities: declared }
  for (const startedUsable of [true, undefined]) {
    assert.equal(hostBridgeFinishBlockReason({ ...opts, startedUsable }), null)
  }
  assert.equal(hostBridgeFinishBlockReason({ files, startedUsable: false }), null)
  const reason = hostBridgeFinishBlockReason({ ...opts, startedUsable: false })
  assert.match(reason ?? '', /collections.*sepzok.store.search.*sepzok.store.create.*indexedDB/)
  files['main.js'] = 'window.sepzok.store.search({model:"notes"})'
  assert.match(hostBridgeFinishBlockReason({ files, startedUsable: false }) ?? '', /collections/)
  files['db-schema.json'] = '{"version":1,"collections":{"notes":{"fields":{}}}}'
  assert.equal(hostBridgeFinishBlockReason({ ...opts, startedUsable: false }), null)
})

const consumeJs = `
function hasQuickAction() {
  return sepzok.quickAction && typeof sepzok.quickAction.consume === 'function'
}
async function apply() {
  var pending = await sepzok.quickAction.consume()
  if (pending && pending.id) document.body.textContent = pending.id
}
`

const oneshotNoExtract = `
async function compose() {
  var raw = await sepzok.ai.chat({ messages: [{ role: 'user', content: 'hi' }] })
  return raw.text
}
`

const oneshotWithExtract = `
async function chatOnce(messages) {
  var result = await sepzok.ai.chat({ messages: messages || [] })
  var data = (result && result.result && result.result.data) || (result && result.data) || result
  var content = data && data.choices[0].message.content
  if (typeof content === 'string' && content.trim()) return content.trim()
  throw new Error('empty')
}
`

const streamOnly = `
async function stream() {
  for await (const delta of sepzok.ai.chatStream({ messages: [] })) {
    out.textContent += delta
  }
}
`

describe('hostBridgeFinishBlockReason', () => {
  it('rejects consume without set_meta quickActions', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'main.js': consumeJs },
      quickActions: null,
    })
    assert.match(String(blocked), /light-app-action-provide/)
    assert.match(String(blocked), /quickActions/)
  })

  it('rejects provideActions without set_meta quickActions', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'index.html': '<script src="./main.js"></script>' },
      provideActions: true,
    })
    assert.match(String(blocked), /light-app-action-provide/)
  })

  it('passes consume when meta lists actions', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'main.js': consumeJs },
        quickActions: [{ id: 'compose', label: '按描述编曲' }],
      }),
      null,
    )
  })

  it('does not treat set_meta in a JS comment as declared actions', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: {
        'main.js':
          consumeJs + '\n// set_meta({ quickActions: [{ id: "write", label: "记" }] })\n',
      },
    })
    assert.match(String(blocked), /set_meta/)
  })

  it('rejects oneshot chat that only reads raw.text', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'engine-compose.js': oneshotNoExtract },
    })
    assert.match(String(blocked), /choices\[0\]\.message\.content/)
    assert.match(String(blocked), /ai-chat-oneshot/)
  })

  it('passes oneshot chat that unwraps the OpenAI envelope', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'engine-compose.js': oneshotWithExtract },
        requestedCapabilities: [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }],
      }),
      null,
    )
  })

  it('does not flag chatStream', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'main.js': streamOnly },
        requestedCapabilities: [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }],
      }),
      null,
    )
  })

  it('ignores plan docs that quote consume or chat', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: {
          'plans/1.md':
            'read_platform_example light-app-action-provide; sepzok.quickAction.consume(); sepzok.ai.chat({text})',
          'main.js': 'const n = 1\n',
        },
      }),
      null,
    )
  })

  /** The other app can be absent; app code answers that rejection itself. */
  const absentPeer = `
function onLinkFailed(err) {
  if (err && err.code === 'not_installed') return
  console.warn(err)
}
`
  const invokeJs = `
async function sendToNotes(text) {
  return sepzok.capability.invoke('pkg:notes', 'write', { arguments: { text: text } })
}
${absentPeer}`

  it('rejects declared invokeActions without capability.invoke', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'main.js': 'function save() { localStorage.setItem("k", "v") }\n' },
      invokeActions: [{ connectionId: 'pkg:notes' }],
    })
    assert.match(String(blocked), /capability\.invoke/)
    assert.match(String(blocked), /light-app-action-invoke/)
    assert.match(String(blocked), /set_meta requestedCapabilities 不够/)
  })

  it('rejects requested light-app capabilities without capability.invoke', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'main.js': 'const n = 1\n' },
      requestedCapabilities: [
        { connectionId: 'light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed' },
      ],
    })
    assert.match(String(blocked), /capability\.invoke/)
  })

  it('rejects invoke chips without capability.invoke', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'index.html': '<script src="./main.js"></script>' },
      invokeActionKeys: ['pkg:notes::write'],
    })
    assert.match(String(blocked), /capability\.invoke/)
  })

  it('does not treat capability.invoke in a comment as implementation', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: {
        'main.js':
          '// sepzok.capability.invoke("pkg:notes", "write", {})\n/* sepzok.capability.invoke("pkg:notes") */\nconst n = 1\n',
      },
      invokeActions: [{ connectionId: 'pkg:notes' }],
    })
    assert.match(String(blocked), /capability\.invoke/)
  })

  it('passes invoke with the declared connectionId literal', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'main.js': invokeJs },
        invokeActions: [{ connectionId: 'pkg:notes' }],
      }),
      null,
    )
  })

  it('passes when JS uses one declared id even if meta also lists a light: alias', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'main.js': invokeJs },
        invokeActions: [{ connectionId: 'pkg:notes' }],
        requestedCapabilities: [
          { connectionId: 'light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed', optional: true },
        ],
      }),
      null,
    )
  })

  it('passes invoke that uses listCapabilities instead of a literal id', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: {
          'main.js': `
async function go() {
  var caps = await sepzok.capability.listCapabilities()
  var row = caps[0]
  return sepzok.capability.invoke(row.connectionId, row.name, { arguments: {} })
}
${absentPeer}`,
        },
        invokeActions: [
          { connectionId: 'light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed' },
        ],
      }),
      null,
    )
  })

  it('rejects invoke that names a different connectionId and has no listCapabilities', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: { 'main.js': invokeJs },
      invokeActions: [
        { connectionId: 'light:0df0f7c4-40e5-4394-be34-3b64dd09b6ed' },
      ],
    })
    assert.match(String(blocked), /connectionId/)
    assert.match(String(blocked), /listCapabilities/)
  })

  it('ignores plan docs that quote capability.invoke', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: {
        'plans/1.md': "sepzok.capability.invoke('pkg:notes', 'write')",
        'main.js': 'const n = 1\n',
      },
      invokeActions: [{ connectionId: 'pkg:notes' }],
    })
    assert.match(String(blocked), /capability\.invoke/)
  })

  it('does not flag apps that never declared a light-app invoke', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: { 'main.js': 'const n = 1\n' },
        requestedCapabilities: [{ connectionId: 'sepzok-llm' }],
      }),
      null,
    )
  })

  it('rejects capability.invoke swallowed by an empty catch', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: {
        'main.js': `
function mirror(text) {
  var p = sepzok.capability.invoke('pkg:notes', 'write', { arguments: { text: text } })
  if (p && typeof p.catch === 'function') p.catch(function () {})
}
`,
      },
      invokeActions: [{ connectionId: 'pkg:notes' }],
    })
    assert.match(String(blocked), /空 catch/)
    assert.match(String(blocked), /light-app-action-invoke/)
  })

  it('rejects invoke chained to an empty catch', () => {
    const blocked = hostBridgeFinishBlockReason({
      files: {
        'main.js':
          "sepzok.capability.invoke('pkg:notes', 'write', { arguments: {} }).catch(function () {})",
      },
      invokeActions: [{ connectionId: 'pkg:notes' }],
    })
    assert.match(String(blocked), /空 catch/)
  })

  it('does not treat an empty storage catch as swallowing invoke', () => {
    assert.equal(
      hostBridgeFinishBlockReason({
        files: {
          'main.js': `
try { JSON.parse(raw) } catch (e) {}
sepzok.capability.invoke('pkg:notes', 'write', { arguments: { text: text } })
Promise.resolve().catch(function () {})
${absentPeer}`,
        },
        invokeActions: [{ connectionId: 'pkg:notes' }],
      }),
      null,
    )
  })

  describe('standalone use: the other app may be absent', () => {
    const withoutHandler = `
async function sendToNotes(text) {
  return sepzok.capability.invoke('pkg:notes', 'write', { arguments: { text: text } })
}
`
    it('blocks a pkg:/light: row that is not optional', () => {
      const blocked = hostBridgeFinishBlockReason({
        files: { 'main.js': invokeJs },
        requestedCapabilities: [{ connectionId: 'pkg:notes', capabilities: ['write'] }],
      })
      assert.match(String(blocked), /optional: true/)
      assert.match(String(blocked), /pkg:notes/)
      assert.match(String(blocked), /light-app-action-invoke/)
    })

    it('blocks when only some pkg:/light: rows are optional', () => {
      const blocked = hostBridgeFinishBlockReason({
        files: { 'main.js': invokeJs },
        requestedCapabilities: [
          { connectionId: 'pkg:notes', capabilities: ['write'], optional: true },
          { connectionId: 'pkg:notes', capabilities: ['week-total'] },
        ],
      })
      assert.match(String(blocked), /optional: true/)
    })

    it('blocks app code that never branches on not_installed', () => {
      const blocked = hostBridgeFinishBlockReason({
        files: { 'main.js': withoutHandler },
        requestedCapabilities: [
          { connectionId: 'pkg:notes', capabilities: ['write'], optional: true },
        ],
      })
      assert.match(String(blocked), /not_installed/)
      assert.match(String(blocked), /light-app-action-invoke/)
    })

    it('does not accept not_installed that only appears in a comment', () => {
      const blocked = hostBridgeFinishBlockReason({
        files: { 'main.js': withoutHandler + "\n// err.code === 'not_installed'\n" },
        requestedCapabilities: [
          { connectionId: 'pkg:notes', capabilities: ['write'], optional: true },
        ],
      })
      assert.match(String(blocked), /not_installed/)
    })

    it('passes optional rows with a not_installed branch', () => {
      assert.equal(
        hostBridgeFinishBlockReason({
          files: { 'main.js': invokeJs },
          requestedCapabilities: [
            { connectionId: 'pkg:notes', capabilities: ['write'], optional: true },
          ],
        }),
        null,
      )
    })

    it('English reasons carry the same two requirements', () => {
      const rows = hostBridgeFinishBlockReason({
        files: { 'main.js': invokeJs },
        requestedCapabilities: [{ connectionId: 'pkg:notes', capabilities: ['write'] }],
        locale: 'en',
      })
      assert.match(String(rows), /optional: true/)
      const handler = hostBridgeFinishBlockReason({
        files: { 'main.js': withoutHandler },
        invokeActions: [{ connectionId: 'pkg:notes' }],
        locale: 'en',
      })
      assert.match(String(handler), /not_installed/)
    })
  })

  it('hasDeclaredQuickActions requires id and label', () => {
    assert.equal(hasDeclaredQuickActions(null), false)
    assert.equal(hasDeclaredQuickActions([]), false)
    assert.equal(hasDeclaredQuickActions([{ id: 'a', label: '' }]), false)
    assert.equal(hasDeclaredQuickActions([{ id: 'compose', label: '按描述编曲' }]), true)
  })
  describe('undeclared host capability use (declaration is the only source)', () => {
    const speakJs = 'sepzok.speech.speak("go")\n'

    it('blocks code that calls a host capability the app never declared', () => {
      const blocked = hostBridgeFinishBlockReason({ files: { 'main.js': speakJs } })
      assert.match(String(blocked), /没有声明：sepzok-speech/)
      assert.match(String(blocked), /optional: true/)
    })

    it('blocks when set_meta cleared the list to nothing', () => {
      const blocked = hostBridgeFinishBlockReason({
        files: { 'main.js': speakJs },
        requestedCapabilities: [],
      })
      assert.match(String(blocked), /sepzok-speech/)
    })

    it('passes a declared row, optional or not', () => {
      const row = {
        connectionId: 'sepzok-speech',
        capabilities: ['speech_synthesis'],
      }
      assert.equal(
        hostBridgeFinishBlockReason({
          files: { 'main.js': speakJs },
          requestedCapabilities: [row],
        }),
        null,
      )
      assert.equal(
        hostBridgeFinishBlockReason({
          files: { 'main.js': speakJs },
          requestedCapabilities: [{ ...row, optional: true }],
        }),
        null,
      )
    })

    it('ignores a call that only appears in a comment', () => {
      assert.equal(
        hostBridgeFinishBlockReason({
          files: { 'main.js': '// sepzok.speech.speak("go")\nconst n = 1\n' },
        }),
        null,
      )
    })
  })
})
