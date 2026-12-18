import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  runMetaGate,
  iconMetaErrors,
  STARTER_APP_ICON,
  CATALOG_APP_ICON_IDS,
} from './sepzok-data-meta-gate.mjs'
import { STARTER_APP_ICON as CREATE_STARTER } from './sepzok-data-app-create.mjs'

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('sepzok-data meta gate', () => {
  it('create-app starter icon matches gate catalog note', () => {
    assert.equal(CREATE_STARTER.id, STARTER_APP_ICON.id)
    assert.ok(CATALOG_APP_ICON_IDS.includes(CREATE_STARTER.id))
  })

  it('CATALOG_APP_ICON_IDS matches public/app-icons/*.svg', () => {
    const disk = readdirSync(join(REPO_ROOT, 'public/app-icons'))
      .filter((name) => name.endsWith('.svg'))
      .map((name) => name.slice(0, -4))
      .sort()
    const gate = [...CATALOG_APP_ICON_IDS].sort()
    assert.deepEqual(gate, disk)
  })

  it('rejects missing or unknown icon', () => {
    assert.ok(iconMetaErrors(undefined).length > 0)
    assert.ok(iconMetaErrors({ kind: 'catalog', id: 'not-real' }).length > 0)
    assert.equal(
      iconMetaErrors({
        kind: 'catalog',
        id: 'music',
        color: '#fff',
        background: '#123456',
      }).length,
      0,
    )
  })

  it('requires consume when quickActions are declared', () => {
    const meta = {
      icon: { kind: 'catalog', id: 'music', color: '#eee', background: '#111' },
      quickActions: [{ id: 'play', label: '播放' }],
    }
    const missing = runMetaGate({ meta, files: { 'main.js': 'console.log(1)\n' } })
    assert.equal(missing.ok, false)
    assert.ok(missing.errors.some((e) => /consume/.test(e)))

    const ok = runMetaGate({
      meta,
      files: {
        'main.js':
          "sepzok.quickAction.consume().then(function (p) { if (p && p.id === 'play') {} })\n",
      },
    })
    assert.equal(ok.ok, true, JSON.stringify(ok))
  })

  it('passes starter icon with no quickActions', () => {
    const r = runMetaGate({
      meta: { icon: { ...STARTER_APP_ICON } },
      files: { 'main.js': 'var x = 1\n' },
    })
    assert.equal(r.ok, true, JSON.stringify(r))
  })

  it('requires capability.invoke when pkg:/light: capabilities are requested', () => {
    const meta = {
      icon: { kind: 'catalog', id: 'note', color: '#111', background: '#eee' },
      requestedCapabilities: [
        {
          connectionId: 'pkg:notes',
          capabilities: ['write'],
          description: '随手记',
        },
      ],
    }
    const missing = runMetaGate({ meta, files: { 'main.js': 'var x = 1\n' } })
    assert.equal(missing.ok, false)
    assert.ok(missing.errors.some((e) => /invoke/.test(e)))

    const hostOnly = runMetaGate({
      meta: {
        icon: meta.icon,
        requestedCapabilities: [
          { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        ],
      },
      files: { 'main.js': 'var x = 1\n' },
    })
    assert.equal(hostOnly.ok, true, JSON.stringify(hostOnly))

    const ok = runMetaGate({
      meta,
      files: {
        'main.js':
          "sepzok.capability.invoke('pkg:notes', 'write', { arguments: {} })\n",
      },
    })
    assert.equal(ok.ok, true, JSON.stringify(ok))
  })
})
