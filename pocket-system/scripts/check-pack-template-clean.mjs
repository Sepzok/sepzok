#!/usr/bin/env node
import { scanApkAttribution } from './lib/pack-template-clean.mjs'

const apk = process.argv[2]
if (!apk) {
  console.error('usage: check-pack-template-clean.mjs <template.apk>')
  process.exit(2)
}
const hits = scanApkAttribution(apk)
if (hits.length) {
  console.error('pack template still names the publisher:')
  for (const hit of hits) console.error(`  ${hit}`)
  process.exit(1)
}
console.log(`pack template clean: ${apk}`)
