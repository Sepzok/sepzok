import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { ensurePocketDataAgentKit } from './sepzok-data-agent-kit.mjs'
import {
  callDesktopMcpTool,
  createDesktopApp,
  listDesktopApps,
} from './sepzok-desktop-mcp-core.mjs'
import {
  DESKTOP_MCP_SERVER_ID,
  installSepzokDesktopMcp,
  readSepzokDesktopMcpInstalled,
} from './install-desktop-mcp.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '../..')
const dirs = []

afterEach(() => {
  while (dirs.length) {
    const dir = dirs.pop()
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* */
    }
  }
})

function tempRoot() {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-mcp-'))
  dirs.push(dir)
  return dir
}

describe('sepzok desktop mcp', () => {
  it('creates and lists an app through MCP tools', () => {
    const root = tempRoot()
    ensurePocketDataAgentKit(root, { cwd: REPO, repoRoot: REPO })
    const created = callDesktopMcpTool(root, 'sepzok_create_app', {
      name: '测试计时',
    })
    assert.ok(created.id)
    assert.equal(created.name, '测试计时')
    const listed = callDesktopMcpTool(root, 'sepzok_list_apps')
    assert.ok(listed.apps.some((row) => row.id === created.id))
    const dataRoot = callDesktopMcpTool(root, 'sepzok_data_root')
    assert.equal(dataRoot.dataRoot, root)
  })

  it('merges into Cursor mcp.json without wiping other servers', () => {
    const root = tempRoot()
    const mcpJson = join(root, 'mcp.json')
    writeFileSync(
      mcpJson,
      JSON.stringify({
        mcpServers: { other: { command: 'echo', args: ['1'] } },
      }),
    )
    ensurePocketDataAgentKit(root, { cwd: REPO, repoRoot: REPO })
    installSepzokDesktopMcp({
      dataRoot: root,
      mcpJsonPath: mcpJson,
      scriptPath: join(REPO, 'scripts/sepzok-desktop-mcp.mjs'),
    })
    const parsed = JSON.parse(readFileSync(mcpJson, 'utf8'))
    assert.equal(parsed.mcpServers.other.command, 'echo')
    assert.equal(
      parsed.mcpServers[DESKTOP_MCP_SERVER_ID].env.SEPZOK_DATA_DIR,
      root,
    )
    assert.ok(readSepzokDesktopMcpInstalled(mcpJson))
  })

  it('createDesktopApp fails when the kit is missing', () => {
    const root = tempRoot()
    assert.throws(() => createDesktopApp(root, 'x'), /create-app\.mjs missing/)
    assert.deepEqual(listDesktopApps(root), [])
  })
})
