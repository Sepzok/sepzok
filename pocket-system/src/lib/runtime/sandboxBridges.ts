import { t } from '../i18n/runtime.ts'
import { UNFOCUSED_STALE_VV_PX } from '../viewportMath.ts'
import { installAiBridge } from './aiBridge.ts'
import { installReplyBridge } from './replyBridge.ts'
import { installModelSlotBridge } from './modelSlotBridge.ts'
import { installImageBridge } from './imageBridge.ts'
import { installOcrBridge } from './ocrBridge.ts'
import { installVideoBridge } from './videoBridge.ts'
import { installDetectBridge } from './detectBridge.ts'
import { installDecisionBridge } from './decisionBridge.ts'
import { installHostPermissionBridge } from './hostPermissionBridge.ts'
import { installHostCaptureGate } from './hostCaptureGate.ts'
import { installSpeechBridge } from './speechBridge.ts'
import {
  PREVIEW_CAPTURE_HOST_SOURCE,
  PREVIEW_CAPTURE_PREVIEW_SOURCE,
  PREVIEW_CAPTURE_RESULT_TYPE,
  PREVIEW_CAPTURE_TYPE,
} from '../studio/previewCapture.ts'
/**
 * Host replaces iframe srcdoc on every Studio persist. Chrome then treats that
 * as leaving about:srcdoc and shows “changes may not be saved” — users read it
 * as deleting their app. Swallow beforeunload; sandbox data lives in the host.
 */
export const UNLOAD_GUARD_BRIDGE = `<script data-sepzap-unload-guard>
(function () {
  if (window.__sepzokUnloadGuardInjected) return;
  window.__sepzokUnloadGuardInjected = true;
  window.onbeforeunload = null;
  window.addEventListener('beforeunload', function (e) {
    e.stopImmediatePropagation();
    try { delete e.returnValue; } catch (err) {}
  }, true);
})();
</script>`

/** Soft-keyboard assist for sandboxed srcdoc apps (host visualViewport does not reach in). */
export const LAYOUT_ASSIST_BRIDGE = `<script data-sepzok-layout-assist>
(function () {
  /* __sepzokLayoutAssistBridge */
  if (window.__sepzokLayoutAssistInjected) return;
  window.__sepzokLayoutAssistInjected = true;
  var root = document.documentElement;
  var hostInset = 0;
  var hostImeOpen = null;
  var lifted = [];
  function clearLifted() {
    for (var i = 0; i < lifted.length; i++) {
      var item = lifted[i];
      if (item.pad != null) item.el.style.paddingBottom = item.pad;
      else item.el.style.removeProperty('padding-bottom');
    }
    lifted = [];
  }
  function liftFixedBottoms(inset) {
    clearLifted();
    if (!(inset > 0)) return;
    var active = document.activeElement;
    if (!active || !active.closest) return;
    var el = active;
    var vh = window.innerHeight || 0;
    while (el && el !== document.body && el !== root) {
      if (el.nodeType === 1) {
        var cs = window.getComputedStyle(el);
        var pos = cs.position;
        if (pos === 'fixed' || pos === 'sticky') {
          var rect = el.getBoundingClientRect();
          var bottomPx = parseFloat(cs.bottom);
          var nearBottom =
            (Number.isFinite(bottomPx) && bottomPx <= 2) ||
            rect.bottom >= vh - 12;
          if (nearBottom) {
            lifted.push({ el: el, pad: el.style.paddingBottom || null });
            var base = parseFloat(cs.paddingBottom) || 0;
            el.style.paddingBottom = Math.max(base, inset) + 'px';
          }
        }
      }
      el = el.parentElement;
    }
  }
  function apply() {
    // A frame that has not been laid out yet reports a 0px window. Writing
    // that would pin --vvh to 0px (app height 0) until the next resize, which
    // only fires on a rendering update. Keep the stylesheet default until the
    // frame has a size; the resize event applies the real value.
    if (!(window.innerHeight > 0)) return;
    var vv = window.visualViewport;
    var vvInset = 0;
    var vvh = window.innerHeight;
    var offsetTop = 0;
    if (vv) {
      vvInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      vvh = vv.height;
      offsetTop = vv.offsetTop;
    }
    var textFocused = !!(document.activeElement && document.activeElement.matches &&
      document.activeElement.matches('input, textarea, select, [contenteditable="true"]'));
    /* Match host visualViewportKeyboardInsetPx: unfocused keyboard-sized shortfall is stale. */
    if ((!textFocused || hostImeOpen === false) && vvInset >= ${UNFOCUSED_STALE_VV_PX}) {
      vvInset = 0;
    }
    /* hostInset is residual (host already subtracted shell pad); stack with iframe VV. */
    var inset = Math.max(vvInset, hostInset);
    if (hostInset > vvInset) {
      vvh = Math.max(0, (vv ? vv.height : window.innerHeight) - (hostInset - vvInset));
      offsetTop = vv ? vv.offsetTop : 0;
    }
    var imeOpen = inset > 0;
    if (!imeOpen) {
      vvh = window.innerHeight;
      offsetTop = 0;
      inset = 0;
    }
    root.style.setProperty('--vvh', vvh + 'px');
    root.style.setProperty('--vv-offset-top', offsetTop + 'px');
    root.style.setProperty('--keyboard-inset', inset + 'px');
    root.classList.toggle('keyboard-open', imeOpen);
    if (document.activeElement && document.activeElement.matches) {
      if (document.activeElement.matches('input, textarea, select, [contenteditable="true"]')) {
        liftFixedBottoms(inset);
      } else if (!(inset > 0)) {
        clearLifted();
      }
    } else if (!(inset > 0)) {
      clearLifted();
    }
  }
  function postFocusInput(open, target) {
    try {
      if (open && target && target.getBoundingClientRect) {
        var r = target.getBoundingClientRect();
        parent.postMessage({
          source: 'sepzok-preview',
          type: 'focus-input',
          open: true,
          rect: { top: r.top, bottom: r.bottom, height: r.height },
          viewportHeight: window.innerHeight || 0
        }, '*');
      } else if (!open) {
        parent.postMessage({ source: 'sepzok-preview', type: 'focus-input', open: false }, '*');
      }
    } catch (err) {}
  }
  function scrollFocusedInFrame(t) {
    if (!t) return;
    var scroller = null;
    var p = t.parentElement;
    while (p) {
      var oy = window.getComputedStyle(p).overflowY;
      if (
        (oy === 'auto' || oy === 'scroll' || oy === 'overlay') &&
        p.scrollHeight > p.clientHeight + 1
      ) {
        scroller = p;
        break;
      }
      p = p.parentElement;
    }
    if (!scroller) {
      var se = document.scrollingElement || document.documentElement || document.body;
      if (se && se.scrollHeight > se.clientHeight + 1) {
        var seOy = window.getComputedStyle(se).overflowY;
        if (seOy !== 'hidden' && seOy !== 'clip') {
          scroller = se;
        }
      }
    }
    if (!scroller) return;
    var vv = window.visualViewport;
    var vTop = vv ? vv.offsetTop : 0;
    var vBottom = vTop + (vv ? vv.height : (window.innerHeight || 0));
    var bandTop = vTop;
    var bandBottom = vBottom;
    if (
      scroller !== document.scrollingElement &&
      scroller !== document.documentElement &&
      scroller !== document.body
    ) {
      var nr = scroller.getBoundingClientRect();
      bandTop = Math.max(vTop, nr.top);
      bandBottom = Math.min(vBottom, nr.bottom);
    }
    var margin = 16;
    var r = t.getBoundingClientRect();
    var delta = 0;
    if (r.bottom > bandBottom - margin) {
      delta = r.bottom - (bandBottom - margin);
      if (r.height <= bandBottom - bandTop - 32) {
        var maxDown = r.top - (bandTop + margin);
        if (delta > maxDown) delta = maxDown;
      }
    } else if (r.top < bandTop + margin) {
      delta = r.top - (bandTop + margin);
    }
    if (delta !== 0) {
      scroller.scrollTop += Math.round(delta);
    }
  }
  function scrollFocused(t) {
    var settle = function () {
      apply();
      scrollFocusedInFrame(t);
      if (document.activeElement === t) {
        postFocusInput(true, t);
      }
    };
    window.setTimeout(settle, 80);
    window.setTimeout(settle, 260);
    window.setTimeout(settle, 480);
  }
  apply();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', apply);
    window.visualViewport.addEventListener('scroll', apply);
  }
  window.addEventListener('resize', apply);
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-host-layout' || data.type !== 'ime') return;
    /* safeTop/safeBottom: preview device frame, or residual host inset still inside this iframe. */
    var next = Number(data.keyboardInset);
    hostInset = Number.isFinite(next) && next > 0 ? next : 0;
    if (typeof data.hostImeOpen === 'boolean') hostImeOpen = data.hostImeOpen;
    if (typeof data.safeTop === 'number') {
      root.style.setProperty('--pocket-preview-safe-t', data.safeTop + 'px');
      root.style.setProperty('--safe-t', data.safeTop + 'px');
    }
    if (typeof data.safeBottom === 'number') {
      root.style.setProperty('--pocket-preview-safe-b', data.safeBottom + 'px');
      root.style.setProperty('--safe-b', data.safeBottom + 'px');
    }
    apply();
  });
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !t.matches) return;
    if (!t.matches('input, textarea, select, [contenteditable="true"]')) return;
    apply();
    postFocusInput(true, t);
    scrollFocused(t);
  });
  document.addEventListener('focusout', function () {
    var settle = function () {
      apply();
      if (!(Number.parseFloat(root.style.getPropertyValue('--keyboard-inset')) > 0)) {
        clearLifted();
      }
    };
    postFocusInput(false);
    window.setTimeout(settle, 120);
    window.setTimeout(settle, 300);
    window.setTimeout(settle, 560);
  });
})();
</script>`

export const LAYOUT_BASELINE_STYLE = `<style data-sepzok-layout>
html{--vvh:100dvh;--vv-offset-top:0px;--keyboard-inset:0px;--safe-t:var(--pocket-preview-safe-t,env(safe-area-inset-top,0px));--safe-b:var(--pocket-preview-safe-b,env(safe-area-inset-bottom,0px))}
/* Overlays/sheets: top:var(--vv-offset-top); height:var(--vvh) — not bare 100vh */
/* anywhere/break-all shrink min-content to 1ch → CJK stacks vertically on chips/toasts */
*{overflow-wrap:break-word!important;word-break:normal!important}
</style>`

export const MOBILE_VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content'

export const ERROR_BRIDGE = `<script>
(function () {
  function send(payload) {
    try { parent.postMessage({ source: 'sepzok-runtime', payload: payload }, '*'); } catch (e) {}
  }
  window.addEventListener('error', function (event) {
    send({
      type: 'error',
      message: event.message || String(event.error || 'Script error'),
      stack: event.error && event.error.stack ? String(event.error.stack) : '',
      source: event.filename || '',
      lineno: event.lineno || 0,
      colno: event.colno || 0
    });
  });
  /* Resource load failures (img/script/link/media) do not bubble and have no
     event.error — capture-phase listener reports them as type 'resource'. */
  document.addEventListener('error', function (event) {
    var target = event.target;
    if (!target || !target.tagName || event.error) return;
    var url = target.currentSrc || target.src || target.href || '';
    send({
      type: 'resource',
      message: '加载失败: ' + String(target.tagName).toLowerCase() + (url ? ' ' + url : ''),
      source: url || '',
      lineno: 0,
      colno: 0
    });
  }, true);
  /* Nested frames are cross-origin in this opaque sandbox (no allow-same-origin),
     so their error / unhandledrejection events never reach this window and the
     host cannot inject listeners into them. postMessage is the only cross-origin
     path: relay sepzok-runtime payloads posted by child frames (or by app code
     wrapping them) to the host so nested-frame errors still land in 运行记录. */
  window.addEventListener('message', function (event) {
    var d = event.data;
    if (!d || d.source !== 'sepzok-runtime' || !d.payload || !d.payload.message) return;
    if (event.source === window) return;
    try { parent.postMessage(d, '*'); } catch (e) {}
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event.reason;
    send({
      type: 'unhandledrejection',
      message: reason && reason.message ? reason.message : String(reason),
      stack: reason && reason.stack ? String(reason.stack) : ''
    });
  });
  var originalError = console.error;
  console.error = function () {
    try {
      var args = Array.prototype.slice.call(arguments).map(function (a) {
        return typeof a === 'string' ? a : (a && a.message) ? a.message : String(a);
      });
      send({ type: 'console', message: args.join(' ') });
    } catch (e) {}
    return originalError.apply(console, arguments);
  };
})();
</script>`

export const HOST_BRIDGE = `<script>
(function () {
  if (window.__sepzokHostInjected) return;
  window.__sepzokHostInjected = true;
  /* Host client API is provided by home preset main.js via createSepzokHostClient.
     This stub only marks the document as home-capable for debugging. */
  document.documentElement.setAttribute('data-sepzap-home', '1');
})();
</script>`

export const PORTS_BRIDGE = `<script>
(function () {
  if (window.__sepzokPortsInjected) return;
  window.__sepzokPortsInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var portHandlers = Object.create(null);
  var subs = Object.create(null);

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-ports') return;
    if (data.type === 'response') {
      var entry = pending[data.id];
      if (!entry) return;
      delete pending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'event' && data.event === 'port-request') {
      var fn = portHandlers[data.portId];
      Promise.resolve()
        .then(function () {
          if (typeof fn !== 'function') throw new Error('未处理');
          return fn(data.payload);
        })
        .then(function (result) {
          return call('respond', { correlationId: data.correlationId, result: result });
        })
        .catch(function (err) {
          return call('respond', {
            correlationId: data.correlationId,
            error: String(err && err.message || err)
          });
        });
      return;
    }
    if (data.type === 'event' && data.event === 'port-update') {
      var key = (data.packageKey || '') + '::' + (data.portId || '');
      var list = subs[key];
      if (!list || !list.length) return;
      var snap = { payload: data.payload, updatedAt: data.updatedAt };
      for (var i = 0; i < list.length; i++) {
        try { list[i](snap); } catch (err) {}
      }
    }
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-ports',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.ports = {
    emit: function (portId, payload, opts) {
      return call('emit', {
        portId: portId,
        payload: payload,
        preferredPackageKey: opts && opts.preferredPackageKey,
        open: opts && typeof opts.open === 'boolean' ? opts.open : undefined
      });
    },
    publish: function (portId, payload) {
      return call('publish', { portId: portId, payload: payload });
    },
    unpublish: function (portId) {
      return call('unpublish', { portId: portId });
    },
    pull: function (opts) {
      return call('pull', opts || {});
    },
    request: function (opts) {
      return call('request', opts || {});
    },
    handle: function (portId, fn) {
      if (typeof portId !== 'string' || typeof fn !== 'function') return;
      portHandlers[portId] = fn;
      return call('bindHandle', { portId: portId });
    },
    subscribe: function (opts, cb) {
      if (!opts || typeof cb !== 'function') return function () {};
      var packageKey = opts.packageKey;
      var portId = opts.portId;
      var key = (packageKey || '') + '::' + (portId || '');
      if (!subs[key]) subs[key] = [];
      subs[key].push(cb);
      call('subscribe', { packageKey: packageKey, portId: portId });
      return function () {
        var list = subs[key];
        if (list) {
          subs[key] = list.filter(function (h) { return h !== cb; });
          if (subs[key].length) return;
          delete subs[key];
        }
        call('unsubscribe', { packageKey: packageKey, portId: portId });
      };
    },
    getPending: function () { return call('getPending'); },
    consume: function () { return call('consume'); },
    ack: function (id) { return call('ack', { id: id }); },
    completePicker: function (deliveryId, appId, portId) {
      return call('completePicker', { deliveryId: deliveryId, appId: appId, portId: portId });
    }
  };
  document.documentElement.setAttribute('data-sepzap-ports', '1');
})();
</script>`

export const LAN_BRIDGE = `<script>
(function () {
  if (window.__sepzokLanInjected) return;
  window.__sepzokLanInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = Object.create(null);

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-lan') return;
    if (data.type === 'response') {
      var entry = pending[data.id];
      if (!entry) return;
      delete pending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'event' && data.event) {
      var list = listeners[data.event];
      if (!list || !list.length) return;
      var payload = data.payload;
      for (var i = 0; i < list.length; i++) {
        try { list[i](payload); } catch (err) {}
      }
    }
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-lan',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.lan = {
    isAvailable: function () { return call('isAvailable'); },
    createRoom: function (options) { return call('createRoom', options || {}); },
    joinRoom: function (options) { return call('joinRoom', options || {}); },
    getRoom: function () { return call('getRoom'); },
    send: function (to, data) { return call('send', { to: to, data: data }); },
    leave: function () { return call('leave'); },
    closeRoom: function () { return call('closeRoom'); },
    on: function (event, handler) {
      if (typeof event !== 'string' || typeof handler !== 'function') return;
      if (!listeners[event]) listeners[event] = [];
      listeners[event].push(handler);
    },
    off: function (event, handler) {
      var list = listeners[event];
      if (!list) return;
      if (!handler) { listeners[event] = []; return; }
      listeners[event] = list.filter(function (h) { return h !== handler; });
    }
  };
  document.documentElement.setAttribute('data-pocket-lan', '1');
})();
</script>`

export const CAPABILITY_BRIDGE = buildCapabilityBridge()

export function buildCapabilityBridge(): string {
  const streamFailedFallback = JSON.stringify(t('errors.gateway.streamFailed'))
  return `<script>
(function () {
  if (window.__sepzokCapabilityInjected) return;
  window.__sepzokCapabilityInjected = true;

  var pending = Object.create(null);
  var streams = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-capability') return;
    if (data.type === 'stream') {
      var stream = streams[data.id];
      if (!stream) return;
      if (data.event === 'delta' && typeof data.text === 'string') {
        try { if (stream.onDelta) stream.onDelta(data.text); } catch (e) {}
      } else if (data.event === 'done') {
        delete streams[data.id];
        try { if (stream.onDone) stream.onDone({ text: data.text || '', status: data.status }); } catch (e) {}
      } else if (data.event === 'error') {
        delete streams[data.id];
        try { if (stream.onError) stream.onError(data.error || ${streamFailedFallback}); } catch (e) {}
      }
      return;
    }
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) {
      var failure = new Error(data.error);
      if (data.code) failure.code = data.code;
      entry.reject(failure);
    } else entry.resolve(data.result);
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-capability',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  function createSepzokCapabilityClient() {
    return {
      listCapabilities: function () { return call('listCapabilities'); },
      invoke: function (connectionId, name, args) {
        return call('invoke', {
          connectionId: connectionId,
          name: name,
          arguments: args || {}
        });
      },
      /**
       * Stream invoke. handlers: { onDelta, onDone, onError }
       * Returns { cancel: function }
       */
      invokeStream: function (connectionId, name, args, handlers) {
        var h = handlers || {};
        var id = ++seq;
        streams[id] = {
          onDelta: h.onDelta,
          onDone: h.onDone,
          onError: h.onError
        };
        try {
          parent.postMessage({
            source: 'sepzap-capability',
            type: 'request',
            id: id,
            method: 'invokeStream',
            params: {
              connectionId: connectionId,
              name: name,
              arguments: args || {}
            }
          }, '*');
        } catch (err) {
          delete streams[id];
          if (h.onError) h.onError(err && err.message ? err.message : String(err));
        }
        return {
          cancel: function () {
            try {
              parent.postMessage({
                source: 'sepzap-capability',
                type: 'request',
                id: ++seq,
                method: 'cancelStream',
                params: { streamRequestId: id }
              }, '*');
            } catch (e) {}
            delete streams[id];
          }
        };
      }
    };
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.capability = createSepzokCapabilityClient();
  window.createSepzokCapabilityClient = createSepzokCapabilityClient;

  /* Harness stub is injected separately (HARNESS_BRIDGE) when enabled. */
${installAiBridge()}
${installReplyBridge()}
${installModelSlotBridge()}
${installImageBridge()}
${installOcrBridge()}
${installVideoBridge()}
${installDetectBridge()}
${installDecisionBridge()}
${installHostPermissionBridge()}
${installHostCaptureGate()}

${installSpeechBridge()}

  document.documentElement.setAttribute('data-sepzap-capability', '1');
})();
</script>`
}

/** Injected only when the web.search host plugin is applied. */
export const WEB_BRIDGE = `<script data-sepzok-web>
(function () {
  if (window.__sepzokWebInjected) return;
  if (!window.sepzok || !window.sepzok.capability) return;
  window.__sepzokWebInjected = true;
  window.sepzok.web = {
    search: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-web', 'web_search', {
        body: {
          query: opts.query,
          count: opts.count,
          fromTime: opts.fromTime,
          toTime: opts.toTime,
          site: opts.site,
          mode: opts.mode
        }
      });
    },
    news: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-web', 'news_headlines', {
        body: {
          query: opts.query,
          count: opts.count
        }
      });
    }
  };
})();
</script>`

export const WIDGET_SURFACE_BRIDGE = `<script>
window.__sepzokWidgetSurfaceInjected = true;
window.__sepzokRuntimeSurface = 'widget';
document.documentElement.setAttribute('data-sepzap-surface', 'widget');
document.documentElement.style.overflowX = 'hidden';
if (document.body) document.body.style.overflowX = 'hidden';
else document.addEventListener('DOMContentLoaded', function () {
  if (document.body) document.body.style.overflowX = 'hidden';
});
window.addEventListener('message', function (ev) {
  var data = ev.data;
  if (!data || (data.source !== 'sepzok-widget-host' && data.source !== 'zaoget-widget-host' && data.source !== 'pocket-widget-host') || data.type !== 'tap') return;
  var x = Number(data.x);
  var y = Number(data.y);
  var el = document.elementFromPoint(x, y);
  if (!el) {
    parent.postMessage({ source: 'sepzok-widget', type: 'tap-miss' }, '*');
    return;
  }
  var hit = el.closest('button, a, input, textarea, select, [role=button], [data-widget-hit]');
  if (hit) {
    hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    parent.postMessage({ source: 'sepzok-widget', type: 'tap-handled' }, '*');
  } else {
    parent.postMessage({ source: 'sepzok-widget', type: 'tap-miss' }, '*');
  }
});
</script>`

export const HARNESS_BRIDGE = `<script>
(function () {
  if (window.__sepzokHarnessInjected) return;
  window.__sepzokHarnessInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-harness') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-harness',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.harness = {
    archiveSession: function (options) {
      return call('archiveSession', options || {});
    },
    listRules: function () { return call('listRules'); },
    updateRule: function (options) { return call('updateRule', options || {}); },
    deleteRule: function (id) { return call('deleteRule', { id: id }); },
    listSessions: function () { return call('listSessions'); },
    getEnabledRulesText: function () { return call('getEnabledRulesText'); }
  };
})();
</script>`

/** Host asks the sandboxed preview for a JPEG (Studio annotate). Not a pocket.* API. */
export const PREVIEW_CAPTURE_BRIDGE = `<script data-sepzok-preview-capture>
(function () {
  if (window.__sepzokPreviewCaptureInjected) return;
  window.__sepzokPreviewCaptureInjected = true;
  function captureCanvas() {
    var canvas = document.querySelector('canvas[data-sepzap-screenshot], canvas#game, canvas');
    if (canvas && canvas.width && canvas.height) {
      try { return canvas.toDataURL('image/jpeg', 0.82); } catch (e) {}
    }
    return null;
  }
  function captureForeign() {
    var w = Math.max(1, Math.min(1080, window.innerWidth || 390));
    var h = Math.max(1, Math.min(1920, window.innerHeight || 844));
    return new Promise(function (resolve, reject) {
      try {
        var clone = document.documentElement.cloneNode(true);
        var xhtml = new XMLSerializer().serializeToString(clone);
        var svg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
          '<foreignObject width="100%" height="100%" requiredExtensions="http://www.w3.org/1999/xhtml">' +
          xhtml +
          '</foreignObject></svg>';
        var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        var img = new Image();
        img.onload = function () {
          try {
            var c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            var ctx = c.getContext('2d');
            if (!ctx) { reject(new Error('no ctx')); return; }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL('image/jpeg', 0.82));
          } catch (err) { reject(err); }
        };
        img.onerror = function () { reject(new Error('fo')); };
        img.src = url;
      } catch (err) { reject(err); }
    });
  }
  function capture() {
    var sync = captureCanvas();
    if (sync) return Promise.resolve(sync);
    return captureForeign();
  }
  window.addEventListener('message', function (event) {
    var d = event.data;
    if (!d || d.source !== '${PREVIEW_CAPTURE_HOST_SOURCE}' || d.type !== '${PREVIEW_CAPTURE_TYPE}') return;
    var id = d.id;
    capture().then(function (dataUrl) {
      parent.postMessage({
        source: '${PREVIEW_CAPTURE_PREVIEW_SOURCE}',
        type: '${PREVIEW_CAPTURE_RESULT_TYPE}',
        id: id,
        dataUrl: dataUrl
      }, '*');
    }).catch(function () {
      parent.postMessage({
        source: '${PREVIEW_CAPTURE_PREVIEW_SOURCE}',
        type: '${PREVIEW_CAPTURE_RESULT_TYPE}',
        id: id,
        dataUrl: null
      }, '*');
    });
  });
})();
</script>`
