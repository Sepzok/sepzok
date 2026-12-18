#!/usr/bin/env node
/**
 * Serve the packed 2D studio file map (same as the official pocket pack).
 * Source-dir python http.server is missing three / core / make (those are inlined at pack).
 *
 *   node --import ./scripts/register-ts-resolve.mjs --experimental-strip-types \
 *     scripts/serve-actor2d-studio.mjs
 */
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.PORT || 8766)
const { getActor2dStudioFiles } = await import(
  pathToFileURL(path.join(ROOT, 'src/lib/presets/actor2dStudioApp.ts')).href
)

const files = getActor2dStudioFiles()
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
  if (!rel || rel.endsWith('/')) rel += 'index.html'
  const body = files[rel]
  if (body == null) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('missing ' + rel)
    return
  }
  const ext = path.extname(rel)
  res.writeHead(200, { 'content-type': types[ext] || 'application/octet-stream' })
  res.end(body)
})

server.listen(port, '127.0.0.1', () => {
  process.stdout.write('actor2d-studio http://127.0.0.1:' + port + '/\n')
})
