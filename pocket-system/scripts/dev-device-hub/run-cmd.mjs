/**
 * Spawn a process; optional timeoutMs kills and resolves with timedOut.
 */
import { spawn } from 'node:child_process'

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, timeoutMs?: number }} [opts]
 */
export function run(cmd, args, opts = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: { ...process.env, ...(opts.env || {}) },
      shell: false,
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    /** @type {ReturnType<typeof setTimeout> | null} */
    let timer = null
    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolvePromise(result)
    }
    const timeoutMs = Number(opts.timeoutMs)
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        try {
          child.kill('SIGTERM')
        } catch {
          /* ignore */
        }
        finish({
          ok: false,
          code: -1,
          stdout: stdout.trim(),
          stderr: (stderr || `timeout after ${timeoutMs}ms`).trim(),
          timedOut: true,
        })
      }, timeoutMs)
    }
    child.stdout?.on('data', (c) => {
      stdout += String(c)
    })
    child.stderr?.on('data', (c) => {
      stderr += String(c)
    })
    child.on('error', (err) => {
      finish({
        ok: false,
        code: -1,
        stdout,
        stderr: stderr || String(err.message || err),
      })
    })
    child.on('close', (code) => {
      finish({
        ok: code === 0,
        code: code ?? -1,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
      })
    })
  })
}
