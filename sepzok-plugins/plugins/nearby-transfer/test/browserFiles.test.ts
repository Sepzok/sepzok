import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { setLocaleForTests } from '../../../src/lib/i18n/runtime.ts'
import {
  __clearDesktopFilesForTests,
  __setDesktopFilePickerForTests,
  encodeDesktopSendItems,
  pickDesktopFiles,
} from '../web/packageTransfer/browserFiles.ts'
import { TRANSFER_MAX_DESKTOP_FILE_BYTES } from '../../../src/lib/transferTypes.ts'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { messages } from '../web/i18n/index.ts'

registerPluginMessages(messages)

describe('desktop nearby file pick', () => {
  afterEach(() => {
    __setDesktopFilePickerForTests(null)
    __clearDesktopFilesForTests()
  })

  it('keeps picked files as uris then encodes bytes for the host', async () => {
    __setDesktopFilePickerForTests(async (source) => {
      assert.equal(source, 'album')
      return [
        new File([new Uint8Array([1, 2, 3])], 'shot.jpg', {
          type: 'image/jpeg',
        }),
      ]
    })
    const items = await pickDesktopFiles('album')
    assert.equal(items.length, 1)
    assert.equal(items[0]?.fileName, 'shot.jpg')
    assert.match(items[0]?.uri || '', /^desktop-file:/)
    const encoded = await encodeDesktopSendItems(items)
    assert.equal(encoded[0]?.fileName, 'shot.jpg')
    assert.equal(encoded[0]?.mime, 'image/jpeg')
    assert.equal(Buffer.from(encoded[0]?.bytesB64 || '', 'base64').equals(Buffer.from([1, 2, 3])), true)
  })

  it('rejects a file over the desktop memory cap', async () => {
    setLocaleForTests('zh-CN')
    __setDesktopFilePickerForTests(async () => [
      {
        name: 'big.bin',
        size: TRANSFER_MAX_DESKTOP_FILE_BYTES + 1,
        type: '',
      } as File,
    ])
    await assert.rejects(() => pickDesktopFiles('files'), /32|上限|limit/)
  })
})
