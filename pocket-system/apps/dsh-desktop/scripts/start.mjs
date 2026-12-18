#!/usr/bin/env node
/**
 * Start DSH desktop peer surface:
 * - record-store (file store under data root)
 * - Vite host (SEPZOK_DATA_DIR = data root; serves /__sepzok_dsh/* + run iframe)
 * - dsh web with session-view + this plugin
 *
 * Usage:
 *   npm run dev:dsh-desktop
 *   npm run dev:dsh-desktop -- --data /tmp/other-sepzok-data
 *
 * Default data root on macOS is ~/Library/Application Support/sepzok-data
 * (same light-app folder as Sepzok Desktop). No separate :4541 bridge.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveDshDesktopDataRoot, resolveRecordStoreRoot } from '../src/shared/dataRoot.mjs'
import { resolveAppsDir } from '../src/shared/listApps.mjs'
import { DSH_MCP_SERVER_NAME } from '../mcp/core.mjs'
import { installDshMcp } from './install-dsh-mcp.mjs'
import { ensurePocketDataAgentKit } from '../../../scripts/lib/sepzok-data-agent-kit.mjs'
import { productReplicaOwnerEnv } from '../../../scripts/lib/sepzok-replica-owner-env.mjs'
import { adoptLegacySessionStore } from './lib/adopt-legacy-session-store.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const pluginRoot = path.resolve(__dirname, '..')
const repoRoot = path.resolve(pluginRoot, '../..')
const dataPkg = path.resolve(repoRoot, '../record-store')
const viewPkg = path.resolve(repoRoot, '../record-view')

function parseArgs(argv) {
  /** @type {{ data: string | null, skipVite: boolean, skipDsh: boolean }} */
  const out = { data: null, skipVite: false, skipDsh: false }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--data') {
      out.data = argv[i + 1] || null
      i += 1
    } else if (a.startsWith('--data=')) {
      out.data = a.slice('--data='.length) || null
    } else if (a === '--skip-vite') {
      out.skipVite = true
    } else if (a === '--skip-dsh') {
      out.skipDsh = true
    }
  }
  return out
}

function spawnLogged(cwd, command, args, env) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const tag = path.basename(cwd)
  child.stdout.on('data', (c) => process.stdout.write(`[${tag}] ${c}`))
  child.stderr.on('data', (c) => process.stderr.write(`[${tag}] ${c}`))
  return child
}

function waitHttp(url, timeoutMs = 45_000) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const res = await fetch(url, { redirect: 'manual' })
        if (res.status > 0) {
          resolve(res.status)
          return
        }
      } catch {
        /* retry */
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`timeout waiting for ${url}`))
        return
      }
      setTimeout(tick, 250)
    }
    void tick()
  })
}

function newestMtimeMs(dir, names) {
  let newest = 0
  for (const name of names) {
    const p = path.join(dir, name)
    try {
      const st = fs.statSync(p)
      if (st.mtimeMs > newest) newest = st.mtimeMs
    } catch {
      /* missing */
    }
  }
  return newest
}

function walkSourceMtimeMs(dir, acc = { newest: 0 }) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return acc.newest
  }
  for (const ent of entries) {
    if (ent.name === 'node_modules' || ent.name === 'lib' || ent.name === 'dist') {
      continue
    }
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) {
      walkSourceMtimeMs(full, acc)
      continue
    }
    if (!/\.(tsx?|jsx?|css|mjs|cjs)$/.test(ent.name)) continue
    try {
      const st = fs.statSync(full)
      if (st.mtimeMs > acc.newest) acc.newest = st.mtimeMs
    } catch {
      /* ignore */
    }
  }
  return acc.newest
}

/** Skip rebuild when lib outputs are newer than src (warm restart). */
async function ensureBuilt(pkgRoot) {
  const build = path.join(pkgRoot, 'scripts', 'build.mjs')
  if (!fs.existsSync(build)) return
  const outNewest = newestMtimeMs(path.join(pkgRoot, 'lib'), [
    'client.js',
    'index.js',
  ])
  const srcNewest = Math.max(
    walkSourceMtimeMs(path.join(pkgRoot, 'src')),
    newestMtimeMs(pkgRoot, ['package.json', 'cordis.patch.yml']),
  )
  if (outNewest > 0 && outNewest >= srcNewest) {
    console.log(`[dsh-desktop] skip build (fresh) ${path.basename(pkgRoot)}`)
    return
  }
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [build], {
      cwd: pkgRoot,
      stdio: 'inherit',
    })
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`build failed in ${pkgRoot}`)),
    )
  })
}

function listDshPluginsOnce() {
  try {
    const out = spawnSync('dsh', ['plugin', '--profile', 'web', 'list'], {
      encoding: 'utf8',
    })
    if (out.status !== 0) return ''
    return `${out.stdout || ''}\n${out.stderr || ''}`
  } catch {
    return ''
  }
}

function dshPluginAlreadyListed(pkgRoot, listedText) {
  try {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'),
    )
    const id = typeof pkg.name === 'string' ? pkg.name : ''
    if (!id) return false
    return listedText.includes(id) || listedText.includes(pkgRoot)
  } catch {
    return false
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const dataRoot = resolveDshDesktopDataRoot(args.data)
  fs.mkdirSync(dataRoot, { recursive: true })
  fs.mkdirSync(resolveAppsDir(dataRoot), { recursive: true })
  ensurePocketDataAgentKit(dataRoot, { repoRoot })
  console.log(`[dsh-desktop] agent kit seeded at ${dataRoot}`)

  if (!fs.existsSync(path.join(dataPkg, 'package.json'))) {
    throw new Error(`缺少同级 record-store：${dataPkg}`)
  }
  if (!fs.existsSync(path.join(viewPkg, 'package.json'))) {
    throw new Error(`缺少同级 record-view：${viewPkg}`)
  }

  const { resolveHostToolingPluginRoots } = await import(
    './resolve-host-tooling-plugins.mjs'
  )
  const hostToolingPlugins = resolveHostToolingPluginRoots()
  await Promise.all([
    ensureBuilt(viewPkg),
    ensureBuilt(pluginRoot),
    ...hostToolingPlugins.map((pkg) => ensureBuilt(pkg)),
  ])

  const sessionDataDir = resolveRecordStoreRoot(null)
  fs.mkdirSync(path.dirname(sessionDataDir), { recursive: true })
  try {
    const adopted = adoptLegacySessionStore({
      storePath: sessionDataDir,
      log: (msg) => console.log(msg),
    })
    if (adopted.action !== 'skipped') {
      console.log(
        `[dsh-desktop] legacy session-data ${adopted.action} from ${adopted.from}`,
      )
    }
  } catch (err) {
    throw new Error(
      `adopt legacy session-data failed: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
  fs.mkdirSync(sessionDataDir, { recursive: true })

  /** @type {import('node:child_process').ChildProcess[]} */
  const children = []

  const { productSessionModulesCsv } = await import(
    './resolve-product-session-modules.mjs'
  )
  const dataChild = spawnLogged(dataPkg, process.execPath, ['src/index.js'], {
    RECORD_STORE_STORE: 'file',
    RECORD_STORE_PATH: sessionDataDir,
    RECORD_STORE_HOST: '127.0.0.1',
    RECORD_STORE_PORT: process.env.RECORD_STORE_PORT || '4531',
    RECORD_STORE_MODULES: productSessionModulesCsv(),
  })
  children.push(dataChild)
  const dataPort = process.env.RECORD_STORE_PORT || '4531'
  await waitHttp(`http://127.0.0.1:${dataPort}/health`).catch(async () => {
    await waitHttp(`http://127.0.0.1:${dataPort}/`)
  })

  console.log(`[dsh-desktop] data root ${dataRoot}`)
  console.log(`[dsh-desktop] 轻应用列表由本机宿主 /__sepzok_dsh 提供（无需 :4541 桥）`)
  console.log(
    `[dsh-desktop] 常开库用 DSH「服务」(sepzok-saas) + 连接码；不再准备本机 mine 进程`,
  )

  // Portable sv.task: relative cwd under data root (no machine absolute paths).
  await new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, 'ensure-host-task.mjs')], {
      cwd: pluginRoot,
      env: process.env,
      stdio: 'inherit',
    })
    child.on('exit', () => {
      try {
        spawnSync(process.execPath, [path.join(__dirname, 'distinguish-space-titles.mjs')], {
          stdio: 'inherit',
          env: process.env,
        })
      } catch (err) {
        console.warn(
          `[dsh-desktop] distinguish titles：${err instanceof Error ? err.message : err}`,
        )
      }
      resolve()
    })
    child.on('error', (err) => {
      console.warn(`[dsh-desktop] ensure-host-task：${err.message}`)
      resolve()
    })
  })

  if (!args.skipVite) {
    const viteEnv = productReplicaOwnerEnv(dataRoot, process.env)
    const vite = spawnLogged(
      repoRoot,
      'npm',
      ['run', 'dev:oss-x', '--', '--host', '127.0.0.1', '--port', '5173'],
      viteEnv,
    )
    children.push(vite)
    await waitHttp('http://127.0.0.1:5173/__sepzok_dsh/ok').catch((err) => {
      console.warn(`[dsh-desktop] Vite 尚未就绪：${err.message}`)
    })
    await waitHttp('http://127.0.0.1:5173/__sepzok_replica/ok').catch((err) => {
      console.warn(`[dsh-desktop] replica sidecar 尚未就绪：${err.message}`)
    })
  } else {
    console.warn('[dsh-desktop] 已 --skip-vite：轻应用列表与运行页不可用')
  }

  if (!args.skipDsh) {
    let dualPlugins = []
    try {
      const { resolveDualPluginPackageRoots } = await import(
        './resolve-product-session-modules.mjs'
      )
      dualPlugins = resolveDualPluginPackageRoots()
    } catch (err) {
      console.warn(
        `[dsh-desktop] 解析双件插件失败：${err instanceof Error ? err.message : String(err)}`,
      )
    }
    const pluginList = listDshPluginsOnce()
    for (const pkg of [viewPkg, pluginRoot, ...dualPlugins, ...hostToolingPlugins]) {
      if (dshPluginAlreadyListed(pkg, pluginList)) {
        console.log(
          `[dsh-desktop] skip dsh plugin add（已登记）${path.basename(pkg)}`,
        )
        continue
      }
      await new Promise((resolve, reject) => {
        const child = spawn('dsh', ['plugin', '--profile', 'web', 'add', pkg], {
          cwd: pkg,
          stdio: 'inherit',
        })
        child.on('exit', (code) => {
          if (code === 0) resolve()
          else {
            console.warn(
              `[dsh-desktop] dsh plugin add 失败（${pkg}，exit ${code}）；若已安装可忽略`,
            )
            resolve()
          }
        })
        child.on('error', (err) => {
          console.warn(`[dsh-desktop] 无法调用 dsh：${err.message}`)
          reject(err)
        })
      }).catch(() => {
        /* keep going so vite/data still useful without dsh CLI */
      })
    }

    const hostBase =
      process.env.SEPZOK_DSH_HOST_BASE || 'http://127.0.0.1:5173'
    /** @type {string[]} */
    const dshArgs = ['--profile', 'web']
    try {
      const mcp = installDshMcp({ dataRoot, hostBase })
      console.log(
        `[dsh-desktop] MCP serverName=${DSH_MCP_SERVER_NAME} → mcp__${DSH_MCP_SERVER_NAME}__*`,
      )
      if (mcp.profilePatchPath) {
        console.log(`[dsh-desktop] MCP profile ${mcp.profilePatchPath}`)
      } else {
        dshArgs.push('--patch', mcp.generatedPath)
        console.log(`[dsh-desktop] MCP --patch ${mcp.generatedPath}`)
      }
    } catch (err) {
      const generated =
        err && typeof err === 'object' && 'generatedPath' in err
          ? String(/** @type {{ generatedPath?: string }} */ (err).generatedPath || '')
          : ''
      console.warn(
        `[dsh-desktop] MCP 写入 profile 失败：${err instanceof Error ? err.message.split('\n')[0] : String(err)}`,
      )
      if (generated && fs.existsSync(generated)) {
        dshArgs.push('--patch', generated)
        console.warn(`[dsh-desktop] 改用 MCP --patch ${generated}`)
      }
    }

    const dsh = spawnLogged(pluginRoot, 'dsh', dshArgs, {
      ...productReplicaOwnerEnv(dataRoot, process.env),
      SEPZOK_DSH_HOST_BASE: hostBase,
    })
    children.push(dsh)
  }

  const shutdown = async () => {
    for (const child of children) {
      try {
        child.kill('SIGTERM')
      } catch {
        /* ignore */
      }
    }
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown())
  process.on('SIGTERM', () => void shutdown())
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
