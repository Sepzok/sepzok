/**
 * Exclusive worker.lock per dataRoot — only one live worker may hold it.
 * Stale files (dead pid) are cleared before claim.
 */
import fs from 'node:fs'
import path from 'node:path'

export const WORKER_LOCK_NAME = 'worker.lock'

/**
 * @param {number | null | undefined} pid
 */
export function pidAlive(pid) {
  if (!pid || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * @param {string} dataRoot
 */
export function workerLockPath(dataRoot) {
  return path.join(dataRoot, WORKER_LOCK_NAME)
}

/**
 * @param {string} lockFile
 * @returns {number | null}
 */
export function readLockPid(lockFile) {
  try {
    const n = Number(fs.readFileSync(lockFile, 'utf8').trim())
    return Number.isInteger(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

/**
 * Remove lock if missing holder or holder is dead.
 * @param {string} dataRoot
 * @returns {{ cleared: boolean, pid: number | null }}
 */
export function clearStaleWorkerLock(dataRoot) {
  const lockFile = workerLockPath(dataRoot)
  if (!fs.existsSync(lockFile)) return { cleared: false, pid: null }
  const pid = readLockPid(lockFile)
  if (pid && pidAlive(pid)) return { cleared: false, pid }
  try {
    fs.unlinkSync(lockFile)
  } catch {
    /* */
  }
  return { cleared: true, pid }
}

/**
 * Claim exclusive lock for this process. Keeps fd open until release.
 * @param {string} dataRoot
 * @returns {{ ok: true, fd: number, lockFile: string } | { ok: false, pid: number | null, error: string }}
 */
export function acquireWorkerLock(dataRoot) {
  fs.mkdirSync(dataRoot, { recursive: true })
  clearStaleWorkerLock(dataRoot)
  const lockFile = workerLockPath(dataRoot)
  try {
    const fd = fs.openSync(lockFile, 'wx')
    fs.writeFileSync(fd, `${process.pid}\n`, 'utf8')
    return { ok: true, fd, lockFile }
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : ''
    if (code === 'EEXIST') {
      const pid = readLockPid(lockFile)
      return {
        ok: false,
        pid,
        error: pid
          ? `worker.lock held by pid ${pid}`
          : 'worker.lock already exists',
      }
    }
    throw err
  }
}

/**
 * @param {{ fd?: number | null, lockFile?: string | null } | null | undefined} held
 */
export function releaseWorkerLock(held) {
  if (!held) return
  if (held.fd != null) {
    try {
      fs.closeSync(held.fd)
    } catch {
      /* */
    }
  }
  if (held.lockFile) {
    try {
      const pid = readLockPid(held.lockFile)
      if (pid == null || pid === process.pid) {
        fs.unlinkSync(held.lockFile)
      }
    } catch {
      /* */
    }
  }
}

/**
 * @param {number} pid
 * @param {number} [waitMs]
 */
export async function terminatePid(pid, waitMs = 4000) {
  if (!pid || !pidAlive(pid)) return
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    return
  }
  const deadline = Date.now() + waitMs
  while (Date.now() < deadline && pidAlive(pid)) {
    await new Promise((r) => setTimeout(r, 50))
  }
  if (pidAlive(pid)) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      /* */
    }
  }
}
