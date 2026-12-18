/**
 * Keyboard-surface multi-finger taps: one click per pointer on down.
 * Injected by imeBridge and the Android IME WebView shim.
 */

export class ImePadPointerTracker<K extends object> {
  private readonly pointerKey = new Map<number, K>()
  private readonly keyCount = new WeakMap<K, number>()

  get empty(): boolean {
    return this.pointerKey.size === 0
  }

  down(pointerId: number, key: K | null): 'press' | null {
    if (!key || this.pointerKey.has(pointerId)) return null
    this.pointerKey.set(pointerId, key)
    const n = (this.keyCount.get(key) ?? 0) + 1
    this.keyCount.set(key, n)
    return n === 1 ? 'press' : null
  }

  up(pointerId: number): 'release' | null {
    const key = this.pointerKey.get(pointerId)
    if (!key) return null
    this.pointerKey.delete(pointerId)
    const n = (this.keyCount.get(key) ?? 1) - 1
    if (n <= 0) {
      this.keyCount.delete(key)
      return 'release'
    }
    this.keyCount.set(key, n)
    return null
  }

  cancelAll(): K[] {
    const keys = [...new Set(this.pointerKey.values())]
    this.pointerKey.clear()
    return keys
  }
}

/** Vanilla IIFE installed into claimed keyboard documents. */
export const IME_PAD_POINTERS_SCRIPT = `
(function installPocketImePadPointers() {
  if (window.__sepzokImePadPointers) return;
  window.__sepzokImePadPointers = true;
  var KEY = 'button, [data-ime-key], [data-key], [role="button"], .ime-key, .key';
  var pointerKey = Object.create(null);
  var held = new WeakMap();
  var swallow = new WeakMap();

  function isHold(el) {
    return el.hasAttribute('data-ime-hold') || !!(el.closest && el.closest('[data-ime-hold]'));
  }

  function findKey(ev) {
    var t = ev.target;
    if (!t || !t.closest) return null;
    var key = t.closest(KEY);
    if (!key || isHold(key) || key.disabled) return null;
    return key;
  }

  document.addEventListener('pointerdown', function (ev) {
    if (ev.button != null && ev.button !== 0) return;
    var key = findKey(ev);
    if (!key) return;
    var pid = ev.pointerId;
    if (pointerKey[pid]) return;
    pointerKey[pid] = key;
    var n = (held.get(key) || 0) + 1;
    held.set(key, n);
    if (n !== 1) return;
    swallow.set(key, (swallow.get(key) || 0) + 1);
    key.classList.add('ime-key-pressed');
    key.click();
  }, true);

  function finish(ev) {
    var key = pointerKey[ev.pointerId];
    if (!key) return;
    delete pointerKey[ev.pointerId];
    var n = (held.get(key) || 1) - 1;
    if (n <= 0) {
      held.delete(key);
      key.classList.remove('ime-key-pressed');
    } else {
      held.set(key, n);
    }
  }

  document.addEventListener('pointerup', finish, true);
  document.addEventListener('pointercancel', finish, true);
  document.addEventListener('click', function (ev) {
    if (!ev.isTrusted) return;
    var key = findKey(ev);
    if (!key) return;
    var n = swallow.get(key) || 0;
    if (n <= 0) return;
    swallow.set(key, n - 1);
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }, true);
})();
`.trim()
