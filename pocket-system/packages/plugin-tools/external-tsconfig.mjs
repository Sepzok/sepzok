/**
 * Writes `tsconfig.external.json` in the open checkout. It extends `tsconfig.app.json`
 * (so the test-file excludes and compiler options are inherited) and adds the plugin web
 * sources of every non-open root: external roots and the assembly root.
 * Without such roots the include is `src` plus this checkout's plugins, nothing else.
 */
import { existsSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pluginRoots } from './plugin-roots.mjs'

export const EXTERNAL_TSCONFIG = 'tsconfig.external.json'

const require = createRequire(import.meta.url)
const ts = require('typescript')
const here = dirname(fileURLToPath(import.meta.url))
const defaultOpenRoot = join(here, '../..')

/**
 * @param {string} [openRoot]
 * @param {{ assemblyRoot?: string | null, env?: Record<string, string | undefined> }} [input]
 */
export function externalTsconfigDocument(openRoot = defaultOpenRoot, input = {}) {
  const rows = pluginRoots({ openRoot, ...input }).filter((row) => row.role !== 'open')
  const include = ['src', 'plugins/*/web/**/*.ts', ...rows.map((row) => `${row.path}/plugins/*/web/**/*.ts`)]
  // `exclude` in an extending config replaces the base list, so the base list is read and merged here.
  // Base globs are relative to tsconfig.app.json, which sits beside the generated file.
  const base = readBaseExclude(openRoot)
  const extra = rows.flatMap((row) => [`${row.path}/plugins/*/**/*.test.ts`, `${row.path}/plugins/*/test/**`])
  return {
    extends: './tsconfig.app.json',
    include,
    exclude: [...base, ...extra],
  }
}

/**
 * @param {string} openRoot
 * @returns {string[]}
 */
function readBaseExclude(openRoot) {
  const path = join(openRoot, 'tsconfig.app.json')
  if (!existsSync(path)) return []
  // tsconfig.app.json carries comments, so it is read with the TypeScript config reader.
  const read = ts.readConfigFile(path, ts.sys.readFile)
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'))
  const exclude = read.config?.exclude
  return Array.isArray(exclude) ? exclude : []
}

/**
 * @param {string} [openRoot]
 * @param {{ assemblyRoot?: string | null, env?: Record<string, string | undefined> }} [input]
 */
export function writeExternalTsconfig(openRoot = defaultOpenRoot, input = {}) {
  const path = join(openRoot, EXTERNAL_TSCONFIG)
  const text = `${JSON.stringify(externalTsconfigDocument(openRoot, input), null, 2)}\n`
  writeFileSync(path, text)
  return path
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = writeExternalTsconfig()
  console.log(`wrote ${path}`)
}
