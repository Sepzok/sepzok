#!/usr/bin/env node
/**
 * Guard: DSH local hubs that seed Session Views menus must also register sv.task.
 * Space「启动」only runs tasks — menus alone leave loopback pages dead.
 * Hub HTTP servers must default-bind LAN (0.0.0.0) so phones can open advertise host:port.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assemblyRoot = String(process.env.SEPZOK_ASSEMBLY_ROOT || '').trim()
const assemblyPrivate = assemblyRoot ? join(assemblyRoot, 'private') : ''

/**
 * Hub files live in this repo or, for private hubs, in the assembly repo's
 * private/ mirror of scripts/. Returns the absolute path, or null.
 */
function locate(rel) {
  if (existsSync(join(root, rel))) return join(root, rel)
  if (assemblyPrivate && existsSync(join(assemblyPrivate, rel))) return join(assemblyPrivate, rel)
  return null
}

function fail(message) {
  console.error(`\ncheck-dsh-local-hub-tasks: ${message}\n`)
  process.exit(1)
}

function read(rel) {
  const abs = locate(rel)
  if (!abs) fail(`${rel}: missing`)
  return readFileSync(abs, 'utf8')
}

function mustExist(rel, why) {
  if (!locate(rel)) fail(`${rel}: missing (${why})`)
}

function mustMatch(rel, re, label) {
  if (!re.test(read(rel))) fail(`${rel}: missing ${label}`)
}

function mustNotMatch(rel, re, label) {
  if (re.test(read(rel))) fail(`${rel}: forbidden ${label}`)
}

/**
 * Hubs that can write production state stay loopback by default (no phone reach).
 * Each entry must say so in code: resolveHubListenHost(env, '127.0.0.1').
 */
const LOOPBACK_ONLY_HUBS = new Set(['dev-feedback-hub', 'dev-worktree-hub'])

/**
 * Task startCommand array form is spawned without a shell: `$VAR` never expands.
 * Env-dependent starts must be a shell string.
 */
function assertStartCommandExpands(ensureRel) {
  const src = read(ensureRel)
  for (const m of src.matchAll(/startCommand:\s*\[([\s\S]*?)\]/g)) {
    if (/\$[A-Za-z_{]/.test(m[1])) {
      fail(`${ensureRel}: startCommand array contains $VAR (not expanded without a shell); use a shell string`)
    }
  }
}

function assertLoopbackListen(serverRel) {
  mustMatch(
    serverRel,
    /resolveHubListenHost\(\s*process\.env\.[A-Z_]+\s*,\s*['"]127\.0\.0\.1['"]\s*\)/,
    "resolveHubListenHost(env, '127.0.0.1') default bind",
  )
}

function assertLanListen(serverRel) {
  const src = read(serverRel)
  const usesHelper = /resolveHubListenHost\s*\(/.test(src)
  const usesAllInterfaces =
    /listen\s*\(\s*PORT\s*,\s*HOST\s*[,)]/.test(src) &&
    (/HOST\s*=\s*resolveHubListenHost/.test(src) ||
      /HOST\s*=\s*['"]0\.0\.0\.0['"]/.test(src) ||
      /LOCAL_HUB_LISTEN_DEFAULT/.test(src))
  if (!usesHelper && !usesAllInterfaces) {
    fail(
      `${serverRel}: must bind LAN by default (resolveHubListenHost / 0.0.0.0). See docs/LOCAL_HUB_PHONE.md`,
    )
  }
  mustNotMatch(
    serverRel,
    /const\s+HOST\s*=\s*['"]127\.0\.0\.1['"]/,
    "hardcoded const HOST = '127.0.0.1' (use resolveHubListenHost + env opt-out)",
  )
}

function checkOpsGateway() {
  mustExist('scripts/dev-ops-hub/server.mjs', 'ops gateway server')
  mustExist('scripts/dev-ops-hub/ensure-task.mjs', 'single ops sv.task')
  mustExist('scripts/dev-ops-hub/seed-menus.mjs', 'ops menu seed')
  mustMatch(
    'scripts/dev-ops-hub/ensure-task.mjs',
    /OPS_HUB_TASK_ID|dev-ops-hub/,
    'ops task id',
  )
  mustMatch(
    'scripts/dev-channel-nav.mjs',
    /consoleOrigin|opsHubOrigin|resolveOpsHubPort/,
    'channel-nav menu origins use ops gateway',
  )
  mustNotMatch(
    'scripts/dev-channel-nav.mjs',
    /http:\/\/127\.0\.0\.1:\$\{(?:devicePort|pathsPort|worktreePort|pluginArchPort)/,
    'channel-nav must not build menu URLs from legacy per-console ports',
  )
  assertLanListen('scripts/dev-ops-hub/server.mjs')
  mustMatch('scripts/dev-ops-hub/server.mjs', /\/api\/shutdown/, 'ops POST /api/shutdown')
  mustMatch('scripts/dev-ops-hub/ensure-task.mjs', /menuIds/, 'ops menuIds')
  assertStartCommandExpands('scripts/dev-ops-hub/ensure-task.mjs')
}

function main(community) {
  mustExist(
    'scripts/lib/local-hub-bind.mjs',
    'shared LAN listen helper for local hubs',
  )
  mustExist(
    'scripts/lib/dsh-hub-registry.mjs',
    'single ops gateway registry (one public port)',
  )
  mustMatch(
    'scripts/lib/dsh-hub-registry.mjs',
    /OPS_HUB_PORT_DEFAULT\s*=\s*39180/,
    'OPS_HUB_PORT_DEFAULT = 39180',
  )
  if (!community || locate('scripts/dev-ops-hub/server.mjs')) checkOpsGateway()

  /** @type {Set<string>} */
  const hubSet = new Set()
  for (const base of [join(root, 'scripts'), assemblyPrivate ? join(assemblyPrivate, 'scripts') : '']) {
    if (!base || !existsSync(base)) continue
    for (const d of readdirSync(base, { withFileTypes: true })) {
      if (d.isDirectory() && /^dev-.+-hub$/.test(d.name)) hubSet.add(d.name)
    }
  }
  const hubs = [...hubSet].sort()

  if (hubs.length === 0) fail('no scripts/dev-*-hub directories found')
  if (!community && !hubs.includes('dev-ops-hub')) fail('dev-ops-hub missing')

  /** @type {Map<string, string>} port → hub name (legacy child defaults; must stay unique) */
  const defaultPorts = new Map([['39180', 'dev-ops-hub']])

  for (const name of hubs) {
    const seedRel = `scripts/${name}/seed-menus.mjs`
    if (!locate(seedRel)) continue

    const ensureRel = `scripts/${name}/ensure-task.mjs`
    const serverRel = `scripts/${name}/server.mjs`
    mustExist(ensureRel, `${name} seeds menus → must register sv.task`)
    if (!locate(serverRel) && !assemblyRoot) {
      console.log(`check-dsh-local-hub-tasks: ${name} server is private; set SEPZOK_ASSEMBLY_ROOT to check it`)
      continue
    }
    mustExist(serverRel, `${name} hub server`)
    mustMatch(serverRel, /\/api\/shutdown/, 'POST /api/shutdown for stopCommand')
    mustMatch(seedRel, /ensure.*Task|ensure-task/, 'seed menus refreshes sv.task')
    assertStartCommandExpands(ensureRel)
    if (name === 'dev-ops-hub') {
      mustMatch(ensureRel, /\/v1\/tasks/, 'POST/PATCH /v1/tasks registration')
      mustMatch(ensureRel, /healthUrl/, 'healthUrl on task body')
      mustMatch(ensureRel, /stopCommand/, 'stopCommand on task body')
      mustMatch(ensureRel, /menuIds/, 'menuIds so rail/webpage can start without Space Tasks')
      mustMatch(
        ensureRel,
        /retireSupersededHubTasks/,
        'ops ensure must retire legacy per-console tasks',
      )
      assertLanListen(serverRel)
      mustMatch(
        serverRel,
        /server\.listen[\s\S]*bootChildren|listen\([\s\S]*void \(async/,
        'ops gateway must listen before or while booting children',
      )
    } else {
      // Child consoles mount under ops — ensure must hand off, not re-POST legacy.
      mustMatch(ensureRel, /ensureOpsTask|retireSupersededHubTasks/, `${name} retires to ops`)
      mustNotMatch(
        ensureRel,
        /method:\s*['"]POST['"][\s\S]*\/v1\/tasks['"]|POST',\s*'\/v1\/tasks'/,
        `${name} must not create its own public sv.task`,
      )
      if (LOOPBACK_ONLY_HUBS.has(name)) {
        assertLoopbackListen(serverRel)
        mustMatch(serverRel, /DSH_OPS_CHILD/, `${name} must honor ops child (skip own menu seed)`)
      } else {
        assertLanListen(serverRel)
      }
    }

    // Legacy child default ports must stay unique (standalone debug). Public menus use 39180.
    const ensureSrc = read(ensureRel)
    const portHits = [
      ...ensureSrc.matchAll(
        /(?:PORT_DEFAULT|HUB_PORT(?:_DEFAULT)?)\s*=\s*(\d{4,5})/g,
      ),
      ...ensureSrc.matchAll(/127\.0\.0\.1:(\d{4,5})\//g),
    ]
    for (const m of portHits) {
      const port = m[1]
      if (port === '39180' && name !== 'dev-ops-hub') {
        fail(`${name} must not claim public ops port 39180`)
      }
      const prev = defaultPorts.get(port)
      if (prev && prev !== name) {
        fail(`default port ${port} used by both ${prev} and ${name}`)
      }
      defaultPorts.set(port, name)
    }
  }

  // Known private hub defaults (when ensure lives in assembly).
  for (const [port, name] of [
    ['39191', 'dev-feedback-hub'],
    ['39189', 'dev-release-hub'],
    ['39187', 'local-paths-hub'],
  ]) {
    const prev = defaultPorts.get(port)
    if (prev && prev !== name) {
      fail(`default port ${port} used by both ${prev} and ${name}`)
    }
    if (!prev) defaultPorts.set(port, name)
  }

  const localPaths = 'scripts/dev-device-hub/ensure-local-paths-task.mjs'
  if (existsSync(join(root, localPaths))) {
    mustMatch(localPaths, /local-paths-hub/, 'task id local-paths-hub')
    mustMatch(localPaths, /\/v1\/tasks/, 'POST/PATCH /v1/tasks')
    mustMatch(localPaths, /menuIds/, 'menuIds for 本机路径看板 rail start/stop')
  } else {
    console.log('check-dsh-local-hub-tasks: local-paths ensure is out of scope in this tree')
  }

  mustExist(
    'apps/dsh-desktop/scripts/ensure-host-task.mjs',
    'Sepzok vite host space task',
  )

  const selfStarted = [
    {
      port: '4761',
      ensure: 'scripts/dev-flowdoc-bridge/ensure-task.mjs',
      marker: '../dsh-flowdoc/lib/index.js',
    },
    {
      port: '38474',
      ensure: 'scripts/dev-workspace-bridge/ensure-task.mjs',
      marker: 'apps/dsh-desktop/src/host/workspaceBridgeServer.mjs',
    },
  ]
  for (const row of selfStarted) {
    mustExist(row.ensure, `port ${row.port} must be an sv.task`)
    const ensureSrc = read(row.ensure)
    if (!ensureSrc.includes(row.port)) {
      fail(`${row.ensure}: does not mention port ${row.port}`)
    }
    if (!/healthUrl/.test(ensureSrc) || !/stopCommand/.test(ensureSrc) || !/startCommand/.test(ensureSrc)) {
      fail(`${row.ensure}: need startCommand, stopCommand, and healthUrl`)
    }
    if (existsSync(join(root, row.marker)) && !read(row.marker).includes(row.port)) {
      fail(`${row.marker}: expected to listen on ${row.port}`)
    }
    // A marker in a sibling clone (../…) is only checked when that clone exists next to this repo.
    if (!existsSync(join(root, row.marker)) && !row.marker.startsWith('../')) {
      fail(`missing marker for port ${row.port}`)
    }
  }

  console.log('check-dsh-local-hub-tasks: ok')
}

main(process.argv.includes('--community'))
