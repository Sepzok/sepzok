import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, it } from 'node:test'
import {
  DSH_MCP_TOOLS,
  buildDshAppUrl,
  callDshMcpTool,
  getLightAppAtRoot,
  resolveDshMcpDataRoot,
  resolveDshMcpHostBase,
} from '../mcp/core.mjs'
import { readActiveLightApp } from '../../../scripts/lib/sepzok-light-app-develop.mjs'
import {
  buildDshMcpPatchYaml,
  installDshMcp,
  mergeDshMcpPatchText,
} from '../scripts/install-dsh-mcp.mjs'

const dirs = []

afterEach(() => {
  while (dirs.length) {
    const dir = dirs.pop()
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      /* */
    }
  }
})

function tempRoot(prefix = 'dsh-mcp-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

function seedWorkspaceApp(root, id, name) {
  fs.writeFileSync(
    path.join(root, 'workspace.json'),
    JSON.stringify({ applied: 'anonymous' }),
  )
  const appDir = path.join(root, 'workspaces', 'anonymous', 'apps', id)
  fs.mkdirSync(appDir, { recursive: true })
  fs.writeFileSync(
    path.join(appDir, 'meta.json'),
    JSON.stringify({ name, icon: 'note' }),
  )
  return appDir
}

describe('dsh-desktop mcp core', () => {
  it('lists tools expected by the DSH dialog contract', () => {
    const names = DSH_MCP_TOOLS.map((t) => t.name).sort()
    assert.deepEqual(names, [
      'create_app',
      'data_root',
      'get_active_app',
      'get_app',
      'host_status',
      'list_apps',
      'run_url',
      'set_active_app',
      'studio_url',
      'verify_app',
      'version_app',
    ])
  })

  it('requires SEPZOK_DATA_DIR', () => {
    assert.throws(() => resolveDshMcpDataRoot({}), /SEPZOK_DATA_DIR is required/)
  })

  it('lists and gets apps from workspaces tree', async () => {
    const root = tempRoot()
    seedWorkspaceApp(root, 'note-a', '记事本')
    const listed = await callDshMcpTool(root, 'list_apps')
    assert.equal(listed.apps.length, 1)
    assert.equal(listed.apps[0].id, 'note-a')
    assert.equal(listed.apps[0].name, '记事本')
    assert.ok(typeof listed.apps[0].updatedAt === 'number')

    const got = await callDshMcpTool(root, 'get_app', { appId: 'note-a' })
    assert.equal(got.id, 'note-a')
    assert.equal(got.name, '记事本')
    assert.ok(got.path.includes(path.join('workspaces', 'anonymous', 'apps', 'note-a')))
    assert.equal(got.meta.name, '记事本')

    const data = await callDshMcpTool(root, 'data_root')
    assert.equal(data.dataRoot, root)
  })

  it('get_app fails visibly for unknown id', () => {
    const root = tempRoot()
    seedWorkspaceApp(root, 'note-a', '记事本')
    assert.throws(() => getLightAppAtRoot(root, 'missing'), /app not found/)
  })

  it('builds run_url and studio_url against host base', async () => {
    const root = tempRoot()
    fs.mkdirSync(root, { recursive: true })
    const run = await callDshMcpTool(
      root,
      'run_url',
      { appId: 'note-a' },
      { hostBase: 'http://127.0.0.1:5173' },
    )
    const studio = await callDshMcpTool(
      root,
      'studio_url',
      { appId: 'note-a' },
      { hostBase: 'http://127.0.0.1:5173/' },
    )
    assert.equal(run.url, 'http://127.0.0.1:5173/?pocket-dsh-run=note-a')
    assert.equal(studio.url, 'http://127.0.0.1:5173/?pocket-dsh-studio=note-a')
    assert.equal(
      buildDshAppUrl('http://127.0.0.1:5173', 'a b', 'run'),
      'http://127.0.0.1:5173/?pocket-dsh-run=a%20b',
    )
  })

  it('unknown tool fails visibly', async () => {
    const root = tempRoot()
    fs.mkdirSync(root, { recursive: true })
    await assert.rejects(
      () => callDshMcpTool(root, 'not_a_tool'),
      /unknown tool/,
    )
  })

  it('host_status fails when host is down', async () => {
    const root = tempRoot()
    fs.mkdirSync(root, { recursive: true })
    await assert.rejects(
      () =>
        callDshMcpTool(
          root,
          'host_status',
          {},
          { hostBase: 'http://127.0.0.1:1' },
        ),
      /host unreachable|host status/,
    )
  })

  it('host_status succeeds against a live ok endpoint', async () => {
    const root = tempRoot()
    fs.mkdirSync(root, { recursive: true })
    const server = http.createServer((req, res) => {
      if (req.url === '/__sepzok_dsh/ok') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ok: true }))
        return
      }
      res.writeHead(404)
      res.end()
    })
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const { port } = /** @type {import('node:net').AddressInfo} */ (
        server.address()
      )
      const status = await callDshMcpTool(
        root,
        'host_status',
        {},
        { hostBase: `http://127.0.0.1:${port}` },
      )
      assert.equal(status.ok, true)
      assert.equal(status.status, 200)
      assert.deepEqual(status.body, { ok: true })
    } finally {
      server.close()
    }
  })

  it('defaults host base to local Vite', () => {
    assert.equal(resolveDshMcpHostBase({}), 'http://127.0.0.1:5173')
    assert.equal(
      resolveDshMcpHostBase({ SEPZOK_DSH_HOST_BASE: 'http://127.0.0.1:5199/' }),
      'http://127.0.0.1:5199',
    )
  })

  it('set_active_app resolves paths from appId and get_active_app reads them', async () => {
    const root = tempRoot()
    seedWorkspaceApp(root, 'piano-1', '钢琴曲创作')
    const set = await callDshMcpTool(root, 'set_active_app', { appId: 'piano-1' })
    assert.equal(set.active.appId, 'piano-1')
    assert.equal(set.active.name, '钢琴曲创作')
    assert.ok(String(set.active.filesDir).includes(path.join('apps', 'piano-1', 'files')))
    const got = await callDshMcpTool(root, 'get_active_app')
    assert.equal(got.active.appId, 'piano-1')
    assert.equal(readActiveLightApp(root)?.appId, 'piano-1')
  })

  it('verify_app defaults requireTests and fails without tests', async () => {
    const root = tempRoot()
    const { ensurePocketDataAgentKit } = await import(
      '../../../scripts/lib/sepzok-data-agent-kit.mjs'
    )
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
    ensurePocketDataAgentKit(root, { repoRoot })
    const appDir = path.join(root, 'apps', 'bare')
    fs.mkdirSync(path.join(appDir, 'files'), { recursive: true })
    fs.writeFileSync(
      path.join(appDir, 'meta.json'),
      JSON.stringify({
        name: '空壳',
        icon: {
          kind: 'catalog',
          id: 'note',
          color: '#eee',
          background: '#111',
        },
      }),
    )
    fs.writeFileSync(
      path.join(appDir, 'files', 'index.html'),
      '<!doctype html><html><body><main id="app">ok</main></body></html>',
    )
    await assert.rejects(
      () =>
        callDshMcpTool(root, 'verify_app', {
          appId: 'bare',
          only: 'test',
        }),
      (err) => {
        const body = /** @type {Error & { body?: { ok?: boolean, requireTests?: boolean } }} */ (
          err
        ).body
        assert.equal(body?.requireTests, true)
        assert.equal(body?.ok, false)
        return true
      },
    )
  })

  it('version_app list works on an empty versions dir', async () => {
    const root = tempRoot()
    const { ensurePocketDataAgentKit } = await import(
      '../../../scripts/lib/sepzok-data-agent-kit.mjs'
    )
    const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
    ensurePocketDataAgentKit(root, { repoRoot })
    const appDir = path.join(root, 'apps', 'v1')
    fs.mkdirSync(path.join(appDir, 'files'), { recursive: true })
    fs.writeFileSync(path.join(appDir, 'meta.json'), JSON.stringify({ name: '版本甲', icon: 'note' }))
    fs.writeFileSync(path.join(appDir, 'files', 'index.html'), '<!doctype html><title>v</title>')
    const listed = await callDshMcpTool(root, 'version_app', {
      appId: 'v1',
      cmd: 'list',
    })
    assert.equal(listed.ok, true)
    assert.ok(Array.isArray(listed.versions))
  })
})

describe('dsh-desktop mcp install', () => {
  it('merges marked block without wiping other patch rows', () => {
    const root = tempRoot()
    const yaml = buildDshMcpPatchYaml({
      dataRoot: root,
      hostBase: 'http://127.0.0.1:5173',
      serverPath: path.join(root, 'server.mjs'),
      nodePath: '/usr/bin/node',
    })
    const prev = `- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    model: deepseek-flash
`
    const once = mergeDshMcpPatchText(prev, yaml)
    assert.match(once, /agent-default-model/)
    assert.match(once, /mcp-sepzok-dsh/)
    assert.match(once, /serverName: sepzok-dsh/)
    assert.match(
      once,
      /- insert:\n {4}- id: mcp-sepzok-dsh\n/,
      'insert children must be indented under insert (Cordis patch shape)',
    )
    const twice = mergeDshMcpPatchText(once, yaml)
    assert.equal(
      twice.split('id: mcp-sepzok-dsh').length - 1,
      1,
      'install must stay idempotent',
    )
  })

  it('writes generated overlay and profile patch', () => {
    const root = tempRoot()
    const profileDir = path.join(root, 'profiles', 'web')
    fs.mkdirSync(profileDir, { recursive: true })
    const profilePatch = path.join(profileDir, 'cordis.patch.yml')
    fs.writeFileSync(profilePatch, '[]\n')
    const generated = path.join(root, 'generated.patch.yml')
    const serverPath = path.join(root, 'server.mjs')
    fs.writeFileSync(serverPath, '// stub\n')
    const result = installDshMcp({
      dataRoot: root,
      hostBase: 'http://127.0.0.1:5173',
      profilePatchPath: profilePatch,
      generatedPatchPath: generated,
      serverPath,
      nodePath: process.execPath,
    })
    assert.equal(result.mode, 'profile')
    assert.ok(fs.existsSync(generated))
    const body = fs.readFileSync(profilePatch, 'utf8')
    assert.match(body, /sepzok-dsh-mcp begin/)
    assert.match(body, new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  })
})
