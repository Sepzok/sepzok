import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  HOST_START_FAILED,
  HOST_TASK_ID,
  HOST_TASK_SPACE_ID,
  hostDownError,
  isHostDown,
  startSepzokHost,
} from '../../shared/sepzokHostGate.mjs'

const desktop = join(dirname(fileURLToPath(import.meta.url)), '..')
const pocket = join(desktop, '../..')

describe('sepzok host gate', () => {
  it('marks host-down without a fetch sentence', () => {
    const err = hostDownError()
    assert.equal(isHostDown(err), true)
    assert.equal(isHostDown(new Error('Failed to fetch')), false)
    assert.doesNotMatch(err.message, /Failed to fetch|http:\/\//)
  })

  it('starts only sepzok-vite-host on the light-apps space', async () => {
    const calls = []
    await startSepzokHost({
      dataBase: 'http://127.0.0.1:4531',
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init })
        return { ok: true, json: async () => ({}) }
      },
    })
    assert.equal(calls.length, 1)
    assert.match(calls[0].url, new RegExp(`/v1/tasks/${HOST_TASK_ID}/start$`))
    assert.equal(calls[0].init.headers['x-space-id'], HOST_TASK_SPACE_ID)
  })

  it('does not surface Failed to fetch when start cannot connect', async () => {
    await assert.rejects(
      () =>
        startSepzokHost({
          dataBase: 'http://127.0.0.1:4531',
          fetchImpl: async () => {
            throw new Error('Failed to fetch')
          },
        }),
      (err) => {
        assert.doesNotMatch(err.message, /Failed to fetch/)
        return true
      },
    )
  })

  it('keeps a real task error', async () => {
    await assert.rejects(
      () =>
        startSepzokHost({
          dataBase: 'http://127.0.0.1:4531',
          fetchImpl: async () => ({
            ok: false,
            status: 409,
            json: async () => ({ error: 'task already running' }),
          }),
        }),
      (err) => {
        assert.equal(err.code, HOST_START_FAILED)
        assert.equal(err.message, 'task already running')
        return true
      },
    )
  })

  it('UI start path lives only in the shared gate', () => {
    const gate = readFileSync(join(pocket, 'apps/shared/sepzokHostGate.mjs'), 'utf8')
    assert.match(gate, /\/v1\/tasks\/\$\{HOST_TASK_ID\}\/start/)
    const notice = readFileSync(
      join(desktop, 'src/client/HostDownNotice.tsx'),
      'utf8',
    )
    assert.match(notice, /HostStartPanel/)
    assert.match(notice, /probeSepzokHost/)
    assert.doesNotMatch(notice, /\/v1\/tasks\/|Failed to fetch|error\.hostDown',\s*\{/)
    const api = readFileSync(
      join(pocket, 'apps/dsh-sepzok-saas/src/client/api.ts'),
      'utf8',
    )
    assert.doesNotMatch(api, /随造宿主未就绪|Failed to fetch/)
    assert.match(api, /hostDownError\(/)
    for (const rel of [
      'apps/dsh-sepzok-saas/src/client/SaasView.tsx',
      'apps/dsh-sepzok-saas/src/client/SpaceNodeSection.tsx',
      'apps/dsh-desktop/src/client/SepzokHostSurfaceView.tsx',
      'apps/dsh-desktop/src/client/SepzokAppRunView.tsx',
      'apps/dsh-desktop/src/client/SepzokScopeView.tsx',
    ]) {
      const src = readFileSync(join(pocket, rel), 'utf8')
      assert.match(src, /HostStartPanel/, rel)
      assert.match(src, /isHostDown/, rel)
    }
  })
})
