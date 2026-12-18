#!/usr/bin/env node
/**
 * Poll Ops for pending app-build jobs (test OTA / promote).
 *
 *   npm run ops:app-build:watch
 */
import { spawn } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(
  process.env.POCKET_REPO || join(dirname(fileURLToPath(import.meta.url)), '..'),
)
const intervalMs = Number(process.env.POLL_MS || 900_000)

function runOnce() {
  return new Promise((resolveOnce) => {
    const runner = `${process.env.SEPZOK_ASSEMBLY_ROOT}/private/scripts/ops-app-build-runner.mjs`
    const child = spawn(process.execPath, [runner], {
      cwd: repo,
      env: process.env,
      stdio: 'inherit',
    })
    child.on('close', () => resolveOnce())
    child.on('error', (err) => {
      console.error(err.message)
      resolveOnce()
    })
  })
}

let busy = false
async function tick() {
  if (busy) return
  busy = true
  try {
    await runOnce()
  } finally {
    busy = false
  }
}

console.log(`Watching Ops app-build queue every ${intervalMs}ms`)
await tick()
setInterval(() => {
  void tick()
}, intervalMs)
