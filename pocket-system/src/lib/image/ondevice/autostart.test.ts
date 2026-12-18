import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  __setImageAutoUnloadDepsForTests,
  noteAutoLoadedImagePack,
  noteImagePackUsed,
  noteImagePackUserManaged,
  resetImageAutoUnloadForTests,
  shouldAutoStartImagePack,
  sweepImageAutoUnloads,
  IMAGE_AUTO_UNLOAD_IDLE_MS,
} from './autostart.ts'
import type { ImageOnDeviceRuntimeStatus } from './infer.ts'
import { IMAGE_ONDEVICE_FAST_ID } from './ids.ts'

function runtime(
  partial: Partial<ImageOnDeviceRuntimeStatus> = {},
): ImageOnDeviceRuntimeStatus {
  return {
    installedPackIds: [IMAGE_ONDEVICE_FAST_ID],
    loadedPackId: '',
    imageBusy: false,
    engineLinked: true,
    engineInstalled: true,
    available: true,
    ...partial,
  }
}

afterEach(() => {
  resetImageAutoUnloadForTests()
  __setImageAutoUnloadDepsForTests(null)
})

describe('shouldAutoStartImagePack', () => {
  it('skips without a pack id', () => {
    assert.equal(
      shouldAutoStartImagePack({ packId: undefined, canUse: true, runtime: runtime() }),
      false,
    )
  })

  it('skips when native engine is unavailable', () => {
    assert.equal(
      shouldAutoStartImagePack({
        packId: IMAGE_ONDEVICE_FAST_ID,
        canUse: false,
        runtime: runtime(),
      }),
      false,
    )
  })

  it('skips when runtime status is unknown', () => {
    assert.equal(
      shouldAutoStartImagePack({
        packId: IMAGE_ONDEVICE_FAST_ID,
        canUse: true,
        runtime: null,
      }),
      false,
    )
  })

  it('loads when the pack is not in RAM', () => {
    assert.equal(
      shouldAutoStartImagePack({
        packId: IMAGE_ONDEVICE_FAST_ID,
        canUse: true,
        runtime: runtime({ loadedPackId: '' }),
      }),
      true,
    )
  })

  it('skips when the pack is already loaded', () => {
    assert.equal(
      shouldAutoStartImagePack({
        packId: IMAGE_ONDEVICE_FAST_ID,
        canUse: true,
        runtime: runtime({ loadedPackId: IMAGE_ONDEVICE_FAST_ID }),
      }),
      false,
    )
  })
})

describe('image auto-load idle unload', () => {
  it('unloads an auto-loaded pack once the idle window passes', () => {
    const unloaded: string[] = []
    __setImageAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      now: () => 1_000,
    })
    noteAutoLoadedImagePack(IMAGE_ONDEVICE_FAST_ID)
    const done = sweepImageAutoUnloads(1_000 + IMAGE_AUTO_UNLOAD_IDLE_MS + 1)
    assert.deepEqual(done, [IMAGE_ONDEVICE_FAST_ID])
    assert.deepEqual(unloaded, [IMAGE_ONDEVICE_FAST_ID])
  })

  it('keeps a pack loaded while it is used within the idle window', () => {
    const unloaded: string[] = []
    let clock = 0
    __setImageAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      now: () => clock,
    })
    noteAutoLoadedImagePack(IMAGE_ONDEVICE_FAST_ID)
    clock = IMAGE_AUTO_UNLOAD_IDLE_MS - 1
    assert.deepEqual(sweepImageAutoUnloads(clock), [])
    noteImagePackUsed(IMAGE_ONDEVICE_FAST_ID)
    clock = IMAGE_AUTO_UNLOAD_IDLE_MS - 1 + IMAGE_AUTO_UNLOAD_IDLE_MS - 1
    assert.deepEqual(sweepImageAutoUnloads(clock), [])
    clock += 2
    assert.deepEqual(sweepImageAutoUnloads(clock), [IMAGE_ONDEVICE_FAST_ID])
    assert.deepEqual(unloaded, [IMAGE_ONDEVICE_FAST_ID])
  })

  it('skips a busy pack and unloads it on the next sweep', () => {
    const unloaded: string[] = []
    let busy = true
    __setImageAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime({ imageBusy: busy }),
      unload: (packId) => unloaded.push(packId),
      now: () => 1_000,
    })
    noteAutoLoadedImagePack(IMAGE_ONDEVICE_FAST_ID)
    assert.deepEqual(sweepImageAutoUnloads(1_000 + IMAGE_AUTO_UNLOAD_IDLE_MS + 1), [])
    busy = false
    assert.deepEqual(sweepImageAutoUnloads(1_000 + IMAGE_AUTO_UNLOAD_IDLE_MS + 1), [
      IMAGE_ONDEVICE_FAST_ID,
    ])
  })

  it('stops auto-managing a pack the user loaded in settings', () => {
    const unloaded: string[] = []
    __setImageAutoUnloadDepsForTests({
      canUse: () => true,
      runtime: () => runtime(),
      unload: (packId) => unloaded.push(packId),
      now: () => 1_000,
    })
    noteAutoLoadedImagePack(IMAGE_ONDEVICE_FAST_ID)
    noteImagePackUserManaged(IMAGE_ONDEVICE_FAST_ID)
    assert.deepEqual(sweepImageAutoUnloads(1_000 + IMAGE_AUTO_UNLOAD_IDLE_MS + 1), [])
    assert.deepEqual(unloaded, [])
  })
})
