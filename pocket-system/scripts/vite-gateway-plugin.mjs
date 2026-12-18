import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  probeLocalGateway,
  waitLocalGatewayReady,
} from './lib/dev-gateway.mjs'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Start the local Node gateway with npm run dev. Same client.ts entry as the installed app. */
export function gatewayDevPlugin() {
  return {
    name: 'pocket-gateway-dev',
    apply: 'serve',
    async configureServer(server) {
      const existing = await probeLocalGateway()
      if (existing === 'occupied') {
        throw new Error(
          '127.0.0.1:18402 is in use but is not the Sepzok gateway. Stop that process, then run npm run dev again.',
        )
      }
      /** @type {import('node:child_process').ChildProcess | null} */
      let child = null
      if (existing === 'down') {
        // Plugin adapters import host gateway modules relative to the plugins mount.
        child = spawn(process.execPath, ['--preserve-symlinks', join(rootDir, 'gateway/server.mjs')], {
          cwd: rootDir,
          stdio: 'inherit',
        })
        try {
          await waitLocalGatewayReady()
        } catch (err) {
          child.kill()
          throw err
        }
      }
      const stop = () => {
        if (!child || child.killed) return
        child.kill()
        child = null
      }
      server.httpServer?.once('close', stop)
    },
  }
}
