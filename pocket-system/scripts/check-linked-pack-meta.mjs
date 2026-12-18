#!/usr/bin/env node
/**
 * Guard: Linked / replica pack exporters must emit OAP annex product meta
 * (especially iconCatalog). Prevents the recurring “synced app has no icon”
 * hole when a thin export only writes top-level name/files/icon.
 *
 * Contract: src/lib/openApp/sepzokAppAnnex.ts
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Full meta export from durable workspace (must list every product key). */
const FULL_EXPORT_SOURCES = [
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAppVersions.kt',
  'apps/macos-store/Sources/SepzokStoreReplica/WorkspaceAppCatalog.swift',
  'plugins/node-nearby/ios/WorkspaceAppCatalog.swift',
]

/** PackageStore only persists catalog icon; still must emit annex.iconCatalog. */
const ICON_ONLY_EXPORT_SOURCES = [
  'apps/macos-store/Sources/SepzokStoreReplica/PackageStore.swift',
  'plugins/node-nearby/ios/PackageStore.swift',
]

const REQUIRED_SNIPPETS = [
  { re: /iconCatalog/, label: 'iconCatalog in annex bag' },
  { re: /["']sepzok\.app["']/, label: 'annex bag key sepzok.app' },
  { re: /\bannex\b/, label: 'annex object on pack' },
]

/** Keep in sync with SEPZOK_APP_ANNEX_PRODUCT_KEYS (parsed from that module). */
const PRODUCT_KEYS_RE =
  /export const SEPZOK_APP_ANNEX_PRODUCT_KEYS = \[([\s\S]*?)\] as const/

/** Parse must prefer annex then accept Linked top-level icon wire. */
const PARSE_SRC = 'src/lib/openApp/parse.ts'

function read(rel) {
  return readFileSync(join(root, rel), 'utf8')
}

function fail(message) {
  console.error(`\ncheck-linked-pack-meta: ${message}\n`)
  process.exit(1)
}

function productKeysFromAnnexMod(src) {
  const m = src.match(PRODUCT_KEYS_RE)
  if (!m) fail('src/lib/openApp/sepzokAppAnnex.ts: cannot parse product key list')
  const keys = [...m[1].matchAll(/'([a-zA-Z]+)'/g)].map((x) => x[1])
  if (!keys.includes('iconCatalog')) {
    fail('src/lib/openApp/sepzokAppAnnex.ts: iconCatalog must stay in product keys')
  }
  return keys
}

function main() {
  const annexMod = read('src/lib/openApp/sepzokAppAnnex.ts')
  if (!/SEPZOK_APP_ANNEX_PRODUCT_KEYS/.test(annexMod)) {
    fail('src/lib/openApp/sepzokAppAnnex.ts: missing product key list')
  }
  const productKeys = productKeysFromAnnexMod(annexMod)

  for (const rel of [...FULL_EXPORT_SOURCES, ...ICON_ONLY_EXPORT_SOURCES]) {
    const src = read(rel)
    for (const { re, label } of REQUIRED_SNIPPETS) {
      if (!re.test(src)) fail(`${rel}: missing ${label}`)
    }
  }

  for (const rel of FULL_EXPORT_SOURCES) {
    const src = read(rel)
    for (const key of productKeys) {
      if (!src.includes(key)) {
        fail(`${rel}: missing product annex key ${key}`)
      }
    }
    if (!/quickActions/.test(src) || !/\bactions\b/.test(src)) {
      fail(`${rel}: must map meta.quickActions → envelope actions`)
    }
    if (!/acceptShare/.test(src) || !/acceptScan/.test(src)) {
      fail(`${rel}: must map acceptShare/acceptScan → envelope accept`)
    }
  }

  const parseSrc = read(PARSE_SRC)
  if (!/asIconCatalog\(annex\.iconCatalog\)\s*\?\?\s*pack\.icon/.test(parseSrc)) {
    fail(
      `${PARSE_SRC}: must prefer annex.iconCatalog then pack.icon (Linked thin wire)`,
    )
  }
  if (!/asIconCatalog\(data\.icon\)/.test(parseSrc)) {
    fail(`${PARSE_SRC}: must parse top-level catalog icon wire`)
  }

  console.log('check-linked-pack-meta: ok')
}

main()
