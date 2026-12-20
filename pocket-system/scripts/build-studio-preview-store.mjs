import { build } from 'vite'
import { RECORDS_V2_JS, RECORDS_V2_SCHEMA, STARTER_RECORDS_JS, STARTER_RECORD_SCHEMA } from '../src/lib/durableStore/starterRecords.ts'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const outDir = process.argv[2]
if (!outDir) throw new Error('Missing Studio resources directory')
await build({
  configFile: false,
  publicDir: false,
  build: {
    target: 'chrome97',
    outDir,
    emptyOutDir: false,
    lib: {
      entry: 'src/lib/agent/nativePreviewStore.ts',
      name: 'StudioPreviewStore',
      formats: ['iife'],
      fileName: () => 'preview-store.js',
    },
  },
})
await writeFile(join(outDir, 'records.js'), STARTER_RECORDS_JS)
await writeFile(join(outDir, 'records-schema.json'), STARTER_RECORD_SCHEMA)
await writeFile(join(outDir, 'records-v2.js'), RECORDS_V2_JS)
await writeFile(join(outDir, 'records-v2-schema.json'), RECORDS_V2_SCHEMA)
