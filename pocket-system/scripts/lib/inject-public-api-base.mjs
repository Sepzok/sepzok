#!/usr/bin/env node
// Replace the publish placeholder in a public HTML page with the service address.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const API_BASE_TOKEN = '__SEPZOK_API_BASE__'

export function injectApiBase(html, apiBase) {
  if (typeof apiBase !== 'string' || !apiBase.startsWith('https://')) {
    throw new Error('api base must be an https URL')
  }
  if (!html.includes(API_BASE_TOKEN)) {
    throw new Error('page is missing the api base token')
  }
  const next = html.split(API_BASE_TOKEN).join(apiBase)
  if (next.includes(API_BASE_TOKEN)) {
    throw new Error('api base token remained')
  }
  return next
}

function readFlag(name) {
  const index = process.argv.indexOf(name)
  const value = index >= 0 ? process.argv[index + 1] : ''
  if (!value) throw new Error(`${name} is required`)
  return value
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = readFlag('--file')
  const base = readFlag('--base')
  writeFileSync(file, injectApiBase(readFileSync(file, 'utf8'), base))
}
