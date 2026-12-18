import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { assemblyPrivatePathSoft, assemblyPrivateUrl } from './lib/assembly-private.mjs'

const fsIo = { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync }

let sessionModules
function loadDevSessionModules() {
  if (!sessionModules) sessionModules = loadDevSessionModulesOnce()
  return sessionModules
}

async function loadDevSessionModulesOnce() {
  const sessionFile = assemblyPrivatePathSoft('scripts/lib/dev-session.mjs')
  const cloudEnvFile = assemblyPrivatePathSoft('scripts/load-cloud-llm-env.mjs')
  if (!sessionFile || !existsSync(sessionFile) || !existsSync(cloudEnvFile)) {
    console.log('dev session: cloud session modules are out of scope in this tree')
    return null
  }
  const session = await import(/* @vite-ignore */ assemblyPrivateUrl('scripts/lib/dev-session.mjs'))
  const cloud = await import(/* @vite-ignore */ assemblyPrivateUrl('scripts/load-cloud-llm-env.mjs'))
  return { session, cloud }
}

/** Refresh off-repo BYOK file from sibling CLOUD_LLM_* before serve. */
async function ensureDevLlmFile() {
  const loaded = await loadDevSessionModules()
  if (!loaded) return
  loaded.cloud.loadCloudLlmEnv()
  loaded.session.writeDevLlmFileFromEnv({ env: process.env, io: fsIo })
}

function requestRemoteAddress(req) {
  return req.socket?.remoteAddress || req.connection?.remoteAddress || ''
}

/** Serve-only. Any `vite` on 5173, including a start that is not `npm run dev`. */
export function devLlmPlugin() {
  return {
    name: 'sepzap-dev-llm',
    apply: 'serve',
    async configureServer(server) {
      await ensureDevLlmFile()
      const loaded = await loadDevSessionModules()
      if (!loaded) return
      const { DEV_LLM_PATH, handleDevLlmRequest, sendDevSessionResponse } = loaded.session
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (url !== DEV_LLM_PATH) return next()
        const result = handleDevLlmRequest({
          method: req.method,
          url,
          remoteAddress: requestRemoteAddress(req),
          headers: {
            host: req.headers.host,
            origin: req.headers.origin,
          },
          env: process.env,
          io: fsIo,
        })
        if (!result) return next()
        sendDevSessionResponse(res, result)
      })
    },
  }
}

/** Official `npm run dev` only. Not preview, not APK, not `dev:local`. */
export function devSessionPlugin(enabled) {
  return {
    name: 'sepzap-dev-session',
    apply: 'serve',
    async configureServer(server) {
      if (!enabled) return
      const loaded = await loadDevSessionModules()
      if (!loaded) return
      const { DEV_SESSION_PATH, handleDevSessionRequest, readJsonBody, sendDevSessionResponse } = loaded.session
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] || ''
        if (url !== DEV_SESSION_PATH) return next()
        let body = ''
        if (req.method === 'POST') {
          try {
            body = await readJsonBody(req)
          } catch {
            body = ''
          }
        }
        const result = handleDevSessionRequest({
          method: req.method,
          url,
          remoteAddress: requestRemoteAddress(req),
          headers: {
            host: req.headers.host,
            origin: req.headers.origin,
          },
          body,
          env: process.env,
          io: fsIo,
        })
        if (!result) return next()
        sendDevSessionResponse(res, result)
      })
    },
  }
}
