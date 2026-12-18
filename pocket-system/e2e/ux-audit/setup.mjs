#!/usr/bin/env node
// @ts-check
/** Create e2e/ux-audit/py/.venv and install deps (uv if present, else python3 venv + pip). */
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pyDir = join(here, 'py')
const venvPython = join(pyDir, '.venv', 'bin', 'python')
const venvPip = join(pyDir, '.venv', 'bin', 'pip')

function run(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(' ')}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: opts.cwd || pyDir, ...opts })
  if (r.status !== 0) process.exit(r.status || 1)
}

const uv = spawnSync('uv', ['--version'], { encoding: 'utf8' })
if (uv.status === 0) {
  run('uv', ['sync'], { cwd: pyDir })
  run('uv', ['run', 'playwright', 'install', 'chrome', 'ffmpeg'], { cwd: pyDir })
  console.log('ux:audit:setup ok (uv)')
  process.exit(0)
}

if (!existsSync(venvPython)) {
  run('python3', ['-m', 'venv', '.venv'], { cwd: pyDir })
}
run(venvPip, ['install', '-U', 'pip', 'wheel'])
run(venvPip, ['install', '-r', 'requirements.txt'])
run(venvPython, ['-m', 'playwright', 'install', 'chrome', 'ffmpeg'])
console.log('ux:audit:setup ok (venv)')
console.log('Optional heavier stack: .venv/bin/pip install "browser-use>=0.1.40"')
