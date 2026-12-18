import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  EXPERIENCE_PACKS_SEEDED_KEY,
  EXPERIENCE_PACK_TEMPLATE_IDS,
  isExperiencePackTemplateId,
  seedExperiencePacksOnce,
} from './seed.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
})

describe('experience pack seed', () => {
  it('cold-start list is empty (no auto-install)', () => {
    assert.deepEqual([...EXPERIENCE_PACK_TEMPLATE_IDS], [])
    assert.equal(isExperiencePackTemplateId('demo-clipboard'), false)
    assert.equal(isExperiencePackTemplateId('demo-local-storage'), false)
    assert.equal(isExperiencePackTemplateId('demo-ai-chat'), false)
  })

  it('empty list no-ops without marker or installs', async () => {
    installLocalStorageMock()
    const result = await seedExperiencePacksOnce()
    assert.deepEqual(result, { seeded: [], skipped: [] })
    assert.equal(memory.get(EXPERIENCE_PACKS_SEEDED_KEY), undefined)
  })

  it('installs via official-copy path rather than trial expiry', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'seed.ts'), 'utf8')
    assert.match(src, /copyOfficialTemplate/)
    assert.match(src, /permanent official-copy/)
    assert.doesNotMatch(src, /type:\s*'official-trial'/)
  })

  it('is wired after lists_ready on the boot idle lane', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const dock = readFileSync(join(here, '../hostDockFirst.ts'), 'utf8')
    const app = readAppSource()
    assert.match(dock, /experience_packs/)
    assert.match(app, /seedExperiencePacksOnce/)
    assert.match(app, /whenBootIdle\([\s\S]*experience_packs/)
  })

  it('does not treat platform demos as cold-start packs', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const src = readFileSync(join(here, 'seed.ts'), 'utf8')
    assert.doesNotMatch(src, /demo-clipboard/)
    assert.doesNotMatch(src, /demo-local-storage/)
  })
})
