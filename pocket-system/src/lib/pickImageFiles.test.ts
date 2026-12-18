import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { LLM_IMAGE_MAX_BYTES } from './llm/messageContent.ts'
import { installAndroidOssXSlot } from './capability/androidOssXSlot.ts'
import {
  PICK_IMAGE_RAW_MAX_BYTES,
  PICK_INPUT_FOCUS_CANCEL_MS,
  PICK_PURPOSE_LIMITS,
  PickImageError,
  assertReadableImageFile,
  imagesFromFileList,
  pickImageFiles,
  pickedImageFromDataUrl,
  resolvePickPurpose,
} from './pickImageFiles.ts'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost' }
})

function installAndroidWindow(permissionRpc: (...args: unknown[]) => string) {
  ;(globalThis as { location: { hostname: string } }).location = {
    hostname: 'appassets.androidplatform.net',
  }
  const bus = new EventTarget()
  ;(globalThis as { window: unknown }).window = {
    __sepzokHostBridgeToken: 'token-test',
    SepzokAndroid: {
      canPinShortcut: () => false,
      pinShortcut: () => undefined,
      pluginCall(
        _token: unknown,
        pluginId: unknown,
        method: unknown,
        body: unknown,
      ) {
        assert.equal(pluginId, 'host-permissions')
        return permissionRpc(_token, method, body)
      },
    },
    addEventListener: bus.addEventListener.bind(bus),
    removeEventListener: bus.removeEventListener.bind(bus),
    dispatchEvent: bus.dispatchEvent.bind(bus),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }
  installAndroidOssXSlot()
}

function mockInput(): HTMLInputElement {
  return {
    value: '',
    files: null,
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    click() {},
  } as unknown as HTMLInputElement
}

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

describe('pickImageFiles hardening', () => {
  it('builds a Studio image from a screenshot data URL', async () => {
    const img = await pickedImageFromDataUrl(TINY_PNG)
    assert.ok(img)
    assert.equal(img?.mime, 'image/png')
    assert.equal(img?.dataUrl, TINY_PNG)
    assert.equal(img?.name, 'screenshot.jpg')
    assert.equal(await pickedImageFromDataUrl('not-an-image'), null)
  })

  it('exports focus-cancel delay long enough for Android change race', () => {
    assert.ok(PICK_INPUT_FOCUS_CANCEL_MS >= 1500)
  })

  it('allows camera originals above 4MB and only rejects huge raw files', () => {
    assert.ok(PICK_IMAGE_RAW_MAX_BYTES > LLM_IMAGE_MAX_BYTES)
    assert.ok(PICK_PURPOSE_LIMITS.display.maxBytes > LLM_IMAGE_MAX_BYTES)
    assert.equal(resolvePickPurpose('display'), 'display')
    assert.equal(resolvePickPurpose('nope'), 'llm')
    const mid = {
      type: 'image/jpeg',
      name: 'cam.jpg',
      size: LLM_IMAGE_MAX_BYTES + 8,
    } as File
    assert.doesNotThrow(() => assertReadableImageFile(mid))
    const huge = {
      type: 'image/jpeg',
      name: 'huge.jpg',
      size: PICK_IMAGE_RAW_MAX_BYTES + 8,
    } as File
    assert.throws(
      () => assertReadableImageFile(huge),
      (err: Error) => {
        assert.equal(err.name, 'PickImageError')
        assert.match(err.message, /过大/)
        assert.doesNotMatch(err.message, /4MB/)
        return true
      },
    )
  })

  it('display purpose keeps a typical 5MB photo; llm still caps at 4MB', async () => {
    const mid = `data:image/jpeg;base64,${'A'.repeat(Math.ceil(5 * 1024 * 1024 * 2))}`
    const shown = await pickedImageFromDataUrl(mid, 'cam.jpg', 'display')
    assert.ok(shown)
    assert.doesNotMatch(shown?.dataUrl || '', /^not/)
    const llm = await pickedImageFromDataUrl(mid, 'cam.jpg', 'llm')
    assert.equal(llm, null)
  })

  it('empty file → visible error', async () => {
    const empty = new File([], 'empty.jpg', { type: 'image/jpeg' })
    await assert.rejects(
      () => imagesFromFileList([empty]),
      (err: Error) => {
        assert.equal(err.name, 'PickImageError')
        assert.match(err.message, /文件为空/)
        return true
      },
    )
  })
})

describe('pickImageFiles permission gates', () => {
  it('album: denied host permission → visible error', async () => {
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'media_images', status: 'prompt' },
        })
      }
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent('sepzok-host-permission', {
            detail: { group: 'media_images', granted: false },
          }),
        )
      })
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { pending: true, group: 'media_images' },
      })
    })

    await assert.rejects(
      () => pickImageFiles({ mode: 'album', inputEl: mockInput() }),
      (err: Error) => {
        assert.equal(err.name, 'PickImageError')
        assert.match(err.message, /照片/)
        return true
      },
    )
  })

  it('album: requestPermission false skips media_images', async () => {
    let rpcCalls = 0
    installAndroidWindow(() => {
      rpcCalls += 1
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { group: 'media_images', status: 'prompt' },
      })
    })
    const input = {
      value: '',
      files: [] as File[],
      setAttribute() {},
      removeAttribute() {},
      addEventListener(type: string, fn: () => void) {
        if (type === 'change') queueMicrotask(fn)
      },
      removeEventListener() {},
      click() {},
    } as unknown as HTMLInputElement
    const out = await pickImageFiles({
      mode: 'album',
      inputEl: input,
      requestPermission: false,
    })
    assert.equal(rpcCalls, 0)
    assert.deepEqual(out, [])
  })

  it('camera: denied host permission → visible error', async () => {
    installAndroidWindow((_t, method) => {
      if (method === 'status') {
        return JSON.stringify({
          ok: true,
          status: 200,
          body: { group: 'camera', status: 'prompt' },
        })
      }
      queueMicrotask(() => {
        window.dispatchEvent(
          new CustomEvent('sepzok-host-permission', {
            detail: { group: 'camera', granted: false },
          }),
        )
      })
      return JSON.stringify({
        ok: true,
        status: 200,
        body: { pending: true, group: 'camera' },
      })
    })

    await assert.rejects(
      () => pickImageFiles({ mode: 'camera', inputEl: mockInput() }),
      (err: Error) => {
        assert.ok(err instanceof PickImageError)
        assert.match(err.message, /相机/)
        return true
      },
    )
  })
})
