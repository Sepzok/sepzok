import assert from 'node:assert/strict'
import test from 'node:test'
import {
  FORBIDDEN_PUBLIC_HUB_PORTS,
  HUB_CONSOLES,
  OPS_HUB_PORT_DEFAULT,
  consoleOrigin,
  opsHubOrigin,
  resolveOpsHubPort,
} from './dsh-hub-registry.mjs'

test('ops hub default port is unique public entry', () => {
  assert.equal(OPS_HUB_PORT_DEFAULT, 39180)
  assert.ok(!FORBIDDEN_PUBLIC_HUB_PORTS.includes(OPS_HUB_PORT_DEFAULT))
  for (const p of FORBIDDEN_PUBLIC_HUB_PORTS) {
    assert.notEqual(p, OPS_HUB_PORT_DEFAULT)
  }
})

test('each console has a distinct path prefix under ops', () => {
  const prefixes = HUB_CONSOLES.map((c) => c.prefix)
  assert.equal(new Set(prefixes).size, prefixes.length)
  for (const row of HUB_CONSOLES) {
    assert.match(row.prefix, /^\/[a-z0-9-]+$/)
    assert.equal(consoleOrigin(row.id, 39180), `http://127.0.0.1:39180${row.prefix}`)
  }
})

test('resolveOpsHubPort reads env and ignores empty', () => {
  assert.equal(resolveOpsHubPort(undefined, {}), 39180)
  assert.equal(resolveOpsHubPort(undefined, { DSH_OPS_HUB_PORT: '39181' }), 39181)
  assert.equal(opsHubOrigin(39180), 'http://127.0.0.1:39180')
})
