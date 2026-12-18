import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'

describe('durable app version sidecar', () => {
  it('keeps version records off list rows', async () => {
    const tree = new DurableTree(new MemoryVfs())
    await tree.putApp({
      id: 'app-1',
      name: '记账',
      description: '',
      files: { 'index.html': 'v2' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
    })
    const store = tree.appVersionStore('app-1')
    await store.writeRecord({
      id: 'v-test',
      createdAt: 9,
      dataSchema: 1,
      filesHash: 'abc',
      hasStorageSnapshot: true,
      entry: 'index.html',
      files: { 'index.html': 'v1' },
      appStorage: { note: 'old' },
    })
    await store.writeIndex({
      versions: [
        {
          id: 'v-test',
          createdAt: 9,
          dataSchema: 1,
          filesHash: 'abc',
          hasStorageSnapshot: true,
          entry: 'index.html',
        },
      ],
    })
    const listed = (await tree.listApps())[0]
    assert.equal(listed?.files && Object.keys(listed.files).length, 0)
    const opened = await tree.getApp('app-1')
    assert.equal(opened?.files['index.html'], 'v2')
    const record = await store.readRecord('v-test')
    assert.equal(record?.files['index.html'], 'v1')
    assert.equal(record?.appStorage?.note, 'old')
    const index = await store.readIndex()
    assert.equal(index.versions[0]?.id, 'v-test')
    assert.equal(await store.readRecord('../secret'), null)
  })
})
