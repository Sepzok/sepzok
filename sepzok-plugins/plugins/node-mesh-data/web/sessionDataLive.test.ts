/** Runs only against an ephemeral service composed from sibling checkouts. */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  executeSessionDataHttp,
  planSessionDataHttp,
  probeSessionDataHealth,
  probeSessionDataService,
} from './sessionDataVerb.ts'

it('performs session CRUD and preserves conditions in a temporary space', async (t) => {
  const root = resolve(import.meta.dirname, '../../../../record-store')
  if (!existsSync(root) && !process.env.SEPZOK_ASSEMBLY_ROOT) {
    return t.skip('Standalone checkout without the optional record-store service')
  }
  const { createTestApp } = await import(pathToFileURL(join(root, 'test/test-app.js')).href)
  const dir = mkdtempSync(join(tmpdir(), 'session-records-'))
  const app = await createTestApp({
    store: 'file',
    storePath: join(dir, 'data'),
    host: '127.0.0.1',
    port: 0,
    modulePaths: [],
    builtinModulesDir: join(root, 'modules'),
  })
  t.after(async () => {
    app.server.close()
    await app.projects.closeAll()
    rmSync(dir, { recursive: true, force: true })
  })
  app.server.listen(0, '127.0.0.1')
  await once(app.server, 'listening')
  const transport: typeof fetch = (input, opts) => {
    const url = new URL(String(input))
    url.hostname = '127.0.0.1'
    url.port = String(app.server.address().port)
    return fetch(url, opts)
  }
  assert.equal(await probeSessionDataHealth(transport), true)
  assert.equal((await probeSessionDataService(transport)).supportsRecordV1, true)
  const space = await app.spaces.create({ title: '验收' })
  await app.projects.install(space.id, 'note')
  const opts = {
    spaceId: space.id,
    callerId: 'test-notes',
    callerName: '临时应用',
    allowWrite: true,
  }
  const run = (verb: string, args = {}) =>
    executeSessionDataHttp(
      planSessionDataHttp(verb, { recordContractVersion: 1, model: 'note.note', ...args }, opts),
      transport,
    )
  assert.equal((await run('ensureIdentity')).ok, true)
  const { body } = await run('create', { values: { name: 'First', active: false } })
  const id = (body.record as { id: string }).id
  assert.ok(body.revision)
  assert.equal((await run('create', { values: { name: 'Second', active: true } })).ok, true)
  assert.equal((await run('search', { domain: { active: false } })).body.total, 1)
  assert.equal(
    (await run('search', { domain: { active: false }, recordContractVersion: undefined })).body
      .total,
    1,
  )
  const read = await run('read', { id })
  assert.equal(read.body.revision, body.revision)
  const saved = await run('write', { id, values: { name: 'Edited' }, ifRevision: body.revision })
  assert.equal(saved.ok, true)
  assert.equal((await run('unlink', { id, ifRevision: body.revision })).status, 409)
  assert.equal((await run('unlink', { id, ifRevision: saved.body.revision })).ok, true)
  assert.equal((await run('read', { id })).status, 404)
})
