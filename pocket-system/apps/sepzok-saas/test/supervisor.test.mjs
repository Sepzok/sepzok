import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import {
  connectionCode,
  createService,
  ensureSpaceService,
  findServiceBySpace,
  listServices,
  slugFromSpace,
  startService,
  stopService,
  validateServiceName,
} from '../lib/supervisor.mjs'

const roots = []

function tempHome() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-saas-sup-'))
  roots.push(dir)
  return dir
}

after(async () => {
  for (const d of roots) {
    try {
      // stop any leftover workers by scanning services.json
      const env = { SEPZOK_SAAS_HOME: d, SEPZOK_DATA_DIR: join(tmpdir(), 'desk-isolate') }
      for (const row of listServices({ env, home: tmpdir() })) {
        try {
          await stopService({ name: row.name, env, home: tmpdir() })
        } catch {
          /* */
        }
      }
    } catch {
      /* */
    }
    rmSync(d, { recursive: true, force: true })
  }
})

describe('sepzok-saas supervisor', () => {
  it('rejects bad names', () => {
    assert.equal(validateServiceName('Bad_Name').ok, false)
    assert.match(validateServiceName('Bad_Name').error, /小写字母/)
    assert.equal(validateServiceName('ok-name-1').ok, true)
  })

  it('create refuses desk sepzok-data home', () => {
    const desk = mkdtempSync(join(tmpdir(), 'desk-data-'))
    roots.push(desk)
    mkdirSync(join(desk, 'services'), { recursive: true })
    const env = { SEPZOK_SAAS_HOME: desk, SEPZOK_DATA_DIR: desk }
    assert.throws(
      () => createService({ name: 'a', httpsOrigin: 'https://a.example', env, home: tmpdir() }),
      /sepzok-data/,
    )
    assert.equal(existsSync(join(desk, 'services.json')), false)
  })

  it('create under dedicated home then start/code/stop; second start reuses pid', async () => {
    const home = tempHome()
    const desk = mkdtempSync(join(tmpdir(), 'desk-other-'))
    roots.push(desk)
    const env = { SEPZOK_SAAS_HOME: home, SEPZOK_DATA_DIR: desk }
    const row = createService({
      name: 'alpha',
      httpsOrigin: 'https://alpha.example',
      env,
      home: tmpdir(),
    })
    assert.ok(row.dataRoot.startsWith(home))
    assert.ok(!row.dataRoot.includes('sepzok-data'))

    const started = await startService({ name: 'alpha', env, home: tmpdir() })
    assert.ok(started.pid)
    assert.ok(started.replicaPort)
    assert.notEqual(started.replicaPort, 8787)
    assert.notEqual(started.controlPort, 8787)

    const v1 = await fetch(`http://127.0.0.1:${started.replicaPort}/v1`)
    assert.equal(v1.ok, true)
    const v1body = await v1.json()
    assert.equal(v1body.protocol, 'open-app')
    assert.notEqual(v1body.capabilities?.owner_bind, true)

    const pair = await fetch(`http://127.0.0.1:${started.replicaPort}/v1/replica/pair-offers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        offer_id: 'off1',
        from_origin: 'https://peer1.example',
        pair_code: '123456',
        display_name: 'p',
        anonymous_id: 'anon_p',
      }),
    })
    assert.equal(pair.status, 201)

    const st = await fetch(`http://127.0.0.1:${started.controlPort}/control/status`)
    assert.equal(st.ok, true)
    const stBody = await st.json()
    assert.equal(stBody.incoming_offers?.length, 1)
    assert.equal(stBody.incoming_offers[0]?.offer_id, 'off1')

    const rejected = await fetch(
      `http://127.0.0.1:${started.controlPort}/control/reject-pair`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ offer_id: 'off1' }),
      },
    )
    assert.equal(rejected.status, 200)
    const st2 = await (
      await fetch(`http://127.0.0.1:${started.controlPort}/control/status`)
    ).json()
    assert.equal(st2.incoming_offers?.length, 0)

    const again = await startService({ name: 'alpha', env, home: tmpdir() })
    assert.equal(again.pid, started.pid)
    assert.equal(again.reused, true)

    const codeOut = await connectionCode({ name: 'alpha', env, home: tmpdir() })
    assert.match(codeOut.code, /^sepzok-device:v1:/)
    assert.ok(!codeOut.code.includes('127.0.0.1'))
    assert.ok(codeOut.code.includes('https://alpha.example'))
    const identity = JSON.parse(
      readFileSync(join(row.dataRoot, 'identity.json'), 'utf8'),
    )
    assert.notEqual(identity.owner_token, 'host-token')
    assert.ok(!codeOut.code.includes(identity.owner_token))

    await stopService({ name: 'alpha', env, home: tmpdir() })
  })

  it('default home create does not write sepzok-data', () => {
    const home = tempHome()
    const desk = mkdtempSync(join(tmpdir(), 'desk-default-'))
    roots.push(desk)
    const env = { SEPZOK_SAAS_HOME: home, SEPZOK_DATA_DIR: desk }
    createService({
      name: 'beta',
      httpsOrigin: 'https://beta.example',
      env,
      home: tmpdir(),
    })
    assert.equal(existsSync(join(desk, 'services')), false)
    assert.equal(existsSync(join(desk, 'services.json')), false)
    assert.ok(existsSync(join(home, 'services.json')))
  })

  it('ensureSpaceService is idempotent and unique per spaceId', () => {
    const home = tempHome()
    const desk = mkdtempSync(join(tmpdir(), 'desk-space-'))
    roots.push(desk)
    const env = { SEPZOK_SAAS_HOME: home, SEPZOK_DATA_DIR: desk }
    const a = ensureSpaceService({
      spaceId: 'space-alpha',
      httpsOrigin: 'https://alpha-space.example',
      title: 'Alpha Lab',
      env,
      home: tmpdir(),
    })
    assert.equal(a.created, true)
    assert.equal(a.spaceId, 'space-alpha')
    assert.equal(a.name, slugFromSpace('space-alpha', 'Alpha Lab'))
    const again = ensureSpaceService({
      spaceId: 'space-alpha',
      httpsOrigin: 'https://alpha-space.example',
      title: 'Alpha Lab',
      env,
      home: tmpdir(),
    })
    assert.equal(again.created, false)
    assert.equal(again.name, a.name)
    const found = findServiceBySpace({
      spaceId: 'space-alpha',
      env,
      home: tmpdir(),
    })
    assert.equal(found?.name, a.name)
    assert.throws(
      () =>
        createService({
          name: 'other',
          httpsOrigin: 'https://other-space.example',
          spaceId: 'space-alpha',
          env,
          home: tmpdir(),
        }),
      /已绑定/,
    )
    const b = ensureSpaceService({
      spaceId: 'space-beta',
      httpsOrigin: 'https://beta-space.example',
      title: 'Alpha Lab',
      env,
      home: tmpdir(),
    })
    assert.equal(b.created, true)
    assert.notEqual(b.name, a.name)
  })

  it('local.sepzok.dev binds LAN and connection code uses wire_origin http', async () => {
    const home = tempHome()
    const desk = mkdtempSync(join(tmpdir(), 'desk-local-'))
    roots.push(desk)
    const env = {
      SEPZOK_SAAS_HOME: home,
      SEPZOK_DATA_DIR: desk,
      SEPZOK_SAAS_ADVERTISE_HOST: '192.168.77.77',
    }
    const row = createService({
      name: 'local-node',
      httpsOrigin: 'https://local-node.local.sepzok.dev',
      env,
      home: tmpdir(),
    })
    const started = await startService({ name: 'local-node', env, home: tmpdir() })
    assert.ok(started.pid)
    const ready = JSON.parse(
      readFileSync(join(row.dataRoot, 'worker-ready.json'), 'utf8'),
    )
    assert.equal(ready.bind_lan, true)
    assert.equal(ready.wire_origin, `http://192.168.77.77:${started.replicaPort}`)

    const codeOut = await connectionCode({
      name: 'local-node',
      env,
      home: tmpdir(),
    })
    assert.match(codeOut.code, /^sepzok-device:v1:/)
    assert.ok(
      codeOut.code.includes(
        `"origin":"http://192.168.77.77:${started.replicaPort}"`,
      ),
    )
    assert.ok(!codeOut.code.includes('local.sepzok.dev'))
    assert.equal(codeOut.origin, `http://192.168.77.77:${started.replicaPort}`)
    await stopService({ name: 'local-node', env, home: tmpdir() })
  })
})
