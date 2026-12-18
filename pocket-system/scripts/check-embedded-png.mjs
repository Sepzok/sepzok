#!/usr/bin/env node
/**
 * Embedded PNG data URLs must stay byte-exact. A text-level rewrite that touches
 * base64 corrupts the image without any compile error, so every PNG chunk CRC is verified.
 */
import { crc32 } from 'node:zlib'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCAN_ROOTS = ['src', 'plugins', 'public']
const TEXT_EXT = /\.(js|mjs|ts|tsx|json|css|html)$/
const PNG_URL = /data:image\/png;base64,([A-Za-z0-9+/=]+)/g
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function pngErrors(buffer) {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(SIGNATURE)) return ['signature']
  let at = 8
  while (at < buffer.length) {
    if (at + 12 > buffer.length) return ['truncated chunk']
    const length = buffer.readUInt32BE(at)
    const end = at + 8 + length
    if (end + 4 > buffer.length) return ['truncated chunk']
    const type = buffer.toString('ascii', at + 4, at + 8)
    const crc = buffer.readUInt32BE(end)
    if (crc32(buffer.subarray(at + 4, end)) >>> 0 !== crc) return [`${type} checksum`]
    at = end + 4
    if (type === 'IEND') return []
  }
  return ['missing IEND']
}

export function embeddedPngErrors(text, label) {
  const errors = []
  let index = 0
  for (const match of text.matchAll(PNG_URL)) {
    index += 1
    const problems = pngErrors(Buffer.from(match[1], 'base64'))
    if (problems.length) errors.push(`${label}: embedded png #${index} is corrupt (${problems[0]})`)
  }
  return errors
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'build' || name === 'dist' || name === 'fixtures' || name.startsWith('.')) continue
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) yield* walk(path)
    else if (TEXT_EXT.test(name) && !/\.test\./.test(name) && stat.size < 64 * 1024 * 1024) yield path
  }
}

export function scanEmbeddedPng(base = root) {
  const errors = []
  for (const top of SCAN_ROOTS) {
    let files
    try {
      files = [...walk(join(base, top))]
    } catch {
      continue
    }
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      if (!text.includes('data:image/png;base64,')) continue
      errors.push(...embeddedPngErrors(text, relative(base, file)))
    }
  }
  return errors
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = scanEmbeddedPng()
  if (errors.length) {
    for (const error of errors) console.error(`check-embedded-png: ${error}`)
    process.exit(1)
  }
  console.log('check-embedded-png: ok')
}
