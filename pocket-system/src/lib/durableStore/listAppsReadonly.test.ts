import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { readJson, readText, writeJsonAtomic, writeText } from './vfs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const treeSrc = readFileSync(join(here, 'tree.ts'), 'utf8')

describe('listApps conversation backfill', () => {
  it('list path does not read or write chat.jsonl', () => {
    const body = treeSrc.slice(
      treeSrc.indexOf('async listApps()'),
      treeSrc.indexOf('async hasAppMeta'),
    )
    assert.doesNotMatch(body, /chat\.jsonl/)
    assert.doesNotMatch(body, /writeJsonAtomic/)
    assert.match(treeSrc, /async backfillConversationMeta/)
  })

  it('backfill writes conversation once; listApps stays read-only after', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'a1',
      name: 'A',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      files: { 'index.html': '<p>x</p>' },
      messages: [
        { id: 'm1', role: 'user', content: 'hi', createdAt: 1 },
      ],
    })
    const metaPath = 'apps/a1/meta.json'
    const meta = (await readJson(vfs, metaPath)) as Record<string, unknown>
    delete meta.conversation
    await writeJsonAtomic(vfs, metaPath, meta)

    const before = await tree.listApps()
    assert.equal(before[0]?.conversation, undefined)

    const { filled } = await tree.backfillConversationMeta({ batch: 8 })
    assert.equal(filled, 1)
    const after = await tree.listApps()
    assert.ok(after[0]?.conversation)
    assert.match((await readText(vfs, 'apps/a1/chat.jsonl')) || '', /hi/)
  })
})
