import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { OFFICIAL_HOSTING_BASE } from '../cloud/officialEndpoints.ts'
import {
  contributedDownloadUrls,
  contributedPackById,
  contributedPacksFrom,
  downloadUrlsForContributedPack,
} from './contributedPacks.ts'

const here = dirname(fileURLToPath(import.meta.url))
const TOKENIZER_PACK_ID = /tokenizer: \{\s*id: '([^']+)'/.exec(
  readFileSync(join(here, '../../../plugins/ondevice-engine-laya/web/engine.ts'), 'utf8'),
)![1]!
const MULTILINGUAL_PACK_ID = (
  JSON.parse(readFileSync(join(here, '../../../plugins/ondevice-engine-laya/laya-packs.json'), 'utf8')) as {
    packs: { id: string }[]
  }
).packs[0]!.id

describe('contributed on-device packs', () => {
  it('reads the decision pack from the generated capability index', () => {
    const pack = contributedPackById(MULTILINGUAL_PACK_ID)
    assert.ok(pack)
    assert.equal(pack.files.length, 4)
    assert.equal(pack.files[0]!.url, '')
    assert.match(pack.originalUrl, /^https:\/\/huggingface\.co\/mizchi\//)
    for (const file of pack.files) assert.equal(file.sha256.length, 64)
    const urls = downloadUrlsForContributedPack(pack)
    assert.deepEqual(urls, [])
    const tokenizer = contributedDownloadUrls(TOKENIZER_PACK_ID)
    assert.ok(tokenizer)
    assert.match(tokenizer[0]!, /repo1\.maven\.org/)
  })

  it('does not treat an empty contribution list as that pack', () => {
    const rows = contributedPacksFrom([])
    assert.equal(rows.find((row) => row.id === MULTILINGUAL_PACK_ID), undefined)
    assert.equal(
      contributedPacksFrom([{ id: 'image-ondevice-fast', slot: 'image' }]).length,
      0,
    )
  })
})
