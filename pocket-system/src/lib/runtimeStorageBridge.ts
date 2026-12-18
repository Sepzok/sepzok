/**
 * Srcdoc preview/run has no allow-same-origin. Native localStorage is unreliable
 * (throws, or probe-succeeds then shares the host origin). Always install a
 * memory store and persist via postMessage. Never install a throwing stub.
 */
import { assertAppStorageSnapshot } from './appStoragePayload.ts'
import { t } from './i18n/runtime.ts'

export const STORAGE_BRIDGE_FAIL_SENTINEL =
  'Sepzok storage bridge unavailable (sandbox localStorage)'

/** IIFE body. Expects `window` and `initial` in scope. */
export const SANDBOX_STORAGE_BRIDGE_BODY = `
  if (window.__sepzokStorageInjected) return;
  window.__sepzokStorageInjected = true;

  function rejectStoredValue(value) {
    var text = String(value == null ? '' : value);
    if (/data:[^;,\\s]{1,120};base64,[A-Za-z0-9+/]{8,}/i.test(text)) {
      throw new Error(__APP_STORAGE_FILE_ERROR__);
    }
  }

  var seedKeys = Object.keys(initial || {});
  for (var si = 0; si < seedKeys.length; si++) rejectStoredValue(initial[seedKeys[si]]);
  var data = Object.assign(Object.create(null), initial || {});

  function persist(method, key, value) {
    try {
      parent.postMessage({
        source: 'sepzap-storage',
        type: 'mutate',
        method: method,
        key: key,
        value: value
      }, '*');
    } catch (err) {}
  }

  // Host → iframe: live mine-record refresh (no persist loop).
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('message', function (event) {
      var msg = event.data;
      if (!msg || msg.source !== 'sepzap-storage' || msg.type !== 'apply') return;
      if (event.source && window.parent && event.source !== window.parent) return;
      if (msg.method === 'setItem' && msg.key != null) {
        rejectStoredValue(msg.value);
        data[String(msg.key)] = String(msg.value == null ? '' : msg.value);
      } else if (msg.method === 'removeItem' && msg.key) {
        delete data[String(msg.key)];
      } else if (msg.method === 'clear') {
        data = Object.create(null);
      } else if (msg.method === 'replace' && msg.bag && typeof msg.bag === 'object') {
        var next = Object.assign(Object.create(null), msg.bag);
        var nextKeys = Object.keys(next);
        for (var ri = 0; ri < nextKeys.length; ri++) rejectStoredValue(next[nextKeys[ri]]);
        data = next;
      }
    });
  }

  var storage = {
    get length() {
      return Object.keys(data).length;
    },
    key: function (index) {
      var keys = Object.keys(data);
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
    getItem: function (key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem: function (key, value) {
      rejectStoredValue(value);
      data[String(key)] = String(value);
      persist('setItem', String(key), String(value));
    },
    removeItem: function (key) {
      delete data[String(key)];
      persist('removeItem', String(key));
    },
    clear: function () {
      data = Object.create(null);
      persist('clear');
    }
  };

  function defineOn(obj) {
    try {
      Object.defineProperty(obj, 'localStorage', {
        configurable: true,
        enumerable: true,
        get: function () { return storage; }
      });
      return obj.localStorage === storage;
    } catch (e) {
      return false;
    }
  }

  function overlayNative() {
    try {
      var native = window.localStorage;
      if (!native) return false;
      native.getItem = function (key) { return storage.getItem(key); };
      native.setItem = function (key, value) { storage.setItem(key, value); };
      native.removeItem = function (key) { storage.removeItem(key); };
      native.clear = function () { storage.clear(); };
      native.key = function (index) { return storage.key(index); };
      try {
        Object.defineProperty(native, 'length', {
          configurable: true,
          get: function () { return storage.length; }
        });
      } catch (eLen) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  if (!defineOn(window)) {
    try { delete window.localStorage; } catch (eDel) {}
    if (!defineOn(window)) {
      var protoOk = false;
      try {
        if (window.Window && window.Window.prototype) {
          protoOk = defineOn(window.Window.prototype);
        }
      } catch (eProto) {}
      if (!protoOk) overlayNative();
    }
  }
  window.__sepzokLocalStorage = storage;
`

function storageBridgeBody(): string {
  return SANDBOX_STORAGE_BRIDGE_BODY.replace(
    '__APP_STORAGE_FILE_ERROR__',
    JSON.stringify(t('errors.storage.fileInAppStorage')),
  )
}

export function buildSandboxStorageBridgeIife(
  initial: Record<string, string>,
): string {
  assertAppStorageSnapshot(initial)
  return `(function (initial) {\n${storageBridgeBody()}\n})(${JSON.stringify(initial)});`
}

export function installSandboxStorageBridge(
  target: Record<string, unknown>,
  initial: Record<string, string> = {},
): void {
  assertAppStorageSnapshot(initial)
  const fn = new Function('window', 'initial', storageBridgeBody())
  fn(target, initial)
}
