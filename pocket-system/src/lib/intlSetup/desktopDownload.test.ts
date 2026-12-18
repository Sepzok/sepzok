import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import { openDesktopDownload, preferredDesktopDownloadUrl } from './desktopDownload.ts'

afterEach(() => {
  installChannelSlot(null)
})

describe('desktop download', () => {
  it('opens the channel download URL', () => {
    const opened: string[] = []
    const prev = globalThis.window
    globalThis.window = {
      open(url: string) {
        opened.push(url)
        return null
      },
    } as unknown as Window & typeof globalThis
    installChannelSlot({
      config: {
        desktopDownloadUrl: 'https://downloads.example/desktop/Sepzok-Desktop-macos.zip',
      },
    })
    assert.equal(
      preferredDesktopDownloadUrl(),
      'https://downloads.example/desktop/Sepzok-Desktop-macos.zip',
    )
    openDesktopDownload()
    assert.deepEqual(opened, [
      'https://downloads.example/desktop/Sepzok-Desktop-macos.zip',
    ])
    globalThis.window = prev
  })

  it('does nothing when the channel has no download URL', () => {
    let opened = false
    const prev = globalThis.window
    globalThis.window = {
      open() {
        opened = true
        return null
      },
    } as unknown as Window & typeof globalThis
    installChannelSlot({ config: { desktopDownloadUrl: '' } })
    assert.equal(preferredDesktopDownloadUrl(), '')
    openDesktopDownload()
    assert.equal(opened, false)
    globalThis.window = prev
  })
})
