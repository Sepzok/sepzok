#!/usr/bin/env node
/**
 * Machine-local publish locks keyed by **live region lane** (cn | intl).
 *
 * Contract: same-machine agents may publish CN and intl in parallel.
 * Two tasks must not publish the same lane at once (they would stomp one
 * online environment). Not a distributed lock across hosts.
 *
 * Usage:
 *   node publish-lock.mjs status [--lane cn|intl]
 *   node publish-lock.mjs acquire --lane cn|intl [--holder <label>] [--print-export] [--wait <sec>]
 *   node publish-lock.mjs assert-held --lane cn|intl
 *   node publish-lock.mjs release --lane cn|intl [--token <token>]
 *   node publish-lock.mjs run --lane cn|intl [--holder <label>] [--wait <sec>] -- <cmd…>
 *   node publish-lock.mjs resolve-path
 *   node publish-lock.mjs --self-test
 *
 * Lock dir: ~/.config/sepzok/publish.lock.<lane>/ + meta.json
 * Contended → exit 75. Same SEPZOK_PUBLISH_LOCK_TOKEN_<LANE> → reentrant.
 * SEPZOK_PUBLISH_LOCK_FORCE=1 skips with a loud warning (emergency only).
 */
import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const EXIT_BUSY = 75
export const LANES = /** @type {const} */ (["cn", "intl"])

const LOCK_ROOT = path.join(os.homedir(), ".config", "sepzok")
const LEGACY_LOCK_DIR = path.join(LOCK_ROOT, "publish.lock")

const ENV_FORCE = "SEPZOK_PUBLISH_LOCK_FORCE"

/** @typedef {{ token: string, pid: number, startedAt: string, holder: string, cwd: string, argv: string, lane: string }} LockMeta */

/**
 * @param {string} lane
 * @returns {"cn"|"intl"}
 */
export function normalizeLane(lane) {
  const v = String(lane || "").trim().toLowerCase()
  if (v === "cn" || v === "intl") return v
  console.error(`publish-lock: --lane must be cn or intl (got ${JSON.stringify(lane)})`)
  process.exit(2)
}

function laneUpper(lane) {
  return normalizeLane(lane).toUpperCase()
}

function envTokenKey(lane) {
  return `SEPZOK_PUBLISH_LOCK_TOKEN_${laneUpper(lane)}`
}

function envOwnerKey(lane) {
  return `SEPZOK_PUBLISH_LOCK_OWNER_${laneUpper(lane)}`
}

export function lockPaths(lane) {
  const l = normalizeLane(lane)
  const lockDir = path.join(LOCK_ROOT, `publish.lock.${l}`)
  return { lockDir, metaPath: path.join(lockDir, "meta.json"), lane: l }
}

function nowIso() {
  return new Date().toISOString()
}

function ageSeconds(startedAt) {
  const t = Date.parse(startedAt)
  if (!Number.isFinite(t)) return null
  return Math.max(0, Math.round((Date.now() - t) / 1000))
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** @param {string} lane @returns {LockMeta | null} */
export function readMeta(lane) {
  const { metaPath } = lockPaths(lane)
  try {
    const raw = fs.readFileSync(metaPath, "utf8")
    const meta = JSON.parse(raw)
    if (!meta || typeof meta.token !== "string") return null
    return meta
  } catch {
    return null
  }
}

function writeMeta(lane, meta) {
  const { metaPath } = lockPaths(lane)
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", { mode: 0o600 })
}

function removeLockDir(lane) {
  const { lockDir } = lockPaths(lane)
  try {
    fs.rmSync(lockDir, { recursive: true, force: true })
  } catch {
    /* ignore */
  }
}

/** Drop pre-lane global lock dir if present (v1 → lane locks). */
function clearLegacyGlobalLock() {
  try {
    fs.rmSync(LEGACY_LOCK_DIR, { recursive: true, force: true })
  } catch {
    /* ignore */
  }
}

function busyMessage(lane, meta) {
  const age = ageSeconds(meta.startedAt)
  const agePart = age == null ? "" : `, age=${age}s`
  return (
    `publish lock lane=${lane} held by pid=${meta.pid} holder=${JSON.stringify(meta.holder)}` +
    ` cwd=${JSON.stringify(meta.cwd)} startedAt=${meta.startedAt}${agePart}`
  )
}

function forceSkipRequested() {
  return process.env[ENV_FORCE] === "1"
}

/**
 * @param {{ lane: string, holder?: string, waitSec?: number }} opts
 * @returns {{ reentrant: boolean, token: string, meta: LockMeta, skipped?: boolean, lane: string }}
 */
export function acquire(opts) {
  const lane = normalizeLane(opts.lane)
  clearLegacyGlobalLock()

  if (forceSkipRequested()) {
    console.error(
      "WARNING: SEPZOK_PUBLISH_LOCK_FORCE=1 — skipping publish lock (emergency only; do not use for routine parallel publishes)",
    )
    return {
      reentrant: true,
      token: process.env[envTokenKey(lane)] || "force-skip",
      lane,
      meta: {
        token: "force-skip",
        pid: process.pid,
        startedAt: nowIso(),
        holder: opts.holder || "FORCE",
        cwd: process.cwd(),
        argv: "FORCE",
        lane,
      },
      skipped: true,
    }
  }

  const tokenKey = envTokenKey(lane)
  const envToken = process.env[tokenKey] || ""
  if (envToken) {
    const existing = readMeta(lane)
    if (existing && existing.token === envToken) {
      return { reentrant: true, token: envToken, meta: existing, lane }
    }
    if (existing && pidAlive(existing.pid)) {
      console.error(`PUBLISH_LOCK busy (token mismatch): ${busyMessage(lane, existing)}`)
      process.exit(EXIT_BUSY)
    }
  }

  const holder = String(opts.holder || process.env.SEPZOK_PUBLISH_HOLDER || "publish").slice(0, 200)
  const waitSec = Math.max(0, Number(opts.waitSec) || 0)
  const deadline = Date.now() + waitSec * 1000
  const { lockDir } = lockPaths(lane)

  for (;;) {
    fs.mkdirSync(LOCK_ROOT, { recursive: true, mode: 0o700 })
    try {
      fs.mkdirSync(lockDir, { mode: 0o700 })
    } catch (err) {
      if (err && err.code === "EEXIST") {
        const existing = readMeta(lane)
        if (existing && pidAlive(existing.pid)) {
          if (envToken && existing.token === envToken) {
            return { reentrant: true, token: envToken, meta: existing, lane }
          }
          if (Date.now() < deadline) {
            const sleepMs = Math.min(1000, Math.max(100, deadline - Date.now()))
            spawnSync(process.execPath, ["-e", `Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,${sleepMs})`], {
              stdio: "ignore",
            })
            continue
          }
          console.error(`PUBLISH_LOCK busy: ${busyMessage(lane, existing)}`)
          console.error("Wait for that publish to finish, or status via: node publish-lock.mjs status")
          process.exit(EXIT_BUSY)
        }
        removeLockDir(lane)
        continue
      }
      throw err
    }

    const token = crypto.randomBytes(16).toString("hex")
    /** @type {LockMeta} */
    const meta = {
      token,
      pid: process.pid,
      startedAt: nowIso(),
      holder,
      cwd: process.cwd(),
      argv: process.argv.slice(2).join(" ").slice(0, 300),
      lane,
    }
    writeMeta(lane, meta)
    return { reentrant: false, token, meta, lane }
  }
}

/**
 * @param {{ lane: string, token?: string }} opts
 */
export function release(opts) {
  const lane = normalizeLane(opts.lane)
  const tokenKey = envTokenKey(lane)
  if (forceSkipRequested() && !readMeta(lane)) return { released: false, reason: "force-skip", lane }

  const token = opts.token || process.env[tokenKey] || ""
  const meta = readMeta(lane)
  if (!meta) {
    removeLockDir(lane)
    return { released: false, reason: "no-lock", lane }
  }
  if (token && meta.token !== token) {
    console.error(
      `publish-lock release refused: token mismatch (${busyMessage(lane, meta)})`,
    )
    process.exit(2)
  }
  if (!token && meta.pid !== process.pid && pidAlive(meta.pid)) {
    console.error(`publish-lock release refused: ${busyMessage(lane, meta)}`)
    process.exit(2)
  }
  removeLockDir(lane)
  return { released: true, lane }
}

/** @param {{ lane: string }} opts */
export function assertHeld(opts) {
  const lane = normalizeLane(opts.lane)
  if (forceSkipRequested()) return { ok: true, skipped: true, lane }
  const token = process.env[envTokenKey(lane)] || ""
  if (!token) {
    console.error(`publish-lock assert-held: ${envTokenKey(lane)} is not set`)
    process.exit(2)
  }
  const meta = readMeta(lane)
  if (!meta || meta.token !== token) {
    console.error(`publish-lock assert-held: lane=${lane} lock not held for this token`)
    process.exit(EXIT_BUSY)
  }
  return { ok: true, meta, lane }
}

/** @param {{ lane?: string }} [opts] */
export function status(opts = {}) {
  if (opts.lane) {
    const lane = normalizeLane(opts.lane)
    const meta = readMeta(lane)
    const { lockDir } = lockPaths(lane)
    if (!meta) return { lane, held: false, lockDir }
    const alive = pidAlive(meta.pid)
    return {
      lane,
      held: true,
      alive,
      stale: !alive,
      ageSec: ageSeconds(meta.startedAt),
      lockDir,
      meta,
    }
  }
  return {
    lanes: Object.fromEntries(LANES.map((lane) => [lane, status({ lane })])),
  }
}

/** CloudBase argv that mutates live hosting / functions / Cloud Run (CN lane). */
export function isLivePublishTcbArgv(args) {
  const list = Array.isArray(args) ? args.map(String) : []
  const joined = list.join(" ").toLowerCase()
  if (/\bfn\s+deploy\b/.test(joined)) return true
  if (/\bhosting\s+(deploy|upload)\b/.test(joined)) return true
  if (/\bmanagecloudrun\b/.test(joined)) return true
  if (/\bcloudrun\b/.test(joined) && /\bdeploy\b/.test(joined)) return true
  return false
}

/**
 * Hold a lane lock around a body for live tcb argv (default lane: cn).
 * @template T
 * @param {string[]} args
 * @param {() => T | Promise<T>} body
 * @param {{ holder?: string, lane?: string }} [opts]
 * @returns {Promise<T>}
 */
export async function withLivePublishLock(args, body, opts = {}) {
  if (!isLivePublishTcbArgv(args)) {
    return body()
  }
  const lane = normalizeLane(opts.lane || "cn")
  const got = acquire({
    lane,
    holder: opts.holder || `tcb ${args.slice(0, 4).join(" ")}`.slice(0, 200),
  })
  const tokenKey = envTokenKey(lane)
  const ownerKey = envOwnerKey(lane)
  const prevToken = process.env[tokenKey]
  const prevOwner = process.env[ownerKey]
  process.env[tokenKey] = got.token
  if (!got.reentrant && !got.skipped) process.env[ownerKey] = "1"
  try {
    return await body()
  } finally {
    if (!got.reentrant && !got.skipped) {
      release({ lane, token: got.token })
    }
    if (prevToken == null) delete process.env[tokenKey]
    else process.env[tokenKey] = prevToken
    if (prevOwner == null) delete process.env[ownerKey]
    else process.env[ownerKey] = prevOwner
  }
}

function printExport(lane, token) {
  const l = normalizeLane(lane)
  process.stdout.write(`export ${envTokenKey(l)}=${token}\n`)
  process.stdout.write(`export ${envOwnerKey(l)}=1\n`)
  process.stdout.write(`export SEPZOK_PUBLISH_LOCK_LANE=${l}\n`)
}

function parseArgs(argv) {
  const out = {
    cmd: "",
    lane: "",
    holder: "",
    token: "",
    printExport: false,
    waitSec: 0,
    rest: /** @type {string[]} */ ([]),
  }
  if (!argv.length) return out
  out.cmd = argv[0]
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--lane") out.lane = argv[++i] || ""
    else if (a === "--holder") out.holder = argv[++i] || ""
    else if (a === "--token") out.token = argv[++i] || ""
    else if (a === "--print-export") out.printExport = true
    else if (a === "--wait") out.waitSec = Number(argv[++i] || 0)
    else if (a === "--") {
      out.rest = argv.slice(i + 1)
      break
    } else if (a === "--self-test") out.cmd = "--self-test"
    else {
      console.error(`publish-lock: unknown arg ${a}`)
      process.exit(2)
    }
  }
  return out
}

function requireLane(args) {
  if (!args.lane) {
    console.error("publish-lock: --lane cn|intl is required")
    process.exit(2)
  }
  return normalizeLane(args.lane)
}

function runUnderLock(opts) {
  const lane = requireLane(opts)
  const got = acquire({ lane, holder: opts.holder, waitSec: opts.waitSec })
  const env = {
    ...process.env,
    [envTokenKey(lane)]: got.token,
    [envOwnerKey(lane)]: got.reentrant ? process.env[envOwnerKey(lane)] || "" : "1",
    SEPZOK_PUBLISH_LOCK_LANE: lane,
  }
  if (!opts.rest.length) {
    console.error("publish-lock run: missing command after --")
    if (!got.reentrant && !got.skipped) release({ lane, token: got.token })
    process.exit(2)
  }
  const child = spawnSync(opts.rest[0], opts.rest.slice(1), {
    stdio: "inherit",
    env,
    shell: false,
  })
  if (!got.reentrant && !got.skipped) {
    release({ lane, token: got.token })
  }
  process.exit(child.status ?? 1)
}

function selfTest() {
  clearLegacyGlobalLock()
  for (const lane of LANES) {
    const meta = readMeta(lane)
    if (meta && pidAlive(meta.pid)) {
      console.error(`publish-lock --self-test: lane=${lane} already held; abort`)
      process.exit(1)
    }
    removeLockDir(lane)
  }

  const stamp = `self-test-${process.pid}-${Date.now()}`
  const a = acquire({ lane: "cn", holder: stamp })
  if (a.reentrant || !a.token) throw new Error("first cn acquire should own")
  const st = status({ lane: "cn" })
  if (!st.held || st.meta?.holder !== stamp) throw new Error("cn status after acquire")

  // intl can be held while cn is held
  const intl = acquire({ lane: "intl", holder: "intl-parallel" })
  if (intl.reentrant) throw new Error("intl should be free while cn held")
  release({ lane: "intl", token: intl.token })

  process.env[envTokenKey("cn")] = a.token
  const nested = acquire({ lane: "cn", holder: "nested" })
  if (!nested.reentrant) throw new Error("nested cn should reenter")
  assertHeld({ lane: "cn" })

  const child = spawnSync(
    process.execPath,
    [fileURLToPath(import.meta.url), "acquire", "--lane", "cn", "--holder", "contend"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        [envTokenKey("cn")]: "",
        [envOwnerKey("cn")]: "",
        [envTokenKey("intl")]: "",
        [envOwnerKey("intl")]: "",
      },
    },
  )
  if (child.status !== EXIT_BUSY) {
    throw new Error(`cn contend expected ${EXIT_BUSY}, got ${child.status}: ${child.stderr}`)
  }
  if (!/PUBLISH_LOCK busy/.test(child.stderr || "")) {
    throw new Error(`contend stderr missing busy message: ${child.stderr}`)
  }

  writeMeta("cn", {
    token: "dead",
    pid: 2_147_000_000,
    startedAt: nowIso(),
    holder: "stale",
    cwd: "/",
    argv: "stale",
    lane: "cn",
  })
  delete process.env[envTokenKey("cn")]
  delete process.env[envOwnerKey("cn")]
  const reclaimed = acquire({ lane: "cn", holder: "reclaim" })
  if (reclaimed.reentrant) throw new Error("reclaim should own")
  release({ lane: "cn", token: reclaimed.token })

  if (process.env[ENV_FORCE]) throw new Error("FORCE must be unset in self-test")

  const runFail = spawnSync(
    process.execPath,
    [
      fileURLToPath(import.meta.url),
      "run",
      "--lane",
      "intl",
      "--holder",
      "run-fail",
      "--",
      process.execPath,
      "-e",
      "process.exit(17)",
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        [envTokenKey("cn")]: "",
        [envOwnerKey("cn")]: "",
        [envTokenKey("intl")]: "",
        [envOwnerKey("intl")]: "",
        [ENV_FORCE]: "",
      },
    },
  )
  if (runFail.status !== 17) throw new Error(`run fail status ${runFail.status}`)
  if (readMeta("intl")) throw new Error("intl lock must be clear after failed run")

  console.log("PASS: publish-lock --self-test")
}

function main(argv = process.argv.slice(2)) {
  if (argv[0] === "--self-test" || argv.includes("--self-test")) {
    selfTest()
    return
  }
  const args = parseArgs(argv)
  switch (args.cmd) {
    case "status": {
      console.log(JSON.stringify(status(args.lane ? { lane: args.lane } : {}), null, 2))
      return
    }
    case "acquire": {
      const lane = requireLane(args)
      const got = acquire({ lane, holder: args.holder, waitSec: args.waitSec })
      if (args.printExport) {
        if (!got.skipped) printExport(lane, got.token)
        else process.stdout.write(`# publish lock skipped (FORCE)\n`)
      } else {
        console.log(
          JSON.stringify(
            { ok: true, lane, reentrant: got.reentrant, skipped: !!got.skipped, token: got.token, meta: got.meta },
            null,
            2,
          ),
        )
      }
      return
    }
    case "assert-held": {
      console.log(JSON.stringify(assertHeld({ lane: requireLane(args) }), null, 2))
      return
    }
    case "release": {
      console.log(JSON.stringify(release({ lane: requireLane(args), token: args.token }), null, 2))
      return
    }
    case "run": {
      runUnderLock(args)
      return
    }
    case "resolve-path": {
      console.log(fileURLToPath(import.meta.url))
      return
    }
    default: {
      console.error(
        "Usage: publish-lock.mjs status|acquire|assert-held|release|run|resolve-path|--self-test (--lane cn|intl required except status/self-test)",
      )
      process.exit(2)
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
