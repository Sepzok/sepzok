#!/usr/bin/env node
/**
 * Seed pocket-desktop-agent-kit into the macOS native Application Support tree.
 * Same ensurePocketDataAgentKit as Vite — do not reimplement in Swift.
 * Also merges Sepzok into Cursor ~/.cursor/mcp.json so coding agents can call MCP.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensurePocketDataAgentKit } from './lib/sepzok-data-agent-kit.mjs'
import { resolvePocketDataDirForHost } from './lib/sepzok-data-dir.mjs'
import { installSepzokDesktopMcp } from './lib/install-desktop-mcp.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolvePocketDataDirForHost('macos')
const result = ensurePocketDataAgentKit(root, { cwd: REPO, repoRoot: REPO })
console.log(`[sepzok-data] macos kit ${root}`)
console.log(
  `[sepzok-data] create=${result.createApp} verify=${result.verifyApp} agents=${result.agentsMd}`,
)
const mcp = installSepzokDesktopMcp({
  dataRoot: root,
  scriptPath: join(REPO, 'scripts/sepzok-desktop-mcp.mjs'),
})
console.log(`[sepzok-data] cursor mcp ${mcp.mcpJsonPath} server=${mcp.serverId}`)
