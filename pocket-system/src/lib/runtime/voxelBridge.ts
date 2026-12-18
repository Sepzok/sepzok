import { isBridgeSource } from '../bridgeChannel.ts'

/**
 * The iframe-facing Voxel contract.
 *
 * Only semantic world operations cross the sandbox boundary.  A world handle
 * is a small capability object returned by createWorld; it never exposes the
 * host VoxelWorld instance or a block/chunk array.
 */
export const VOXEL_BRIDGE_SOURCE = 'sepzok-voxel' as const

export const VOXEL_BRIDGE_METHODS = [
  'current',
  'createWorld',
  'listMaterials',
  'listStamps',
  'defineMaterial',
  'setRegion',
  'carve',
  'fill',
  'generateRegion',
  'placeStamp',
  'setMarker',
  'listMarkers',
  'lookAt',
  'projectMarker',
  'getBlock',
  'raycast',
  'setTime',
  'getMesh',
  'dispose',
] as const

export type VoxelBridgeMethod = (typeof VOXEL_BRIDGE_METHODS)[number]

export interface VoxelBridgeRequest {
  source: typeof VOXEL_BRIDGE_SOURCE
  type: 'request'
  id: number
  method: VoxelBridgeMethod
  params?: Record<string, unknown>
}

export interface VoxelWorldHandle {
  readonly worldId: string
  listMaterials(params?: Record<string, unknown>): Promise<unknown>
  listStamps(params?: Record<string, unknown>): Promise<unknown>
  defineMaterial(params: Record<string, unknown>): Promise<unknown>
  setRegion(params: Record<string, unknown>): Promise<unknown>
  carve(params: Record<string, unknown>): Promise<unknown>
  fill(params: Record<string, unknown>): Promise<unknown>
  generateRegion(params: Record<string, unknown>): Promise<unknown>
  placeStamp(params: Record<string, unknown>): Promise<unknown>
  setMarker(params: Record<string, unknown>): Promise<unknown>
  listMarkers(params?: Record<string, unknown>): Promise<unknown>
  lookAt(params: Record<string, unknown>): Promise<unknown>
  projectMarker(params: Record<string, unknown>): Promise<unknown>
  getBlock(params: Record<string, unknown>): Promise<unknown>
  raycast(params: Record<string, unknown>): Promise<unknown>
  setTime(params: Record<string, unknown>): Promise<unknown>
  getMesh(params?: Record<string, unknown>): Promise<unknown>
  dispose(): Promise<unknown>
  onTap(cb: (hit: unknown) => void): void
}

const MAX_PENDING = 64
const REQUEST_TIMEOUT_MS = 15_000

/** Injected srcdoc script: window.sepzok.voxel. */
export function installVoxelBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokVoxelInjected) return;
  window.__sepzokVoxelInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var timeoutMs = ${REQUEST_TIMEOUT_MS};
  var tapListeners = [];

  function rejectAll(message) {
    var keys = Object.keys(pending);
    for (var i = 0; i < keys.length; i += 1) {
      var entry = pending[keys[i]];
      if (!entry) continue;
      delete pending[keys[i]];
      if (entry.timer) clearTimeout(entry.timer);
      entry.reject(new Error(message));
    }
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (data && (data.source === 'sepzok-voxel' || data.source === 'sepzap-voxel' || data.source === 'pocket-voxel' || data.source === 'zaoget-voxel') && data.type === 'tap') {
      for (var i = 0; i < tapListeners.length; i += 1) {
        try { tapListeners[i](data.hit); } catch (err) {}
      }
      return;
    }
    if (!data || (data.source !== 'sepzok-voxel' && data.source !== 'sepzap-voxel' && data.source !== 'pocket-voxel' && data.source !== 'zaoget-voxel') || data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (entry.timer) clearTimeout(entry.timer);
    if (data.error) entry.reject(new Error(String(data.error)));
    else entry.resolve(data.result);
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      if (Object.keys(pending).length >= ${MAX_PENDING}) {
        reject(new Error('方块世界请求过多，请稍后再试'));
        return;
      }
      var id = ++seq;
      var timer = setTimeout(function () {
        var entry = pending[id];
        if (!entry) return;
        delete pending[id];
        entry.reject(new Error('方块世界请求超时：' + method));
      }, timeoutMs);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      try {
        parent.postMessage({
          source: 'sepzok-voxel',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  function worldParams(world, params) {
    var out = {};
    var input = params || {};
    for (var key in input) {
      if (Object.prototype.hasOwnProperty.call(input, key)) out[key] = input[key];
    }
    out.worldId = world.worldId;
    return out;
  }

  function makeWorld(result) {
    var id = result && typeof result.worldId === 'string' ? result.worldId : '';
    if (!id) throw new Error('宿主未返回有效世界标识');
    var world = {
      worldId: id,
      listMaterials: function (params) { return call('listMaterials', worldParams(world, params || {})); },
      listStamps: function (params) { return call('listStamps', worldParams(world, params || {})); },
      defineMaterial: function (params) { return call('defineMaterial', worldParams(world, params)); },
      setRegion: function (params) { return call('setRegion', worldParams(world, params)); },
      carve: function (params) { return call('carve', worldParams(world, params)); },
      fill: function (params) { return call('fill', worldParams(world, params)); },
      generateRegion: function (params) { return call('generateRegion', worldParams(world, params)); },
      placeStamp: function (params) { return call('placeStamp', worldParams(world, params)); },
      setMarker: function (params) { return call('setMarker', worldParams(world, params)); },
      listMarkers: function (params) { return call('listMarkers', worldParams(world, params || {})); },
      lookAt: function (params) { return call('lookAt', worldParams(world, params)); },
      projectMarker: function (params) { return call('projectMarker', worldParams(world, params)); },
      getBlock: function (params) { return call('getBlock', worldParams(world, params)); },
      raycast: function (params) { return call('raycast', worldParams(world, params)); },
      setTime: function (params) { return call('setTime', worldParams(world, params)); },
      getMesh: function (params) { return call('getMesh', worldParams(world, params || {})); },
      dispose: function () { return call('dispose', { worldId: world.worldId }); },
      onTap: function (cb) {
        if (typeof cb === 'function') tapListeners.push(cb);
      }
    };
    return world;
  }

  function current() {
    return call('current', {}).then(makeWorld);
  }

  function createWorld(params) {
    return call('createWorld', params || {}).then(makeWorld);
  }

  window.addEventListener('pagehide', function () { rejectAll('方块世界页面已关闭'); });
  window.addEventListener('unload', function () { rejectAll('方块世界页面已关闭'); });

  window.sepzok = window.sepzok || {};
  window.sepzok.voxel = {
    current: current,
    createWorld: createWorld,
    open: current,
    dispose: function (world) {
      var worldId = typeof world === 'string' ? world : world && world.worldId;
      if (!worldId) return Promise.reject(new Error('dispose 需要世界标识'));
      return call('dispose', { worldId: String(worldId) });
    },
    _call: call
  };
})();
</script>`
}

/** Envelope from the iframe, including unknown methods that must fail visibly. */
export function isVoxelBridgeEnvelope(data: unknown): data is {
  source: typeof VOXEL_BRIDGE_SOURCE
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
} {
  if (!data || typeof data !== 'object') return false
  const d = data as {
    source?: unknown
    type?: unknown
    id?: unknown
    method?: unknown
    params?: unknown
  }
  if (
    !isBridgeSource(d.source, VOXEL_BRIDGE_SOURCE) ||
    d.type !== 'request' ||
    typeof d.id !== 'number' ||
    !Number.isSafeInteger(d.id) ||
    d.id < 1 ||
    typeof d.method !== 'string' ||
    !d.method
  ) {
    return false
  }
  if (d.params !== undefined) {
    if (!d.params || typeof d.params !== 'object' || Array.isArray(d.params)) return false
    const proto = Object.getPrototypeOf(d.params)
    if (proto !== Object.prototype && proto !== null) return false
  }
  return true
}

/** Runtime-side request guard.  The host still validates every method's args. */
export function isVoxelBridgeRequest(data: unknown): data is VoxelBridgeRequest {
  return (
    isVoxelBridgeEnvelope(data) &&
    (VOXEL_BRIDGE_METHODS as readonly string[]).includes(data.method)
  )
}

