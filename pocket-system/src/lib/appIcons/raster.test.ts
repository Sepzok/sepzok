import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('icon raster', () => {
  it('uses OffscreenCanvas worker and main-thread toBlob, not toDataURL', () => {
    const raster = readFileSync(join(here, './raster.ts'), 'utf8')
    const worker = readFileSync(join(here, './raster.worker.ts'), 'utf8')
    assert.match(raster, /new URL\('\.\/raster\.worker\.ts'/)
    assert.match(raster, /canvas\.toBlob/)
    assert.doesNotMatch(raster, /toDataURL/)
    assert.match(worker, /OffscreenCanvas/)
    assert.match(worker, /convertToBlob/)
    assert.match(worker, /createImageBitmap/)
    const cache = readFileSync(join(here, './iconPngCache.ts'), 'utf8')
    assert.doesNotMatch(cache, /runWhenHostIdle/)
    const badge = readFileSync(
      join(here, '../../components/AppIconBadge.tsx'),
      'utf8',
    )
    assert.match(badge, /scheduleIconPngBake\(icon\)/)
  })
})
