#!/usr/bin/env node
/**
 * Iteration e2e: requires --only; defaults --mode fast --locale zh-CN.
 * Optional --preflight runs Chrome/origin checks first.
 */
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runPreflight } from './preflight-iter.mjs'

const require = createRequire(import.meta.url)
const { parseIterArgs, buildRunArgv } = require('./run-iter-lib.js')

const here = dirname(fileURLToPath(import.meta.url))
const runMjs = join(here, 'run.mjs')

async function main(argv = process.argv.slice(2)) {
  let parsed
  try {
    parsed = parseIterArgs(argv)
    const runArgv = buildRunArgv(parsed)
    if (parsed.preflight) {
      await runPreflight()
    }
    const code = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ['--experimental-strip-types', runMjs, ...runArgv],
        {
          cwd: here,
          stdio: 'inherit',
          env: process.env,
        },
      )
      child.on('error', reject)
      child.on('exit', (c, signal) => {
        if (signal) resolve(1)
        else resolve(c == null ? 1 : c)
      })
    })
    process.exit(code)
  } catch (err) {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
}

main()
