#!/usr/bin/env node
/**
 * Sepzok Vite host (5173 + /__sepzok_dsh/*) for Session Views Phone / Desktop.
 * Portable: live next to config.json under the space data dir
 * (`.sepzok-dsh-host/`), or under apps/dsh-desktop/scripts/ in the app repo.
 *
 *   node host-service.mjs start|stop|status
 */
import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.SEPZOK_HOST_PORT || 5173) || 5173
const HOST = process.env.SEPZOK_HOST_BIND || '127.0.0.1'
const HEALTH = `http://${HOST}:${PORT}/__sepzok_dsh/ok`
const PID_DIR = path.join(os.homedir(), '.pocket')
const PID_FILE = path.join(PID_DIR, 'sepzok-dsh-host.pid')
const LOG_FILE = path.join(PID_DIR, 'sepzok-dsh-host.log')
const CONFIG_FILE = path.join(__dirname, 'config.json')
/** Keep in sync with scripts/lib/sepzok-replica-owner-env.mjs (portable copy has no repo import). */
const PRODUCT_REPLICA_PREFS_SUITE = 'sepzok.store.headless.product'

function log(msg) {
  console.log(`[sepzok-host] ${msg}`)
}

/**
 * Inlined from scripts/lib/sepzok-data-dir.mjs — this file is copied under
 * sepzok-data/.sepzok-dsh-host/ and cannot import ../../../scripts.
 * @param {string} root
 */
function assertDataRootShape(root) {
  const resolved = path.resolve(String(root || '').trim())
  if (!resolved || resolved === '.') {
    throw new Error('SEPZOK_DATA_DIR 为空')
  }
  const leaf = path.basename(resolved)
  if (leaf === 'Application Support') {
    throw new Error(
      `SEPZOK_DATA_DIR 不能是 Application Support 容器（收到 ${resolved}）；应为 …/sepzok-data`,
    )
  }
  if (leaf === 'Application' && path.basename(path.dirname(resolved)) === 'Library') {
    throw new Error(
      `SEPZOK_DATA_DIR 像被空格截断（收到 ${resolved}）；应为 …/Application Support/sepzok-data`,
    )
  }
  return resolved
}

/**
 * @param {string} dataRoot
 * @param {NodeJS.ProcessEnv} [base]
 */
function productReplicaOwnerEnv(dataRoot, base = process.env) {
  const root = assertDataRootShape(dataRoot)
  return {
    ...base,
    SEPZOK_DATA_DIR: root,
    SEPZOK_PREFS_SUITE:
      String(base.SEPZOK_PREFS_SUITE || '').trim() || PRODUCT_REPLICA_PREFS_SUITE,
  }
}

function readConfig() {
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8')
    const j = JSON.parse(raw)
    return j && typeof j === 'object' ? j : {}
  } catch {
    return {}
  }
}

/** App repo root (contains package.json with vite). */
function resolveRepoRoot() {
  const fromEnv = String(process.env.SEPZOK_APP_ROOT || '').trim()
  if (fromEnv) return path.resolve(fromEnv)
  const cfg = readConfig()
  if (cfg.repoRoot) return path.resolve(String(cfg.repoRoot))
  // Running from apps/dsh-desktop/scripts/ in a checkout
  return path.resolve(__dirname, '../..')
}

/**
 * Light-app data root (SEPZOK_DATA_DIR for Vite).
 * Portable install (config.json next to this script): config.dataRoot wins so
 * ambient agent-shell SEPZOK_DATA_DIR truncation cannot poison the host.
 */
function resolveDataRoot() {
  const cfg = readConfig()
  const fromCfg =
    cfg.dataRoot != null && String(cfg.dataRoot).trim()
      ? assertDataRootShape(String(cfg.dataRoot).trim())
      : null
  if (fromCfg && fs.existsSync(CONFIG_FILE)) {
    return fromCfg
  }
  for (const key of ['SEPZOK_DATA_DIR', 'ZAOGET_DATA_DIR', 'POCKET_DATA_DIR']) {
    const raw = String(process.env[key] || '').trim()
    if (raw) return assertDataRootShape(raw)
  }
  if (fromCfg) return fromCfg
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'sepzok-data')
  }
  return path.join(os.homedir(), '.sepzok', 'sepzok-data')
}

async function healthy(timeoutMs = 1500) {
  try {
    const res = await fetch(HEALTH, { signal: AbortSignal.timeout(timeoutMs) })
    return res.ok
  } catch {
    return false
  }
}

function listListenPids() {
  try {
    const raw = execFileSync(
      'lsof',
      ['-nP', `-iTCP:${PORT}`, '-sTCP:LISTEN', '-t'],
      { encoding: 'utf8' },
    )
    return raw
      .split(/\s+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0)
  } catch {
    return []
  }
}

function readPidFile() {
  try {
    const n = Number(String(fs.readFileSync(PID_FILE, 'utf8')).trim())
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

function isAlive(pid) {
  if (!pid) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function killPid(pid) {
  if (!pid || !isAlive(pid)) return
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    /* ignore */
  }
}

async function waitHealthy(timeoutMs = 45_000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (await healthy()) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

async function cmdStatus() {
  const ok = await healthy()
  console.log(
    JSON.stringify({
      ok,
      healthUrl: HEALTH,
      listenPids: listListenPids(),
      pidFile: readPidFile(),
      repoRoot: resolveRepoRoot(),
      dataRoot: resolveDataRoot(),
    }),
  )
  process.exit(ok ? 0 : 1)
}

async function cmdStart() {
  if (await healthy()) {
    log(`already running ${HEALTH}`)
    process.exit(0)
  }

  const existingPid = readPidFile()
  if ((existingPid && isAlive(existingPid)) || listListenPids().length > 0) {
    log('process already starting; waiting for health')
    const ok = await waitHealthy()
    if (!ok) {
      log(`health timeout ${HEALTH}`)
      process.exit(1)
    }
    log(`ready ${HEALTH}`)
    process.exit(0)
  }

  const repoRoot = resolveRepoRoot()
  const dataRoot = resolveDataRoot()
  if (!fs.existsSync(path.join(repoRoot, 'package.json'))) {
    log(`repoRoot missing package.json: ${repoRoot}`)
    process.exit(1)
  }
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.mkdirSync(PID_DIR, { recursive: true })

  const out = fs.openSync(LOG_FILE, 'a')
  const child = spawn(
    'npm',
    ['run', 'dev:oss-x', '--', '--host', HOST, '--port', String(PORT)],
    {
      cwd: repoRoot,
      env: productReplicaOwnerEnv(dataRoot, process.env),
      detached: true,
      stdio: ['ignore', out, out],
    },
  )
  if (!child.pid) {
    log('spawn failed: no pid')
    process.exit(1)
  }
  try {
    child.unref()
  } catch {
    /* ignore */
  }
  fs.writeFileSync(PID_FILE, `${child.pid}\n`, 'utf8')
  log(`started pid=${child.pid} repo=${repoRoot} data=${dataRoot} log=${LOG_FILE}`)

  const ok = await waitHealthy()
  if (!ok) {
    log(`health timeout ${HEALTH}`)
    process.exit(1)
  }
  log(`ready ${HEALTH}`)
  process.exit(0)
}

async function cmdStop() {
  const fromFile = readPidFile()
  killPid(fromFile)
  for (const pid of listListenPids()) {
    killPid(pid)
  }
  await new Promise((r) => setTimeout(r, 400))
  for (const pid of listListenPids()) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* ignore */
    }
  }
  try {
    fs.unlinkSync(PID_FILE)
  } catch {
    /* ignore */
  }
  const still = await healthy(800)
  if (still) {
    log(`still reachable after stop: ${HEALTH}`)
    process.exit(1)
  }
  log('stopped')
  process.exit(0)
}

const action = String(process.argv[2] || '').trim()
if (action === 'start') void cmdStart()
else if (action === 'stop') void cmdStop()
else if (action === 'status') void cmdStatus()
else {
  console.error('usage: host-service.mjs start|stop|status')
  process.exit(2)
}
