#!/usr/bin/env node
/**
 * Workspace bridge (38474) is in-process inside DSH web.
 * Start is idempotent when /health is up. Stop POSTs /shutdown and does not kill DSH.
 */
const PORT = Number(process.env.SEPZOK_WORKSPACE_BRIDGE_PORT || 38474)
const HEALTH = `http://127.0.0.1:${PORT}/health`
const SHUTDOWN = `http://127.0.0.1:${PORT}/shutdown`

function die(msg) {
  console.error(`[workspace-bridge] ${msg}`)
  process.exit(1)
}

async function start() {
  try {
    const res = await fetch(HEALTH)
    if (res.ok) {
      console.log(`[workspace-bridge] already listening ${HEALTH}`)
      process.exit(0)
    }
    die(`health HTTP ${res.status}. The desktop plugin listens when DSH web is running.`)
  } catch (err) {
    die(
      `not listening on ${PORT} (${err instanceof Error ? err.message : err}). The desktop plugin listens when DSH web is running.`,
    )
  }
}

async function stop() {
  try {
    const res = await fetch(SHUTDOWN, { method: 'POST' })
    if (!res.ok) die(`shutdown HTTP ${res.status}`)
    console.log('[workspace-bridge] shutdown accepted')
    process.exit(0)
  } catch (err) {
    die(`shutdown failed: ${err instanceof Error ? err.message : err}`)
  }
}

const cmd = process.argv[2]
if (cmd === 'start') void start()
else if (cmd === 'stop') void stop()
else die('usage: service.mjs start|stop')
