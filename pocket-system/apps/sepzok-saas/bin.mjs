#!/usr/bin/env node
/**
 * sepzok-saas CLI — same supervisor as the DSH plugin.
 * Usage:
 *   node apps/sepzok-saas/bin.mjs create <name> --https-origin <url>
 *   node apps/sepzok-saas/bin.mjs start|stop|code <name>
 *   node apps/sepzok-saas/bin.mjs list
 */
import {
  connectionCode,
  createService,
  listServices,
  startService,
  stopService,
  classifyStatus,
} from './lib/supervisor.mjs'

function usage() {
  process.stderr.write(`用法:
  sepzok-saas create <name> --https-origin <https://…>
  sepzok-saas start <name>
  sepzok-saas stop <name>
  sepzok-saas code <name>
  sepzok-saas list
`)
}

async function main(argv) {
  const cmd = argv[0]
  if (!cmd || cmd === '-h' || cmd === '--help') {
    usage()
    process.exit(cmd ? 0 : 1)
  }
  try {
    if (cmd === 'create') {
      const name = argv[1]
      const originIdx = argv.indexOf('--https-origin')
      const origin = originIdx >= 0 ? argv[originIdx + 1] : ''
      const row = createService({ name, httpsOrigin: origin })
      process.stdout.write(`${JSON.stringify(row, null, 2)}\n`)
      return
    }
    if (cmd === 'start') {
      const row = await startService({ name: argv[1] })
      process.stdout.write(`${JSON.stringify(row, null, 2)}\n`)
      return
    }
    if (cmd === 'stop') {
      const row = await stopService({ name: argv[1] })
      process.stdout.write(`${JSON.stringify(row, null, 2)}\n`)
      return
    }
    if (cmd === 'code') {
      const out = await connectionCode({ name: argv[1] })
      process.stdout.write(`${out.code}\n`)
      return
    }
    if (cmd === 'list') {
      const rows = listServices()
      for (const row of rows) {
        const st = await classifyStatus(row)
        process.stdout.write(
          `${row.name}\t${st.labelZh}\t${row.httpsOrigin}\tpid=${row.pid ?? '-'}\treplica=${row.replicaPort ?? '-'}\n`,
        )
      }
      return
    }
    usage()
    process.exit(1)
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`)
    process.exit(1)
  }
}

main(process.argv.slice(2))
