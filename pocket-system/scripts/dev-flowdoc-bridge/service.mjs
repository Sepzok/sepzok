#!/usr/bin/env node
/**
 * Start / stop the flowdoc bridge (port 4761) for sv.task.
 * The listener is the bridge child, not the DSH web process.
 */
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const BRIDGE_MAIN = path.resolve(ROOT, '../dsh-flowdoc/lib/bridge-main.js')
const STATE_DIR = path.join(os.homedir(), '.dsh-flowdoc')
const PID_PATH = path.join(STATE_DIR, 'bridge.pid')
const LOG_PATH = path.join(STATE_DIR, 'bridge.log')
const PORT = Number(process.env.DSH_FLOWDOC_BRIDGE_PORT || 4761)
const HEALTH = `http://127.0.0.1:${PORT}/health`

function die(msg) {
  console.error(`[flowdoc-bridge] ${msg}`)
  process.exit(1)
}

async function healthy() {
  try {
    const res = await fetch(HEALTH)
    return res.ok
  } catch {
    return false
  }
}

function listeners() {
  try {
    const out = execFileSync('lsof', ['-t', `-iTCP:${PORT}`, '-sTCP:LISTEN'], {
      encoding: 'utf8',
    })
    return out
      .split('\n')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
  } catch {
    return []
  }
}

async function start() {
  if (await healthy()) {
    console.log(`[flowdoc-bridge] already listening ${HEALTH}`)
    process.exit(0)
  }
  if (!fs.existsSync(BRIDGE_MAIN)) die(`missing ${BRIDGE_MAIN}`)
  fs.mkdirSync(STATE_DIR, { recursive: true })
  const logFd = fs.openSync(LOG_PATH, 'a')
  const child = spawn(process.execPath, [BRIDGE_MAIN], {
    detached: true,
    stdio: ['ignore', logFd, logFd],
    cwd: path.dirname(path.dirname(BRIDGE_MAIN)),
    env: { ...process.env, DSH_FLOWDOC_BRIDGE_PORT: String(PORT) },
  })
  fs.closeSync(logFd)
  if (child.pid) fs.writeFileSync(PID_PATH, String(child.pid))
  child.unref()
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    if (await healthy()) {
      console.log(`[flowdoc-bridge] started pid=${child.pid} ${HEALTH}`)
      process.exit(0)
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  die(`health timeout ${HEALTH}`)
}

function stop() {
  const pids = new Set(listeners())
  try {
    const n = Number(String(fs.readFileSync(PID_PATH, 'utf8')).trim())
    if (Number.isFinite(n) && n > 0) pids.add(n)
  } catch {
    /* no pid file */
  }
  if (pids.size === 0) {
    console.log('[flowdoc-bridge] not running')
    process.exit(0)
  }
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGTERM')
    } catch (err) {
      console.error(`[flowdoc-bridge] stop pid ${pid}: ${err instanceof Error ? err.message : err}`)
    }
  }
  console.log(`[flowdoc-bridge] stopped ${[...pids].join(',')}`)
  process.exit(0)
}

const cmd = process.argv[2]
if (cmd === 'start') void start()
else if (cmd === 'stop') stop()
else die('usage: service.mjs start|stop')
