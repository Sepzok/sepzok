#!/usr/bin/env node
/**
 * Start (or restart) sibling record-store with product modules in catalog.
 *
 * Public data `start-detached` never hardcodes product paths; this product
 * script sets RECORD_STORE_MODULES via resolve-product-session-modules.mjs:
 *   - apps/dsh-desktop/modules/sepzok（必有）
 *   - 同级 dsh-joint-products / dsh-flowdoc（有 module.json 则加入）
 *
 *   node apps/dsh-desktop/scripts/start-session-data.mjs
 *   npm --prefix apps/dsh-desktop run start:session-data
 */
import { spawn, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { productSessionModulesCsv } from './resolve-product-session-modules.mjs'
import { resolveRecordStoreRoot } from '../src/shared/dataRoot.mjs'
import { adoptLegacySessionStore } from './lib/adopt-legacy-session-store.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(pluginRoot, '../..')
const dataPkg = path.resolve(repoRoot, '../record-store')
const port = String(process.env.RECORD_STORE_PORT || '4531')
const host = process.env.RECORD_STORE_HOST || '127.0.0.1'
const storePath = resolveRecordStoreRoot(process.env.RECORD_STORE_PATH || null)
const logPath = process.env.RECORD_STORE_LOG || '/tmp/record-store.log'
const pidPath = process.env.RECORD_STORE_PID || '/tmp/record-store.pid'

function die(msg) {
  console.error(`[start-session-data] ${msg}`)
  process.exit(1)
}

if (!fs.existsSync(path.join(dataPkg, 'package.json'))) {
  die(`缺少同级 record-store：${dataPkg}`)
}

let modules
try {
  modules = productSessionModulesCsv()
} catch (err) {
  die(err instanceof Error ? err.message : String(err))
}

// Tasks started from DSH inherit this process environment. Hubs that read the private
// assembly checkout (release, device and plugin-architecture hubs) only see it when
// the variable is set here, so say so at start instead of at the first broken hub.
if (process.env.SEPZOK_ASSEMBLY_ROOT) {
  console.log(`[start-session-data] SEPZOK_ASSEMBLY_ROOT=${process.env.SEPZOK_ASSEMBLY_ROOT}`)
} else {
  console.warn(
    '[start-session-data] SEPZOK_ASSEMBLY_ROOT is not set: DSH tasks start without the assembly checkout (commercial channels and plugins are not visible, release and device hubs refuse to start). Export it before running this script.',
  )
}

function listenPids() {
  try {
    const out = execFileSync('lsof', ['-t', `-iTCP:${port}`, '-sTCP:LISTEN'], {
      encoding: 'utf8',
    }).trim()
    return out ? out.split(/\n/).filter(Boolean) : []
  } catch {
    return []
  }
}

function stopExisting() {
  const pids = listenPids()
  for (const pid of pids) {
    try {
      process.kill(Number(pid), 'SIGTERM')
      console.log(`[start-session-data] stopped pid=${pid} on :${port}`)
    } catch (err) {
      console.warn(
        `[start-session-data] kill ${pid}: ${err instanceof Error ? err.message : err}`,
      )
    }
  }
  const deadline = Date.now() + 5000
  while (Date.now() < deadline && listenPids().length) {
    execFileSync(process.execPath, ['-e', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100)'], {
      stdio: 'ignore',
    })
  }
  if (listenPids().length) die(`port ${port} still busy after stop`)
}

stopExisting()

fs.mkdirSync(path.dirname(storePath), { recursive: true })
try {
  const adopted = adoptLegacySessionStore({
    storePath,
    log: (msg) => console.log(msg),
  })
  if (adopted.action !== 'skipped') {
    console.log(
      `[start-session-data] legacy store ${adopted.action} from ${adopted.from}`,
    )
  }
} catch (err) {
  die(
    `adopt legacy store failed: ${err instanceof Error ? err.message : String(err)}`,
  )
}
fs.mkdirSync(path.dirname(logPath), { recursive: true })
const out = fs.openSync(logPath, 'a')
const child = spawn(process.execPath, [path.join(dataPkg, 'src/index.js')], {
  cwd: dataPkg,
  env: {
    ...process.env,
    RECORD_STORE_STORE: 'file',
    RECORD_STORE_PATH: storePath,
    RECORD_STORE_HOST: host,
    RECORD_STORE_PORT: port,
    RECORD_STORE_MODULES: modules,
  },
  detached: true,
  stdio: ['ignore', out, out],
})
child.unref()
fs.writeFileSync(pidPath, `${child.pid}\n`, 'utf8')

const health = `http://${host}:${port}/health`
const readyDeadline = Date.now() + 15000
while (Date.now() < readyDeadline) {
  try {
    const res = await fetch(health)
    if (res.ok) {
      console.log(
        `[start-session-data] pid=${child.pid} ${health} modules=${modules}`,
      )
      try {
        execFileSync(process.execPath, [path.join(__dirname, 'distinguish-space-titles.mjs')], {
          stdio: 'inherit',
          env: process.env,
        })
      } catch (err) {
        console.warn(
          `[start-session-data] distinguish titles: ${err instanceof Error ? err.message : err}`,
        )
      }
      process.exit(0)
    }
  } catch {
    /* retry */
  }
  execFileSync(process.execPath, ['-e', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,100)'], {
    stdio: 'ignore',
  })
}
die(`health timeout ${health}`)
