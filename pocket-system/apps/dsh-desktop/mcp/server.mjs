#!/usr/bin/env node
/**
 * Stdio MCP for DSH web-profile dialogs (dsh-mcp-client).
 *
 *   SEPZOK_DATA_DIR=… SEPZOK_DSH_HOST_BASE=http://127.0.0.1:5173 \
 *     node apps/dsh-desktop/mcp/server.mjs
 *
 * Tools appear as mcp__sepzok-dsh__<name> after install.
 */
import { createInterface } from 'node:readline'
import {
  DSH_MCP_TOOLS,
  callDshMcpTool,
  resolveDshMcpDataRoot,
  resolveDshMcpHostBase,
} from './core.mjs'

let dataRoot
try {
  dataRoot = resolveDshMcpDataRoot(process.env)
} catch (err) {
  process.stderr.write(
    `${err instanceof Error ? err.message : String(err)}\n`,
  )
  process.exit(1)
}

const hostBase = resolveDshMcpHostBase(process.env)

/** @type {NodeJS.WriteStream} */
const out = process.stdout

/**
 * @param {unknown} message
 */
function writeMessage(message) {
  out.write(`${JSON.stringify(message)}\n`)
}

/**
 * @param {unknown} id
 * @param {unknown} result
 */
function replyResult(id, result) {
  writeMessage({ jsonrpc: '2.0', id, result })
}

/**
 * @param {unknown} id
 * @param {number} code
 * @param {string} message
 */
function replyError(id, code, message) {
  writeMessage({
    jsonrpc: '2.0',
    id: id ?? null,
    error: { code, message },
  })
}

/**
 * @param {Record<string, unknown>} msg
 */
async function handle(msg) {
  const method = String(msg.method || '')
  const id = msg.id
  const params =
    msg.params && typeof msg.params === 'object'
      ? /** @type {Record<string, unknown>} */ (msg.params)
      : {}

  if (method === 'initialize') {
    replyResult(id, {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'sepzok-dsh', version: '1.0.0' },
    })
    return
  }
  if (method === 'notifications/initialized' || method === 'initialized') {
    return
  }
  if (method === 'tools/list') {
    replyResult(id, { tools: DSH_MCP_TOOLS })
    return
  }
  if (method === 'tools/call') {
    const name = String(params.name || '')
    const args =
      params.arguments && typeof params.arguments === 'object'
        ? /** @type {Record<string, unknown>} */ (params.arguments)
        : {}
    try {
      const result = await callDshMcpTool(dataRoot, name, args, { hostBase })
      replyResult(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      replyResult(id, {
        content: [{ type: 'text', text: message }],
        isError: true,
      })
    }
    return
  }
  if (method === 'ping') {
    replyResult(id, {})
    return
  }
  if (id !== undefined) {
    replyError(id, -32601, `Method not found: ${method}`)
  }
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const raw = line.trim()
  if (!raw) return
  let msg
  try {
    msg = JSON.parse(raw)
  } catch {
    replyError(null, -32700, 'Parse error')
    return
  }
  void handle(/** @type {Record<string, unknown>} */ (msg))
})
