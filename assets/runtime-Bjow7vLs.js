import{a as e}from"./storeContract-Cvd_dzaw.js";import{n as t}from"./officialAppIds-FWrfc6Bc.js";import{t as n}from"./appStoragePayload-DusTzC-E.js";import{S as r,l as i}from"./runtime-DIFY18xI.js";import{Au as a,Fu as o,Kp as s,Lu as c,Mu as l,Nu as u,_g as ee,ju as te}from"./appRestorePoint-xxog5I94.js";import{i as d}from"./bridgeChannel-8Qi_HMmH.js";import{n as f}from"./speechChoice-BF-i_qjQ.js";import{n as ne,t as p}from"./nativeHostBridge-CLvpnWE8.js";import{a as m,r as h}from"./hostStorage-KKr4wtvj.js";import"./issueJournal-C-4KlbkR.js";function re(e,t){if(!t||!/\.values\s*\.\s*\w/.test(e)||/<script\b[^>]*\bsrc\s*=/i.test(e)||/\blocalStorage\b/.test(e)&&/JSON\s*\.\s*(parse|stringify)\s*\(/.test(e))return[];try{let e=JSON.parse(t)?.collections;return Object.keys(e).filter(t=>{let n=e[t]?.fields;return/^[a-zA-Z0-9_]+$/.test(t)&&n&&typeof n==`object`&&!(`values`in n)})}catch{return[]}}function ie(t=``,n,r){let i=re(t,n),a=Number.isFinite(r);return`<script data-sepzok-store>
(function () {
  if (window.__sepzokStoreInjected) return;
  window.__sepzokStoreInjected = true;

  var pending = Object.create(null);
  var seq = 0;${a?`
  window.__sepzokInitialReadDeadline = function () {
    return Object.keys(pending).some(function (id) { return pending[id].reading; }) ? ${Number(r)} : 0;
  };`:``}

  // Only the JS boundary exposes these views. Keep the protocol and JSON
  // serialization canonical, and never shadow an envelope or prototype key.
  function alias(target, key, read) {
    Object.defineProperty(target, key, {
      configurable: true,
      get: read,
      set: function (value) {
        Object.defineProperty(this, key, { value: value, writable: true, enumerable: true, configurable: true });
      }
    });
  }

  var nested = ${JSON.stringify(i)};
  function present(method, result, model) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return result;
    if (method === 'search' && Array.isArray(result.records) && !('items' in result)) {
      var page = { ...result };
      if (nested.indexOf(model) >= 0) {
        page.records = page.records.map(function (row) {
          if (!row || typeof row !== 'object' || Array.isArray(row) || 'values' in row) return row;
          var copy = { ...row };
          alias(copy, 'values', function () { return copy; });
          return copy;
        });
      }
      alias(page, 'items', function () { return page.records; });
      return page;
    }
    var row = result.record;
    if (method !== 'create' || !row || typeof row !== 'object' || Array.isArray(row)) return result;
    var created = { ...result };
    Object.keys(row).forEach(function (key) {
      if (key in created || key === 'then' || key === 'toJSON' || key.indexOf('__') === 0) return;
      alias(created, key, function () { return row[key]; });
    });
    return created;
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-store') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    clearTimeout(entry.timer);
    delete pending[data.id];
    if (data.error) {
      var err = new Error(data.error);
      if (data.code) err.code = data.code;
      entry.reject(err);
    } else {
      try {
        entry.resolve(present(entry.method, data.result, entry.model));
      } catch (error) {
        // The host already completed the request. Never resend a write.
        console.warn('Could not expose store result fields', error);
        entry.resolve(data.result);
      }
    }
  });

  window.addEventListener('pagehide', function () {
    Object.keys(pending).forEach(function (key) {
      clearTimeout(pending[key].timer);
      pending[key].reject(new Error('已离开页面'));
      delete pending[key];
    });
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      var model = params && params.model;
      var timer = setTimeout(function () {
        delete pending[id];
        var err = new Error('操作超时，请刷新后核对结果');
        err.code = 'result_unknown';
        reject(err);
      }, method === 'open' ? 90000 : 30000);
      pending[id] = { method: method, model: model, resolve: resolve, reject: reject, timer: timer };${a?`
      if (method === 'recordsV2' && params && ${JSON.stringify(e)}.includes(params.op)) {
        pending[id].reading = true;
      }`:``}
      try {
        parent.postMessage({
          source: 'sepzok-store',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.store = {
    search: function (args) { return call('search', args || {}); },
    read: function (args) { return call('read', args || {}); },
    create: function (args) { return call('create', args || {}); },
    write: function (args) { return call('write', args || {}); },
    unlink: function (args) { return call('unlink', args || {}); },
    putBlob: function (args) { return call('putBlob', args || {}); },
    getBlob: function (args) { return call('getBlob', args || {}); },
    recordsV2: function (args) { return call('recordsV2', args || {}); },
    deleteBlob: function (args) { return call('deleteBlob', args || {}); }
  };
})();
<\/script>`}var ae=`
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
  // Internal preset helper. Ordinary localStorage keeps its synchronous semantics.
  // A port belongs to this document only, even if the iframe navigates.
  Object.defineProperty(storage, 'commit', { value: function (key, value) {
    return new Promise(function (resolve, reject) {
      if (typeof key !== 'string' || !key || !(value === null || typeof value === 'string')) {
        throw new Error('Invalid storage mutation');
      }
      rejectStoredValue(value);
      var channel = new MessageChannel();
      var timer = setTimeout(function () { finish(false); }, 10000);
      function finish(ok, reason) {
        clearTimeout(timer);
        channel.port1.close();
        if (!ok) return reject(new Error(reason || 'Storage write not confirmed'));
        if (value === null) delete data[key];
        else data[key] = value;
        resolve();
      }
      channel.port1.onmessage = function (event) { finish(event.data && event.data.ok === true, event.data && event.data.reason); };
      try {
        parent.postMessage({
          source: 'sepzap-storage', type: 'mutate',
          method: value === null ? 'removeItem' : 'setItem', key: key, value: value, before: data
        }, '*', [channel.port2]);
      } catch (e) { channel.port2.close(); finish(false); }
    });
  } });
`;function oe(){return ae.replace(`__APP_STORAGE_FILE_ERROR__`,JSON.stringify(i(`errors.storage.fileInAppStorage`)))}function g(e){return n(e),`(function (initial) {\n${oe()}\n})(${JSON.stringify(e)});`}var se=`/** Shared DOM + console ring for Studio Agent observe (classic script). */
(function () {
  if (window.__sepzokAgentHelpers) return;
  window.__sepzokAgentHelpers = true;

  var LOG_CAP = 30;
  var logs = [];

  function stringifyArg(a) {
    if (typeof a === 'string') return a;
    if (a && a.message) return a.message;
    try {
      return String(a);
    } catch (e) {
      return '';
    }
  }

  function pushLog(level, args) {
    var msg = '[' + level + '] ' + Array.prototype.map.call(args, stringifyArg).join(' ');
    logs.push(msg);
    if (logs.length > LOG_CAP) logs.shift();
    return msg;
  }

  window.__sepzokReadAgentLogs = function () {
    return logs.slice();
  };

  function sendRuntime(payload) {
    try {
      parent.postMessage({ source: 'sepzok-runtime', payload: payload }, '*');
    } catch (e) {}
    try {
      if (window.StudioToolHost && window.StudioToolHost.noteError) {
        var kind = payload && payload.type === 'console' ? 'console' : 'error';
        window.StudioToolHost.noteError(kind, String((payload && payload.message) || ''));
      }
    } catch (e2) {}
  }

  function hookConsole(level) {
    var orig = console[level] ? console[level].bind(console) : function () {};
    console[level] = function () {
      try {
        sendRuntime({ type: 'console', message: pushLog(level, arguments) });
      } catch (e) {}
      return orig.apply(console, arguments);
    };
  }

  hookConsole('log');
  hookConsole('info');
  hookConsole('warn');
  hookConsole('error');

  window.addEventListener('error', function (ev) {
    sendRuntime({
      type: 'error',
      message: ev.message || (ev.error && ev.error.message) || 'error',
    });
  });
  window.addEventListener('unhandledrejection', function (ev) {
    var reason = ev.reason;
    sendRuntime({
      type: 'unhandledrejection',
      message: reason && reason.message ? reason.message : String(reason),
    });
  });

  function qs(sel, optional) {
    var el = document.querySelector(sel);
    if (!el && !optional) throw new Error('未找到元素：' + sel);
    return el;
  }

  /**
   * True while a running animation or transition is taking the element to a
   * non-zero opacity (an entrance fade). The frame right after a click is
   * still at opacity 0 although the user sees the element appear at once.
   */
  function isFadingIn(el) {
    if (typeof el.getAnimations !== 'function') return false;
    return el.getAnimations().some(function (a) {
      if (a.playState !== 'running' || a.playbackRate <= 0) return false;
      var timing = a.effect && a.effect.getTiming && a.effect.getTiming();
      if (timing && (timing.delay > 0 || timing.iterations !== 1 || timing.direction !== 'normal')) return false;
      var kf = a.effect && typeof a.effect.getKeyframes === 'function' ? a.effect.getKeyframes() : [];
      var opacity = kf.filter(function (k) { return k.opacity !== undefined; });
      if (!opacity.length) return false;
      function offset(frame) {
        return frame.computedOffset != null ? frame.computedOffset : frame.offset;
      }
      var end = opacity[opacity.length - 1];
      if (offset(end) === 1) return Number(end.opacity) > 0 && Number(opacity[0].opacity) === 0;
      return offset(opacity[0]) === 0 && Number(opacity[0].opacity) === 0;
    });
  }

  function isVisible(el) {
    if (!el) return false;
    var style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (style.opacity === '0' && !isFadingIn(el)) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function clickEl(el) {
    if (typeof el.click === 'function') el.click();
    else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  }

  function fillEl(el, value) {
    el.focus();
    el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function captureCanvasSync() {
    var canvas = document.querySelector('canvas[data-sepzap-screenshot], canvas#game, canvas');
    if (canvas && canvas.width && canvas.height) {
      try {
        return canvas.toDataURL('image/jpeg', 0.72);
      } catch (e) {}
    }
    return null;
  }

  function captureForeignObject() {
    var w = Math.max(1, Math.min(320, window.innerWidth || 320));
    var h = Math.max(1, Math.min(480, window.innerHeight || 480));
    return new Promise(function (resolve, reject) {
      try {
        var clone = document.documentElement.cloneNode(true);
        var xhtml = new XMLSerializer().serializeToString(clone);
        var svg =
          '<svg xmlns="http://www.w3.org/2000/svg" width="' +
          w +
          '" height="' +
          h +
          '">' +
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
            if (!ctx) {
              reject(new Error('无法创建截图画布'));
              return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(c.toDataURL('image/jpeg', 0.72));
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = function () {
          reject(new Error('截图 foreignObject 加载失败'));
        };
        img.src = url;
      } catch (err) {
        reject(err);
      }
    });
  }

  function captureRootDataUrl() {
    var sync = captureCanvasSync();
    if (sync) return Promise.resolve(sync);
    return captureForeignObject();
  }

  function captureForHost() {
    var sync = captureCanvasSync();
    if (sync) return Promise.resolve({ dataUrl: sync });
    return captureForeignObject().then(
      function (dataUrl) {
        return { dataUrl: dataUrl };
      },
      function () {
        return { needHostShot: true };
      },
    );
  }

  // Enabled only by the UI suite, never by preview probes. No field values,
  // selectors or text leave the page. Coordinates are fractions of its viewport.
  function observeTest() {
    function send(event) {
      var rect = event.target instanceof Element && event.target.getBoundingClientRect();
      var x = rect ? (rect.left + rect.width / 2) / innerWidth : 0.5;
      var y = rect ? (rect.top + rect.height / 2) / innerHeight : 0.5;
      if (window.StudioTestDisplay && typeof window.StudioTestDisplay.action === 'function') {
        window.StudioTestDisplay.action(event.type, x, y);
      } else if (window.parent !== window) {
        parent.postMessage({ source: 'sepzok-ui-action', kind: event.type, x: x, y: y }, '*');
      }
    }
    ['click', 'input', 'scroll'].forEach(function (kind) {
      window.addEventListener(kind, send, true);
    });
    // Old WebViews lack inert. Never consume an automated, untrusted event.
    ['keydown', 'keyup', 'keypress', 'beforeinput', 'paste', 'drop'].forEach(function (kind) {
      window.addEventListener(kind, function (event) {
        if (!event.isTrusted) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    });
  }

  window.__sepzokDom = {
    observeTest: observeTest,
    qs: qs,
    isVisible: isVisible,
    isFadingIn: isFadingIn,
    clickEl: clickEl,
    fillEl: fillEl,
    captureRootDataUrl: captureRootDataUrl,
    captureForHost: captureForHost,
  };
})();
`,ce=`/** Step-wise host↔iframe protocol for interact_preview (classic script). */
(function () {
  if (window.__sepzokInteractInjected) return;
  window.__sepzokInteractInjected = true;

  var dom = window.__sepzokDom || {};
  var refMap = Object.create(null);

  function postResponse(id, ok, result, error) {
    var payload = {
      source: 'sepzap-interact',
      type: 'response',
      id: id,
      ok: !!ok,
      result: result || null,
      error: error || '',
    };
    try {
      parent.postMessage(payload, '*');
    } catch (e) {}
    try {
      if (window.StudioToolHost && window.StudioToolHost.noteInteract) {
        window.StudioToolHost.noteInteract(JSON.stringify(payload));
      }
    } catch (e2) {}
  }

  function escapeAttr(s) {
    return String(s || '').replace(/\\\\/g, '\\\\\\\\').replace(/"/g, '\\\\"');
  }

  function roleOf(el) {
    var explicit = el.getAttribute('role');
    if (explicit) return explicit;
    var tag = (el.tagName || '').toLowerCase();
    if (tag === 'button') return 'button';
    if (tag === 'a') return 'link';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return 'combobox';
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') return 'heading';
    if (tag === 'label') return 'label';
    if (tag === 'input') {
      var t = String(el.type || 'text').toLowerCase();
      if (t === 'hidden') return '';
      if (t === 'checkbox') return 'checkbox';
      if (t === 'radio') return 'radio';
      if (t === 'submit' || t === 'button' || t === 'reset') return 'button';
      return 'textbox';
    }
    return '';
  }

  function nameOf(el) {
    var aria = el.getAttribute('aria-label');
    if (aria && String(aria).trim()) return String(aria).trim();
    if (el.id) {
      try {
        var lab = document.querySelector('label[for="' + el.id + '"]');
        if (lab) {
          var lt = (lab.textContent || '').trim().replace(/\\s+/g, ' ');
          if (lt) return lt;
        }
      } catch (e) {}
    }
    var ph = el.getAttribute('placeholder');
    var text = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ');
    if (text) return text.slice(0, 80);
    if (ph) return String(ph).trim();
    return '';
  }

  function collectNodes() {
    var list = document.querySelectorAll(
      'button, a[href], input, textarea, select, [role="button"], [role="link"], [role="textbox"], [role="checkbox"], [role="radio"], [role="combobox"], [role="tab"], [role="menuitem"], h1, h2, h3, label',
    );
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (dom.isVisible(list[i])) out.push(list[i]);
    }
    return out;
  }

  function takeSnapshot() {
    refMap = Object.create(null);
    var nodes = collectNodes();
    var lines = [];
    var n = 0;
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var role = roleOf(el);
      if (!role) continue;
      n += 1;
      var ref = 'e' + n;
      refMap[ref] = el;
      var name = nameOf(el);
      var extra = '';
      if (role === 'textbox' || role === 'combobox') {
        extra = ' value="' + escapeAttr(el.value) + '"';
      }
      if (role === 'checkbox' || role === 'radio') {
        extra = el.checked ? ' checked' : '';
      }
      var namePart = name ? ' "' + escapeAttr(name) + '"' : '';
      lines.push('- ' + role + namePart + ' [ref=' + ref + ']' + extra);
    }
    return lines.join('\\n');
  }

  function withLogs(result) {
    result = result || {};
    if (typeof window.__sepzokReadAgentLogs === 'function') {
      result.logs = window.__sepzokReadAgentLogs();
    }
    return result;
  }

  function resolveTarget(payload) {
    var p = payload || {};
    var ref = p.ref != null ? String(p.ref) : '';
    var selector = p.selector != null ? String(p.selector) : '';
    if (ref) {
      var el = refMap[ref];
      if (!el) throw new Error('过期或未知 ref：' + ref + '（请先 snapshot）');
      if (!dom.isVisible(el)) throw new Error('元素不可见：' + ref);
      return el;
    }
    if (selector) {
      var matches = document.querySelectorAll(selector);
      if (matches.length === 0) throw new Error('未找到元素：' + selector);
      if (matches.length !== 1) {
        throw new Error('选择器匹配 ' + matches.length + ' 个，请用 snapshot ref');
      }
      var one = matches[0];
      if (!dom.isVisible(one)) throw new Error('元素不可见：' + selector);
      return one;
    }
    throw new Error('需要 ref 或 selector');
  }

  function waitOnce(payload) {
    var text = payload && payload.text != null ? String(payload.text) : '';
    if (payload && (payload.ref || payload.selector)) {
      var el = resolveTarget(payload);
      if (!text) return true;
      var got = ((el.value != null ? el.value : '') + ' ' + (el.textContent || '')).trim();
      if (got.indexOf(text) < 0) throw new Error('文本尚未出现');
      return true;
    }
    if (text) {
      var body = (document.body && document.body.textContent) || '';
      if (body.indexOf(text) < 0) throw new Error('文本尚未出现');
      return true;
    }
    throw new Error('wait 需要 ref、selector 或 text');
  }

  function waitFor(payload, timeoutMs) {
    var deadline = Date.now() + timeoutMs;
    return new Promise(function (resolve, reject) {
      function tick() {
        try {
          waitOnce(payload);
          resolve();
          return;
        } catch (err) {
          if (Date.now() >= deadline) {
            var msg = err && err.message ? err.message : String(err);
            reject(new Error('等待超时：' + msg));
            return;
          }
          setTimeout(tick, 50);
        }
      }
      tick();
    });
  }

  function runRequest(action, payload) {
    payload = payload || {};
    var timeoutMs = Number(payload.timeoutMs);
    if (!Number.isFinite(timeoutMs) || timeoutMs < 0) timeoutMs = 1500;
    if (timeoutMs > 4000) timeoutMs = 4000;

    if (action === 'snapshot') {
      return withLogs({ snapshot: takeSnapshot() });
    }
    if (action === 'click') {
      dom.clickEl(resolveTarget(payload));
      return withLogs({ snapshot: takeSnapshot() });
    }
    if (action === 'fill') {
      dom.fillEl(resolveTarget(payload), payload.value == null ? '' : payload.value);
      return withLogs({ snapshot: takeSnapshot() });
    }
    if (action === 'screenshot') {
      return dom.captureForHost().then(function (shot) {
        return withLogs(shot);
      });
    }
    if (action === 'wait') {
      return waitFor(payload, timeoutMs).then(function () {
        return withLogs({ snapshot: takeSnapshot() });
      });
    }
    throw new Error('未知 action：' + action);
  }

  function handle(data) {
    var id = data.id;
    var action = String(data.action || '');
    var payload = data.payload || {};
    function replyOk(result) {
      postResponse(id, true, result, '');
    }
    function replyErr(err) {
      var msg = err && err.message ? err.message : String(err);
      postResponse(id, false, null, msg);
    }
    try {
      var out = runRequest(action, payload);
      if (out && typeof out.then === 'function') {
        out.then(replyOk, replyErr);
        return;
      }
      replyOk(out);
    } catch (err) {
      replyErr(err);
    }
  }

  window.__sepzokInteract = function (req) {
    req = req || {};
    var action = String(req.action || '');
    var payload = req.payload != null ? req.payload : req;
    return runRequest(action, payload);
  };

  window.addEventListener('message', function (event) {
    if (event.source !== parent) return;
    var data = event.data;
    if (!data || data.source !== 'sepzap-interact' || data.type !== 'request') return;
    handle(data);
  });

  try {
    parent.postMessage({ source: 'sepzap-interact', type: 'ready' }, '*');
  } catch (e) {}
  try {
    if (window.StudioToolHost && window.StudioToolHost.noteReady) {
      window.StudioToolHost.noteReady();
    }
  } catch (e2) {}
})();
`,le=`/** pocketTest API for light-app run_tests (classic script). */
(function () {
  if (window.__sepzokTestInjected) return;
  window.__sepzokTestInjected = true;

  var results = [];
  var screenshots = [];
  var invokes = [];
  var pendingTests = [];
  var doneSent = false;
  var dom = window.__sepzokDom || {};

  function post(type, payload) {
    try {
      parent.postMessage({ source: 'sepzap-test', type: type, payload: payload }, '*');
    } catch (e) {}
    try {
      if (window.StudioToolHost && window.StudioToolHost.noteTest) {
        window.StudioToolHost.noteTest(JSON.stringify({ type: type, payload: payload }));
      }
    } catch (e2) {}
  }

  // Test frames only. Observe malformed writes even if optimistic UI catches
  // the error. Do not copy values, retry writes or change assertion outcomes.
  var recordAdvice = '';
  var discardedNumbers = new WeakSet();
  var discardedCount = 0;
  var watchedActions = new Set();
  var clickNumber = 0;
  var waitNumber = 0;
  function observeRecordWrites() {
    var store = window.sepzok && window.sepzok.store;
    if (!store || typeof store.recordsV2 !== 'function') return;
    var original = store.recordsV2;
    store.recordsV2 = function (params) {
      if (params && (params.op === 'update' || params.op === 'remove') && !params.revision) {
        recordAdvice = 'records.' + params.op + ': missing revision. Keep the original row from records.list(), use the new row returned by update, and verify by reading again.';
      }
      // Named checks follow only their write and its readback. For DOM-only
      // clicks, wait for the chain started synchronously by that handler
      // (e.g. list -> update -> list) without treating a read as a save.
      var observers = [];
      var target;
      if (params && params.table) {
        watchedActions.forEach(function (action) {
          var write = action.write;
          if (!write) {
            if (action.dispatching) action.tables.add(params.table);
            if (!action.tables.has(params.table)) return;
          } else if (write.matches(params)) {
            target = write;
            write.started++;
          } else if (!write.started || write.table !== params.table ||
              !(['page', 'sum', 'count'].indexOf(params.op) >= 0 || (params.op === 'get' && params.id === write.id))) return;
          action.pending++;
          observers.push(action);
        });
      }
      if (!observers.length) return original.apply(this, arguments);
      var isWrite = ['add', 'update', 'remove'].indexOf(params.op) >= 0;
      var isRead = ['get', 'page', 'sum', 'count'].indexOf(params.op) >= 0;
      function settled(failed) {
        observers.forEach(function (action) {
          action.pending--;
          if (isWrite) {
            if (failed) action.writeErrors++;
            else action.writes++;
          } else if (isRead) {
            if (failed) action.readErrors++;
            else action.reads++;
          }
        });
      }
      function failed(error) {
        settled(true);
        throw error;
      }
      try {
        return original.apply(this, arguments).then(function (value) {
          if (target && params.op === 'add') {
            if (!value || !value.id || (target.id && target.id !== value.id)) target.duplicate = true;
            target.id = value && value.id;
          }
          settled(false);
          return value;
        }, failed);
      } catch (error) {
        return failed(error);
      }
    };
  }

  function finishPayload(ok, extraMessage) {
    if (doneSent) return;
    doneSent = true;
    var logs = typeof window.__sepzokReadAgentLogs === 'function' ? window.__sepzokReadAgentLogs() : [];
    // A handled exception can otherwise surface only as a failed DOM condition.
    // Never copy a log line, value, variable name or stack into the tool message.
    var advice = '';
    if (!ok && Array.isArray(logs) && logs.some(function (line) {
      return typeof line === 'string' && /^\\[error\\] (?:TypeError: )?(?:pending\\w*|submission|save)\\.save is not a function\\b/i.test(line);
    })) {
      advice = 'A save method was missing. If using records.prepareAdd, it returns a function. Call await save() directly and reuse it for retries.';
    }
    if (!ok && discardedCount) {
      advice += ' A number field discarded a nonnumeric fill. Check its actual value before testing validation. Use a valid number for conversion and an empty value for required-field validation.';
    }
    post('done', {
      ok: !!ok,
      results: results.slice(),
      screenshots: screenshots.slice(),
      invokes: invokes.slice(),
      logs: logs,
      message: [extraMessage, recordAdvice, advice].filter(Boolean).join('\\n'),
    });
  }

  function wrapCapability() {
    if (!window.sepzok || !window.sepzok.capability) return;
    var cap = window.sepzok.capability;
    if (cap.__sepzokTestWrapped) return;
    function wrapFn(fn, method) {
      return function () {
        var args = Array.prototype.slice.call(arguments);
        var entry = { method: method, connectionId: '', name: '', at: Date.now() };
        if (method === 'invoke' || method === 'invokeStream') {
          entry.connectionId = String(args[0] || '');
          entry.name = String(args[1] || '');
        }
        invokes.push(entry);
        return fn.apply(cap, args);
      };
    }
    if (typeof cap.invoke === 'function') cap.invoke = wrapFn(cap.invoke, 'invoke');
    if (typeof cap.invokeStream === 'function') {
      cap.invokeStream = wrapFn(cap.invokeStream, 'invokeStream');
    }
    if (typeof cap.listCapabilities === 'function') {
      cap.listCapabilities = wrapFn(cap.listCapabilities, 'listCapabilities');
    }
    cap.__sepzokTestWrapped = true;
  }

  wrapCapability();
  setTimeout(wrapCapability, 0);
  /**
   * Resolves once the document has been parsed (DOMContentLoaded always fires)
   * and the first frame has been rendered, so boxes have real geometry.
   * A frame the browser throttles may never deliver an animation frame, so the
   * wait is bounded and the test body then runs and reports what it sees.
   */
  function documentParsed() {
    return new Promise(function (resolve) {
      function firstFrame() {
        var settled = false;
        function go() {
          if (settled) return;
          settled = true;
          resolve();
        }
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(function () {
            setTimeout(go, 0);
          });
        }
        setTimeout(go, 200);
      }
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', firstFrame, { once: true });
      } else {
        firstFrame();
      }
    });
  }

  // Test frames only. Yield to in-flight initial reads, including the next page.
  // Leave time for the actual test even if a read never settles. Never retry it.
  function afterInitialReads() {
    var pending = window.__sepzokInitialReadDeadline;
    if (typeof pending !== 'function') return;
    var limit = Math.min(Date.now() + 500, pending() - 250);
    if (!Number.isFinite(limit) || limit <= Date.now()) return;
    return new Promise(function (resolve) {
      var checks = 32; // Also bound tests with a frozen wall clock.
      function check() {
        var remaining = limit - Date.now();
        if (remaining <= 0 || checks-- <= 0 || !pending()) return resolve();
        setTimeout(check, Math.min(16, remaining));
      }
      check();
    });
  }

  var assertApi = {
    equal: function (a, b, msg) {
      if (a !== b) throw new Error(msg || 'expected ' + b + ', got ' + a);
    },
    notEqual: function (a, b, msg) {
      if (a === b) throw new Error(msg || 'Expected distinct values');
    },
    ok: function (v, msg) {
      if (!v) throw new Error(msg || 'expected truthy');
    },
    deepEqual: function (a, b, msg) {
      var sa = JSON.stringify(a);
      var sb = JSON.stringify(b);
      if (sa !== sb) throw new Error(msg || 'deepEqual failed: ' + sa + ' !== ' + sb);
    },
  };

  function testTarget(target) {
    if (typeof target === 'string') return dom.qs(target);
    if (target instanceof Element && target.ownerDocument === document && target.isConnected) return target;
    if (typeof target === 'function') throw new TypeError('Pass a CSS selector or connected element to assertions, e.g. expectText(row().querySelector(selector), text). For a removed row use expectCount(selector, 0).');
    throw new TypeError('Expected a CSS selector or a connected element in this document');
  }

  // Detached Android test WebViews can hold an active entrance fade at
  // frame zero. Use the same fade rules for a row and its descendants.
  function visible(el) {
    if (!el || !dom.isVisible(el)) return false;
    for (var parent = el.parentElement; parent; parent = parent.parentElement) {
      var style = window.getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      if (style.opacity === '0' && !dom.isFadingIn(parent)) return false;
    }
    return true;
  }

  // Always query the current DOM. Nested lists and hidden templates can carry
  // the same name. Never choose between two visible matches by position.
  function findRow(rows, field, text) {
    if (typeof text !== 'string' || !text.trim()) throw new TypeError('Pass an exact non-empty row name');
    var found = null;
    document.querySelectorAll(rows).forEach(function (row) {
      if (!visible(row)) return;
      var match = Array.from(row.querySelectorAll(field)).some(function (node) {
        return node.closest(rows) === row && visible(node) && (node.innerText || '').trim() === text.trim();
      });
      if (!match) return;
      if (found) throw new Error('Multiple visible rows match. Narrow the row selector.');
      found = row;
    });
    return found;
  }

  function watchRecord(write) {
    var op = write.op;
    var table = write.table === undefined ? 'records' : write.table;
    var key = op === 'add' ? write.title : write.id;
    if (['add', 'update', 'remove'].indexOf(op) < 0 || typeof key !== 'string' || !key.trim() ||
        typeof table !== 'string' || !table.trim()) {
      throw new TypeError('Expected a record op and id (title for add). For update/remove pass the actual saved row.id, e.g. { op: \\'update\\', id: item.id }.');
    }
    return {
      identity: JSON.stringify([table, op === 'add' ? 'title' : 'id', key]),
      table: table, id: op === 'add' ? null : key, started: 0, duplicate: false,
      matches: function (params) {
        return params.op === op && params.table === table &&
          (op === 'add' ? params.values && params.values.title === key : params.id === key);
      },
    };
  }

  // Failure evidence is scoped to one action. Same-table activity is not
  // proof of a particular save. Keep only counters, never values or code.
  function observations(action) {
    if (!action.writes && !action.reads && !action.writeErrors && !action.readErrors) return '';
    return (action.write ? ' Matched writes' : ' Observed same-table writes') +
      ' resolved/failed: ' + action.writes + '/' + action.writeErrors +
      '; observed reads resolved/failed: ' + action.reads + '/' + action.readErrors + '.';
  }

  function waitForCondition(condition, timeoutMs, timeoutMessage) {
    return new Promise(function (resolve, reject) {
      var limit = timeoutMs == null ? 2000 : timeoutMs;
      if (typeof condition !== 'function' || !Number.isFinite(limit) || limit < 0) {
        reject(new TypeError('Use await pocketTest.waitFor(() => condition, timeoutMs)'));
        return;
      }
      var until = Date.now() + Math.min(limit, 5000);
      function check() {
        try {
          var value = condition();
          if (value && typeof value.then === 'function') {
            Promise.resolve(value).catch(function () { /* report the invalid predicate once below */ });
            throw new TypeError('waitFor needs a synchronous condition');
          }
          if (value) return resolve();
          if (Date.now() >= until) return reject(new Error(timeoutMessage));
          setTimeout(check, 30);
        } catch (err) {
          reject(err);
        }
      }
      check();
    });
  }

  // Resolve on each check until ready. Never replay a click to wait for its effect.
  function clickTarget(target) {
    var value = typeof target === 'function' ? target() : target;
    if (value == null && typeof target === 'function') return null;
    if (typeof value === 'string') return dom.qs(value, true);
    return testTarget(value);
  }

  // The click and the app's writes happen once.
  // A DOM-only condition does not certify persistence. For a named write, also
  // require its actual resolution, even if the app handles the rejection.
  async function clickAndWait(target, condition, write) {
    var step = 'Click ' + (++clickNumber) + ': ';
    var watch = write == null ? null : watchRecord(write);
    var deadline = Date.now() + 2000;
    var el, blocked;
    function ready() {
      el = clickTarget(target);
      blocked = !el ? 'missing' : !visible(el) ? 'hidden' :
        el.matches(':disabled, [aria-disabled="true"]') ? 'disabled' : '';
      return !blocked;
    }
    if (!ready()) {
      try {
        await waitForCondition(ready, Math.max(0, deadline - Date.now()), 'target timeout');
      } catch (err) {
        if (!err || err.message !== 'target timeout') throw err;
        if (blocked === 'disabled') throw new Error(step + 'Disabled target. Check the limit or release busy before rendering the updated row. Inspect the handler, do not repeat preview clicks.');
        if (blocked === 'missing') throw new Error(step + 'Target not found. Locate the current row by name inside () => row()?.querySelector(selector).');
        throw new Error(step + 'Expected a visible target. Click its visible label if the input is hidden.');
      }
      if (Date.now() >= deadline || !ready()) throw new Error(step + 'Target changed before click. Provide a fresh row locator.');
    }
    if (watch) {
      watchedActions.forEach(function (other) {
        if (other.write && other.write.identity === watch.identity) throw new Error('Await the previous action on this record first.');
      });
    }
    var action = {
      write: watch, pending: 0, dispatching: true, tables: new Set(),
      writes: 0, reads: 0, writeErrors: 0, readErrors: 0,
    };
    var checked = el.type === 'checkbox' ? !!el.checked : null;
    watchedActions.add(action);
    try {
      dom.clickEl(el);
      action.dispatching = false;
      await waitForCondition(function () {
        if (watch) {
          if (action.writeErrors) throw new Error(step + 'The target write failed. Read the current row before editing again.' + observations(action));
          if (action.readErrors) throw new Error(step + 'Observed readback failed. Check the read before repeating a write.' + observations(action));
          if (watch.duplicate) throw new Error(step + 'Expected one saved record ID. Reuse one prepared submission.');
          if (!watch.started) return false;
        }
        if (action.pending) return false;
        return condition();
      }, Math.max(0, deadline - Date.now()), 'pocketTest.waitFor timed out');
    } catch (err) {
      if (err && err.message && err.message === 'pocketTest.waitFor timed out') {
        if (watch && !watch.started) throw new Error(step + 'No matching write started. Check the selected row and action.');
        if (action.pending) throw new Error(step + 'Record operation still pending. Read back before retrying.' + observations(action));
        var hint = action.writeErrors ? 'Check the handler and the revision used for the write.'
          : action.readErrors ? 'Check the read and rendering after the click.'
          : 'Compare this step in tests/ui.js with the handler and the expected value.';
        if (watch && action.writes > 0 && !action.writeErrors && !action.readErrors) {
          hint += ' The target write resolved. Verify the intermediate state after this click before expecting the result of later actions.';
        }
        if (checked !== null) hint += ' Checkbox checked before click: ' + checked + '. Verify the previous step and expected toggle direction.';
        throw new Error(step + 'Click result timed out.' + observations(action) + ' ' + hint);
      }
      throw err;
    } finally {
      watchedActions.delete(action);
    }
  }

  // Explicit UI state only. Never proxy a general click or infer a label by text.
  async function setChecked(target, wanted, condition) {
    if (typeof wanted !== 'boolean') throw new TypeError('Use check(locator, true or false)');
    var deadline = Date.now() + 2000;
    function locate() {
      var input = clickTarget(target);
      if (!input) return null;
      if (!input.matches('input[type="checkbox"]')) throw new Error('Expected a native checkbox');
      if (input.matches(':disabled, [aria-disabled="true"]')) throw new Error('Disabled checkbox');
      var control = input;
      if (!visible(input)) {
        var labels = Array.from(input.labels || []).filter(function (label) {
          return label.control === input && visible(label);
        });
        if (labels.length !== 1 || labels[0].matches('[aria-disabled="true"]')) {
          throw new Error('Expected one visible enabled label linked to this checkbox');
        }
        control = labels[0];
      }
      return { input: input, control: control };
    }
    var current = locate();
    if (!current) {
      await waitForCondition(locate, Math.max(0, deadline - Date.now()), 'Checkbox not found');
      current = locate();
      if (!current) throw new Error('Checkbox changed before click');
    }
    if (current.input.checked !== wanted) dom.clickEl(current.control);
    await waitForCondition(function () {
      var next = clickTarget(target);
      if (!next || !next.matches('input[type="checkbox"]') || next.checked !== wanted) return false;
      return condition ? condition() : true;
    }, Math.max(0, deadline - Date.now()), 'Expected checked=' + wanted + ' and the corresponding UI result. Check the handler and the preceding test step.');
  }

  var api = {
    check: function (target, wanted, condition) {
      if (arguments.length !== 2 && (arguments.length !== 3 || typeof condition !== 'function')) {
        throw new TypeError('Use check(locator, boolean) with an optional synchronous UI condition. To verify a write use click(locator, condition, write).');
      }
      var action = setChecked(target, wanted, condition);
      pendingTests.push(action);
      return action;
    },
    row: findRow,
    assert: assertApi,
    expect: function (condition, message) {
      if (typeof condition !== 'boolean') throw new TypeError('Use pocketTest.expect(boolean) or pocketTest.assert.equal(actual, expected)');
      assertApi.ok(condition, message);
    },
    click: function (selector, condition, write) {
      if (typeof condition !== 'function') {
        if (write != null) throw new TypeError('A write check requires a synchronous condition function');
        if (typeof selector === 'function') {
          if (arguments.length !== 1) throw new TypeError('Pass click(locator, condition, write) with a synchronous condition function.');
          // Like click(element), dispatch synchronously once. Only the form
          // with a postcondition waits for rendering or asynchronous writes.
          var target = selector();
          if (target && typeof target.then === 'function') {
            void Promise.resolve(target).catch(function () {});
            throw new TypeError('A click locator must return a connected element synchronously.');
          }
          if (!target) throw new Error('Target not found. For dynamic rows use click(locator, condition).');
          var el = testTarget(target);
          if (!visible(el)) throw new Error('Expected a visible target. Click its visible label if the input is hidden.');
          if (el.matches(':disabled, [aria-disabled="true"]')) throw new Error('Disabled target. Assert the disabled state at a limit instead.');
          return dom.clickEl(el);
        }
        return dom.clickEl(testTarget(selector));
      }
      var action = clickAndWait(selector, condition, write);
      pendingTests.push(action);
      return action;
    },
    fill: function (selector, value) {
      var el = testTarget(selector);
      dom.fillEl(el, value);
      if (discardedNumbers.delete(el)) discardedCount--;
      if (el.type === 'number' && el.value === '' && typeof value === 'string' && value !== '') {
        // A handler may have cleared a valid number. Check native parsing in
        // isolation, without dispatching a second input or retaining its value.
        var probe = document.createElement('input');
        probe.type = 'number';
        probe.value = value;
        if (probe.value === '') {
          discardedNumbers.add(el);
          discardedCount++;
        }
      }
    },
    // Wait only for an observable state. Never repeat a click or a write.
    wait: function (condition, timeoutMs) {
      if (typeof condition !== 'function') throw new TypeError('No wait(ms). Use await pocketTest.waitFor(() => observableCondition).');
      return api.waitFor(condition, timeoutMs);
    },
    waitFor: function (condition, timeoutMs) {
      return waitForCondition(condition, timeoutMs, 'pocketTest.waitFor timed out (waitFor #' + (++waitNumber) + ' in tests/ui.js)');
    },
    expectVisible: function (selector) {
      var el = testTarget(selector);
      if (!visible(el)) throw new Error('元素不可见：' + selector);
    },
    expectHidden: function (selector) {
      // An absent target may be a typo. For removed nodes use expectCount(selector, 0).
      if (visible(testTarget(selector))) throw new Error('Element is still visible. Check computed display and CSS overriding [hidden].');
    },
    expectText: function (selector, text) {
      var el = testTarget(selector);
      var got = (el.textContent || '').trim();
      var want = String(text);
      if (got.indexOf(want) < 0) {
        throw new Error('文本不包含「' + want + '」（实际：' + got.slice(0, 80) + '）');
      }
    },
    expectValue: function (selector, value) {
      var el = testTarget(selector);
      if (!el.matches('input, textarea, select') || (typeof value !== 'string' && typeof value !== 'number')) {
        throw new TypeError('Expected a form field and its string or numeric value');
      }
      if (el.value !== String(value)) throw new Error('Unexpected field value');
    },
    expectCount: function (selector, n) {
      var count = document.querySelectorAll(selector).length;
      if (count !== Number(n)) {
        throw new Error('期望 ' + n + ' 个「' + selector + '」，实际 ' + count);
      }
    },
    expectInvoked: function (opts) {
      var o = opts || {};
      var cid = String(o.connectionId || '');
      var name = String(o.name || '');
      var times = o.times == null ? 1 : Number(o.times);
      var matched = invokes.filter(function (x) {
        if (x.method !== 'invoke' && x.method !== 'invokeStream') return false;
        if (cid && x.connectionId !== cid) return false;
        if (name && x.name !== name) return false;
        return true;
      });
      if (matched.length < times) {
        throw new Error(
          '期望 invoke ' + cid + '/' + name + ' ≥' + times + ' 次，实际 ' + matched.length,
        );
      }
    },
    screenshot: function (label) {
      return dom.captureRootDataUrl().then(
        function (dataUrl) {
          screenshots.push({
            label: String(label || 'shot-' + (screenshots.length + 1)),
            dataUrl: dataUrl,
          });
          post('screenshot', { label: String(label || ''), dataUrl: dataUrl });
          return dataUrl;
        },
        function (err) {
          var msg = err && err.message ? err.message : String(err);
          results.push({ ok: false, name: 'screenshot', detail: msg });
          throw err;
        },
      );
    },
    test: function (name, fn) {
      var p;
      try {
        var ret = fn();
        if (ret && typeof ret.then === 'function') {
          p = Promise.resolve(ret).then(
            function () {
              results.push({ ok: true, name: String(name), detail: '' });
            },
            function (err) {
              var msg = err && err.message ? err.message : String(err);
              results.push({ ok: false, name: String(name), detail: msg });
              throw err;
            },
          );
          pendingTests.push(p);
          return p;
        }
        results.push({ ok: true, name: String(name), detail: '' });
      } catch (err) {
        var msg2 = err && err.message ? err.message : String(err);
        results.push({ ok: false, name: String(name), detail: msg2 });
        throw err;
      }
    },
    run: function (fn) {
      // tests/ui.js is injected while the document is still being parsed, so
      // nothing has been laid out yet: every element has a 0x0 box and
      // expectVisible fails on a correct app. Start after parsing finishes.
      return documentParsed()
        .then(afterInitialReads)
        .then(function () {
          observeRecordWrites();
          return fn();
        })
        .then(function () {
          return Promise.all(pendingTests.slice());
        })
        .then(function () {
          var ok = results.every(function (r) {
            return r.ok;
          });
          finishPayload(ok);
        })
        .catch(function (err) {
          var msg = err && err.message ? err.message : String(err);
          if (
            !results.some(function (r) {
              return !r.ok;
            })
          ) {
            results.push({ ok: false, name: 'run', detail: msg });
          }
          finishPayload(false, msg);
        });
    },
    done: function (ok) {
      return Promise.all(pendingTests.slice()).then(
        function () {
          var pass = ok == null ? results.every(function (r) { return r.ok; }) : !!ok;
          finishPayload(pass);
        },
        function (err) {
          var msg = err && err.message ? err.message : String(err);
          if (
            !results.some(function (r) {
              return !r.ok;
            })
          ) {
            results.push({ ok: false, name: 'done', detail: msg });
          }
          finishPayload(false, msg);
        },
      );
    },
  };

  window.sepzokTest = api;
  window.sepzapTest = api;
  window.zaogetTest = api;
  window.pocketTest = api;
})();
`;function ue(){return`<script data-sepzok-device>
(function () {
  if (window.__sepzokDeviceInjected) return;
  window.__sepzokDeviceInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-device') return;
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
          source: 'sepzok-device',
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
  window.sepzok.device = {
    getCapabilities: function () { return call('getCapabilities'); },
    vibrate: function (pattern) { return call('vibrate', { pattern: pattern }); },
    keepAwake: function () { return call('keepAwake'); },
    releaseAwake: function () { return call('releaseAwake'); }
  };
})();
<\/script>`}function de(){return`<script data-sepzap-clipboard>
(function () {
  if (window.__sepzokClipboardInjected) return;
  window.__sepzokClipboardInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-clipboard') return;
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
          source: 'sepzap-clipboard',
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
  window.sepzok.clipboard = {
    write: function (options) { return call('write', options || {}); },
    read: function () { return call('read'); },
    available: function () { return call('available'); }
  };
})();
<\/script>`}var fe=`(function installPocketImePadPointers() {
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
})();`;function pe(e){return`<script data-sepzap-ime>
(function () {
  if (window.__sepzokImeInjected) return;
  window.__sepzokImeInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-ime') return;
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
          source: 'sepzap-ime',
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
  window.sepzok.ime = {
    status: function () { return call('status'); },
    field: function () { return call('field'); },
    claim: function () { return call('claim'); },
    unclaim: function () { return call('unclaim'); },
    commit: function (options) { return call('commit', options || {}); },
    deleteBackward: function (options) { return call('deleteBackward', options || {}); },
    surrounding: function (options) { return call('surrounding', options || {}); },
    setComposing: function (options) { return call('setComposing', options || {}); },
    finishComposing: function () { return call('finishComposing'); },
    sendKey: function (options) { return call('sendKey', options || {}); },
    setHeight: function (options) { return call('setHeight', options || {}); },
    openSettings: function () { return call('openSettings'); },
    showPicker: function () { return call('showPicker'); },
    applyProfile: function (options) { return call('applyProfile', options || {}); },
    clearProfile: function () { return call('clearProfile'); }
  };${e?.pinyin===!0?`
  window.sepzok.ime.pinyin = {
    type: function (options) { return call('pinyinType', options || {}); },
    delete: function () { return call('pinyinDelete', {}); },
    pick: function (options) { return call('pinyinPick', options || {}); },
    finish: function () { return call('pinyinFinish', {}); },
    clear: function () { return call('pinyinClear', {}); },
    state: function () { return call('pinyinState', {}); }
  };`:``}
})();
<\/script>
<script data-sepzap-ime-pad>
${fe}
<\/script>`}function me(){return`<script data-sepzap-connections>
(function () {
  if (window.__sepzokConnectionsInjected) return;
  window.__sepzokConnectionsInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-connections') return;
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
          source: 'sepzap-connections',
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
  window.sepzok.connections = {
    publish: function (options) { return call('publish', options || {}); },
    list: function (options) { return call('list', options || {}); },
    get: function (id) {
      return call('get', typeof id === 'string' ? { id: id } : (id || {}));
    },
    revoke: function (id) {
      return call('revoke', typeof id === 'string' ? { id: id } : (id || {}));
    }
  };
})();
<\/script>`}function he(){return`<script>
(function () {
  if (window.__sepzokRemindInjected) return;
  window.__sepzokRemindInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-remind') return;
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
          source: 'sepzap-remind',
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

  var remind = {
    getPermission: function () { return call('getPermission'); },
    requestPermission: function () { return call('requestPermission'); },
    schedule: function (options) { return call('schedule', options || {}); },
    cancel: function (id) { return call('cancel', { id: id }); },
    cancelAll: function () { return call('cancelAll'); },
    list: function () { return call('list'); }
  };

  window.sepzok = window.sepzok || {};
  window.sepzok.remind = remind;
})();
<\/script>`}function ge(){return`<script>
(function () {
  if (window.__sepzokKeepAliveInjected) return;
  window.__sepzokKeepAliveInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-keepalive') return;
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
          source: 'sepzap-keepalive',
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
  window.sepzok.keepAlive = {
    getCapabilities: function () { return call('getCapabilities'); },
    start: function (options) { return call('start', options || {}); },
    update: function (options) { return call('update', options || {}); },
    stop: function () { return call('stop'); }
  };
})();
<\/script>`}function _e(){return`<script>
(function () {
  if (window.__sepzokListPreviewInjected) return;
  window.__sepzokListPreviewInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-list-preview') return;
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
          source: 'sepzap-list-preview',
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
  window.sepzok.listPreview = {
    set: function (options) { return call('set', options || {}); },
    get: function () { return call('get'); },
    clear: function () { return call('clear'); }
  };
})();
<\/script>`}function ve(){return`<script>
(function () {
  if (window.__sepzokQuickActionInjected) return;
  window.__sepzokQuickActionInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-quick-action') return;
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
          source: 'sepzap-quick-action',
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
  window.sepzok.quickAction = {
    getPending: function () { return call('getPending'); },
    consume: function () { return call('consume'); }
  };
})();
<\/script>`}function ye(){return`<script>
(function () {
  if (window.__sepzokScanInjected) return;
  window.__sepzokScanInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-scan') return;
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
          source: 'sepzap-scan',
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
  window.sepzok.scan = {
    getPending: function () { return call('getPending'); },
    consume: function () { return call('consume'); }
  };
})();
<\/script>`}function be(){return`<script>
(function () {
  if (window.__sepzokHomeInfoInjected) return;
  window.__sepzokHomeInfoInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-home-info') return;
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
          source: 'sepzok-home-info',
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
  window.sepzok.home = window.sepzok.home || {};
  window.sepzok.home.info = {
    say: function (options) { return call('say', options || {}); },
    clear: function (options) { return call('clear', options || {}); }
  };
})();
<\/script>`}function xe(){return`<script>
(function () {
  if (window.__sepzokAlertInjected) return;
  window.__sepzokAlertInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var actionListeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-alert') return;
    if (data.type === 'event' && data.event === 'action') {
      for (var i = 0; i < actionListeners.length; i++) {
        try { actionListeners[i](data.payload); } catch (err) { console.error(err); }
      }
      return;
    }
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
          source: 'sepzap-alert',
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

  var alertApi = {
    present: function (options) { return call('present', options || {}); },
    schedule: function (options) { return call('schedule', options || {}); },
    cancel: function (id) { return call('cancel', { id: id }); },
    cancelAll: function () { return call('cancelAll'); },
    list: function () { return call('list'); },
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    onAction: function (fn) {
      if (typeof fn !== 'function') return function () {};
      actionListeners.push(fn);
      return function () {
        var idx = actionListeners.indexOf(fn);
        if (idx >= 0) actionListeners.splice(idx, 1);
      };
    }
  };

  window.sepzok = window.sepzok || {};
  window.sepzok.alert = alertApi;
})();
<\/script>`}function Se(){return`<script>
(function () {
  if (window.__sepzokShareInjected) return;
  window.__sepzokShareInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-share') return;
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
          source: 'sepzap-share',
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
  window.sepzok.share = {
    getPending: function () { return call('getPending'); },
    consume: function () { return call('consume'); },
    canSend: function () { return call('canSend'); },
    send: function (payload) { return call('send', payload || {}); }
  };
})();
<\/script>`}function Ce(){return`<script>
(function () {
  if (window.__sepzokMediaInjected) return;
  window.__sepzokMediaInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-media') return;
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
          source: 'sepzok-media',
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
  window.sepzok.media = {
    getCapabilities: function () { return call('getCapabilities'); },
    pick: function (options) { return call('pick', options || {}); },
    /** Paste / drop / in-app File → host normalize (same purpose limits as pick). */
    ingest: function (options) { return call('ingest', options || {}); },
    scanQr: function () { return call('scanQr'); }
  };
})();
<\/script>`}function we(){return`<script>
(function () {
  if (window.__sepzokFilesInjected) return;
  window.__sepzokFilesInjected = true;

  var CHUNK = 256 * 1024;
  var MAX = 64 * 1024 * 1024;
  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    if (event.source !== parent) return;
    var data = event.data;
    if (!data || data.source !== 'sepzok-files') return;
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
          source: 'sepzok-files',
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

  function decodeDataUrl(dataUrl) {
    var value = String(dataUrl || '');
    var comma = value.indexOf('base64,');
    if (comma < 0) throw new Error('file.dataUrl 须为 base64 编码');
    var meta = value.slice(0, comma);
    var mimeMatch = /^data:([^;,]+)/i.exec(meta);
    var mime = (mimeMatch && mimeMatch[1] ? mimeMatch[1] : 'application/octet-stream').toLowerCase();
    var b64 = value.slice(comma + 7);
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    if (!out.length) throw new Error('文件内容为空');
    if (out.length > MAX) throw new Error('文件太大');
    return { mime: mime, bytes: out };
  }

  function bytesToBase64(bytes) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunk) {
      var end = Math.min(i + chunk, bytes.length);
      var chars = [];
      for (var j = i; j < end; j++) chars.push(String.fromCharCode(bytes[j]));
      parts.push(chars.join(''));
    }
    return btoa(parts.join(''));
  }

  async function save(payload) {
    var raw = payload || {};
    if (raw.dest != null || raw.where != null || raw.folder != null) {
      throw new Error('保存位置由宿主按类型决定');
    }
    var name = String(raw.name || '').trim();
    if (!name) throw new Error('需要文件名');
    var blob = raw.blob instanceof Blob ? raw.blob : null;
    var parsed = blob ? { mime: blob.type } : decodeDataUrl(raw.dataUrl);
    var size = blob ? blob.size : parsed.bytes.length;
    if (!size) throw new Error('文件内容为空');
    if (size > MAX) throw new Error('文件太大');
    var mimeType = String(raw.mimeType || parsed.mime || 'application/octet-stream').toLowerCase();
    var began = await call('begin', { name: name, mimeType: mimeType });
    var id = began && began.id;
    if (!id) throw new Error('保存会话无效');
    try {
      for (var offset = 0; offset < size; offset += CHUNK) {
        var slice = blob ? new Uint8Array(await blob.slice(offset, offset + CHUNK).arrayBuffer()) : parsed.bytes.subarray(offset, offset + CHUNK);
        await call('append', { id: id, base64: bytesToBase64(slice) });
      }
      return await call('finish', { id: id });
    } catch (err) {
      try { await call('cancel', { id: id }); } catch (e) {}
      throw err;
    }
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.files = {
    readPrivate: function () { return call('readPrivate'); },
    writePrivate: function (value) { return call('writePrivate', { value: value }); },
    removePrivate: function () { return call('removePrivate'); },
    save: save,
    available: function () { return call('available'); }
  };
})();
<\/script>`}function Te(){return`<script data-sepzok-activity>
(function () {
  if (window.__sepzokActivityInjected) return;
  window.__sepzokActivityInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-activity') return;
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
          source: 'sepzok-activity',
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
  window.sepzok.activity = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    getSteps: function (options) { return call('getSteps', options || {}); }
  };
})();
<\/script>`}function Ee(){return`<script data-sepzok-camera>
(function () {
  if (window.__sepzokCameraInjected) return;
  window.__sepzokCameraInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-camera') return;
    if (data.type === 'frame') {
      var frame = data.frame;
      if (!frame || typeof frame !== 'object') return;
      if (typeof frame.dataUrl === 'string' || typeof frame.jpeg === 'string') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](frame); } catch (err) { /* game loop must not throw */ }
      }
      try {
        parent.postMessage({ source: 'sepzok-camera', type: 'frame-ack' }, '*');
      } catch (e) {}
      return;
    }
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
          source: 'sepzok-camera',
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
  window.sepzok.camera = {
    start: function (options) { return call('start', options || {}); },
    stop: function () { return call('stop'); },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }
  };
})();
<\/script>`}function De(){return`<script data-sepzok-session>
(function () {
  if (window.__sepzokSessionInjected) return;
  window.__sepzokSessionInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var opened = false;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-session') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    clearTimeout(entry.timer);
    delete pending[data.id];
    if (data.error) entry.reject(Object.assign(new Error(data.error),{code:data.code}));
    else entry.resolve(data.result);
  });

  window.addEventListener('pagehide', function () {
    Object.keys(pending).forEach(function (key) {
      clearTimeout(pending[key].timer);
      pending[key].reject(new Error('已离开页面'));
      delete pending[key];
    });
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      var timer = setTimeout(function () {
        delete pending[id];
        var err = new Error('操作超时，请刷新后核对结果');
        err.code = 'result_unknown';
        reject(err);
      }, method === 'open' ? 90000 : 30000);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      try {
        parent.postMessage({
          source: 'sepzok-session',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.session = {
    open: function (options) {
      return call('open', options || {}).then(function (res) {
        opened = !!(res && res.ok !== false);
        return res;
      });
    },
    close: function () {
      opened = false;
      return call('close');
    },
    search: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('search', args || {});
    },
    read: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('read', args || {});
    },
    create: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('create', args || {});
    },
    write: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('write', args || {});
    },
    unlink: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('unlink', args || {});
    }
  };
})();
<\/script>`}function Oe(){return`<script data-sepzok-motion>
(function () {
  if (window.__sepzokMotionInjected) return;
  window.__sepzokMotionInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-motion') return;
    if (data.type === 'sample') {
      var sample = data.sample;
      if (!sample || typeof sample !== 'object') return;
      if (Array.isArray(sample.samples) || Array.isArray(data.samples)) return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](sample); } catch (err) { /* game loop must not throw */ }
      }
      return;
    }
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
          source: 'sepzok-motion',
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
  window.sepzok.motion = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    start: function (options) { return call('start', options || {}); },
    stop: function () { return call('stop'); },
    getReading: function () { return call('getReading'); },
    /** subscribe samples are { ok:true, t, ax, ay, ... } — same shape as getReading. */
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    },
    unsubscribe: function (fn) {
      if (typeof fn !== 'function') {
        listeners.length = 0;
        return;
      }
      var idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    }
  };
})();
<\/script>`}function ke(){return`<script data-sepzok-gamepad>
(function () {
  if (window.__sepzokGamepadInjected) return;
  window.__sepzokGamepadInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-gamepad') return;
    if (data.type === 'event') {
      var evt = data.event;
      if (!evt || typeof evt !== 'object') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](evt); } catch (err) { /* game loop must not throw */ }
      }
      return;
    }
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
          source: 'sepzok-gamepad',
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
  window.sepzok.gamepad = {
    getCapabilities: function () { return call('getCapabilities'); },
    start: function () { return call('start'); },
    stop: function () { return call('stop'); },
    getState: function (slot) { return call('getState', { slot: slot }); },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }
  };
})();
<\/script>`}function Ae(){return`<script data-sepzok-shake>
(function () {
  if (window.__sepzokShakeInjected) return;
  window.__sepzokShakeInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-shake') return;
    if (data.type === 'shake') {
      var payload = data.event;
      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.ax === 'number' || typeof payload.ay === 'number' || typeof payload.az === 'number') return;
      if (typeof payload.t !== 'number' || typeof payload.strength !== 'number') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](payload); } catch (err) { /* game loop must not throw */ }
      }
      return;
    }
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
          source: 'sepzok-shake',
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
  window.sepzok.shake = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    start: function () { return call('start'); },
    stop: function () { return call('stop'); },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    },
    unsubscribe: function (fn) {
      if (typeof fn !== 'function') {
        listeners.length = 0;
        return;
      }
      var idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    }
  };
})();
<\/script>`}function je(){return`<script data-sepzok-translate>
(function () {
  if (window.__sepzokTranslateInjected) return;
  window.__sepzokTranslateInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-translate') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });

  function call(params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-translate',
          type: 'request',
          id: id,
          method: 'translate',
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.translate = function (options) {
    return call(options || {});
  };
})();
<\/script>`}var _=`sepzok-draw`;function Me(){return`<script>
(function () {
  if (window.__sepzokDrawInjected) return;
  window.__sepzokDrawInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var sources = {
    'sepzok-draw': true
  };

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || !sources[data.source]) return;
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
          source: '${_}',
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
  window.sepzok.draw = {
    sprite_build: function (params) { return call('sprite_build', params || {}); },
    sprite_edit: function (params) { return call('sprite_edit', params || {}); }
  };
})();
<\/script>`}function Ne(e){if(!e||typeof e!=`object`)return!1;let t=e;return d(t.source,_)&&t.type===`request`&&typeof t.id==`number`&&typeof t.method==`string`}var Pe=[`current`,`createWorld`,`listMaterials`,`listStamps`,`defineMaterial`,`setRegion`,`carve`,`fill`,`generateRegion`,`placeStamp`,`setMarker`,`listMarkers`,`lookAt`,`projectMarker`,`getBlock`,`raycast`,`setTime`,`getMesh`,`dispose`],Fe=64,Ie=15e3;function Le(){return`<script>
(function () {
  if (window.__sepzokVoxelInjected) return;
  window.__sepzokVoxelInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var timeoutMs = ${Ie};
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
      if (Object.keys(pending).length >= ${Fe}) {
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
<\/script>`}function v(e){if(!e||typeof e!=`object`)return!1;let t=e;if(!d(t.source,`sepzok-voxel`)||t.type!==`request`||typeof t.id!=`number`||!Number.isSafeInteger(t.id)||t.id<1||typeof t.method!=`string`||!t.method)return!1;if(t.params!==void 0){if(!t.params||typeof t.params!=`object`||Array.isArray(t.params))return!1;let e=Object.getPrototypeOf(t.params);if(e!==Object.prototype&&e!==null)return!1}return!0}function y(e){return v(e)&&Pe.includes(e.method)}var b=`sepzok-voxel-hud`,x=`
:root {
  --wz-bubble-bg: rgba(10, 16, 24, 0.72);
  --wz-bubble-fg: #f4f7fb;
  --wz-void: #0a1018;
  --wz-line: rgba(244, 247, 251, 0.22);
  --wz-accent: #7ec8ff;
}
html, body {
  margin: 0;
  background: transparent;
  pointer-events: auto;
}
.wz-speech, .wz-name, .wz-choices, .wz-bar, .wz-toast {
  pointer-events: none;
  position: absolute;
}
.wz-speech {
  left: 16px;
  right: 16px;
  bottom: 120px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
  font: 15px/1.45 ui-sans-serif, system-ui, sans-serif;
  backdrop-filter: blur(10px);
}
.wz-name {
  left: 16px;
  top: 16px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--wz-accent);
  color: var(--wz-void);
  font: 13px/1.3 ui-sans-serif, system-ui, sans-serif;
  font-weight: 650;
}
.wz-choices {
  pointer-events: auto;
  left: 16px;
  right: 16px;
  bottom: 56px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.wz-choices button {
  appearance: none;
  border: 1px solid var(--wz-line);
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
  border-radius: 999px;
  min-height: 40px;
  padding: 0 14px;
  font: 14px/1 ui-sans-serif, system-ui, sans-serif;
  font-weight: 650;
  white-space: nowrap;
}
.wz-bar {
  left: 16px;
  top: 48px;
  width: 140px;
  height: 10px;
  border-radius: 999px;
  background: rgba(244, 247, 251, 0.18);
  overflow: hidden;
}
.wz-bar > i, .wz-bar > span {
  display: block;
  height: 100%;
  background: var(--wz-accent);
}
.wz-toast {
  left: 50%;
  top: 24px;
  transform: translateX(-50%);
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
}
[data-wz-click], .wz-choices button {
  pointer-events: auto;
}
`;function Re(){return`<style id="${b}">${x}</style>`}function ze(){return`<script>
(function () {
  if (window.__sepzokVoxelHudPass) return;
  window.__sepzokVoxelHudPass = true;
  function isHud(node) {
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return Boolean(el && el.closest && el.closest('.wz-choices, .wz-panel, .wz-btn, .overlay, [data-wz-click]'));
  }
  function forward(type, event) {
    try {
      parent.postMessage({
        source: 'sepzok-voxel-look',
        type: type,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId
      }, '*');
    } catch (err) {}
  }
  window.addEventListener('pointerdown', function (event) {
    if (isHud(event.target)) return;
    forward('pointerdown', event);
  }, true);
  window.addEventListener('pointermove', function (event) {
    if (isHud(event.target)) return;
    forward('pointermove', event);
  }, true);
  window.addEventListener('pointerup', function (event) {
    if (isHud(event.target)) return;
    forward('pointerup', event);
  }, true);
  window.addEventListener('pointercancel', function (event) {
    forward('pointerup', event);
  }, true);
})();
<\/script>`}function Be(e,t){let n=Math.max(0,Math.round(e));if(n>=48)return n;let r=Math.max(0,Math.round(t));return r>=48?r:null}function S(e){let t=Math.max(0,Math.round(e.innerHeight)),n=Math.max(0,Math.round(e.nativeLayoutHeightPx));return n>0?n:t}function Ve(e){let t=Math.max(0,Math.round(e.innerHeight)),n=Math.max(0,Math.round(e.iosLayoutHeightPx));return Math.max(t,n)}function He(e){let t=Math.max(0,e.innerHeight),n=Math.max(t,e.closedInnerHeight),r=Math.max(0,e.rawImePx);if(r<=24)return 0;let i=Math.max(0,n-t);return Math.max(0,Math.round(r-i))}function Ue(e){let t=He({innerHeight:e.innerHeight,closedInnerHeight:e.closedInnerHeight,rawImePx:e.rawImePx});return Math.max(0,t-Math.max(0,Math.round(e.vvConsumedPx)))}function We(e){return!e.imeOpen||Je({innerHeight:e.innerHeight,vvHeight:e.vvHeight,imeOpen:e.imeOpen})===Math.max(0,e.innerHeight)?0:Math.max(0,Math.round(e.keyboardInset))}function Ge(e){let t=Math.max(0,e.innerHeight),n=Math.max(0,e.closedInnerHeight);return e.rawImePx>24?{closedInnerHeight:Math.max(n,t),pendingClosedInnerHeight:0}:t>n||e.pendingClosedInnerHeight>0&&Math.abs(e.pendingClosedInnerHeight-t)<=48?{closedInnerHeight:t,pendingClosedInnerHeight:0}:{closedInnerHeight:n||t,pendingClosedInnerHeight:t}}function Ke(e){let t=Math.max(0,e.layoutHeight),n=Math.max(0,e.vvHeight),r=Math.max(0,e.vvOffsetTop),i=Math.max(0,Math.round(t-n-r));return i<=24?0:e.textEntryFocused?i:i>=150?0:i}function qe(e){return e.overlap>0||e.keyboardInset>24||e.rawImePx>24}function Je(e){let t=Math.max(0,e.innerHeight),n=Math.max(0,e.vvHeight);return e.imeOpen&&n>0?n:t}function Ye(e,t,n=12){let r=t.top+n,i=t.bottom-n;return i<=r?Math.round(e.bottom-(t.bottom-n)):e.bottom-e.top>i-r||e.bottom>i?Math.round(e.bottom-i):e.top<r?Math.round(e.top-r):0}function Xe(){return`
  /* Thin helpers — still use gateway capabilities; never accept free-form baseUrl */
  var aiPrefsPending = Object.create(null);
  var aiPrefsSeq = 0;
  var aiProviderChangeListeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-ai-prefs') return;
    if (data.type === 'response') {
      var entry = aiPrefsPending[data.id];
      if (!entry) return;
      delete aiPrefsPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'prefs-changed') {
      aiProviderChangeListeners.slice().forEach(function (fn) {
        try { fn(); } catch (e) { /* ignore */ }
      });
    }
  });

  function callAiPrefs(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++aiPrefsSeq;
      aiPrefsPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-ai-prefs',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete aiPrefsPending[id];
        reject(err);
      }
    });
  }

  window.sepzok.ai = {
    chat: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invoke('sepzok-llm', 'chat_completions', { body: body });
    },
    /**
     * Streaming chat. options: { messages, model?, onDelta, onDone, onError }
     * Returns { cancel: function }
     */
    chatStream: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invokeStream(
        'sepzok-llm',
        'chat_completions',
        { body: body },
        {
          onDelta: opts.onDelta,
          onDone: opts.onDone,
          onError: opts.onError
        }
      );
    },
    getProviders: function () {
      return callAiPrefs('getLlmProviders');
    },
    selectProvider: function (optionId) {
      return callAiPrefs('selectLlmProvider', { id: optionId });
    },
    onProvidersChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      aiProviderChangeListeners.push(listener);
      return function () {
        var idx = aiProviderChangeListeners.indexOf(listener);
        if (idx >= 0) aiProviderChangeListeners.splice(idx, 1);
      };
    }
  };`}function Ze(){return`
  var replyPrefsPending = Object.create(null);
  var replyPrefsSeq = 0;
  var replyProviderChangeListeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-reply-prefs') return;
    if (data.type === 'response') {
      var entry = replyPrefsPending[data.id];
      if (!entry) return;
      delete replyPrefsPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'prefs-changed') {
      replyProviderChangeListeners.slice().forEach(function (fn) {
        try { fn(); } catch (e) { /* ignore */ }
      });
    }
  });

  function callReplyPrefs(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++replyPrefsSeq;
      replyPrefsPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-reply-prefs',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete replyPrefsPending[id];
        reject(err);
      }
    });
  }

  window.sepzok.reply = {
    chat: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.tier) body.tier = opts.tier;
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invoke('sepzok-reply', 'chat_completions', { body: body });
    },
    chatStream: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.tier) body.tier = opts.tier;
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invokeStream(
        'sepzok-reply',
        'chat_completions',
        { body: body },
        {
          onDelta: opts.onDelta,
          onDone: opts.onDone,
          onError: opts.onError
        }
      );
    },
    getProviders: function () {
      return callReplyPrefs('getReplyProviders');
    },
    selectProvider: function (optionId) {
      return callReplyPrefs('selectReplyProvider', { id: optionId });
    },
    onProvidersChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      replyProviderChangeListeners.push(listener);
      return function () {
        var idx = replyProviderChangeListeners.indexOf(listener);
        if (idx >= 0) replyProviderChangeListeners.splice(idx, 1);
      };
    }
  };`}function Qe(){return`
  var modelSlotPending = Object.create(null);
  var modelSlotSeq = 0;
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-model-slots') return;
    if (data.type !== 'response') return;
    var entry = modelSlotPending[data.id];
    if (!entry) return;
    delete modelSlotPending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });
  function callModelSlot(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++modelSlotSeq;
      modelSlotPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-model-slots',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete modelSlotPending[id];
        reject(err);
      }
    });
  }
  window.sepzok.models = {
    list: function () {
      return callModelSlot('list', {});
    },
    invoke: function (options) {
      var opts = options || {};
      return callModelSlot('invoke', {
        slotId: opts.slotId || '',
        type: opts.type || '',
        input: opts.input || {}
      });
    }
  };`}function $e(){return`
  window.sepzok.image = {
    generate: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-image', 'image_generation', {
        body: {
          prompt: opts.prompt || '',
          size: opts.size,
          steps: opts.steps,
          cfg: opts.cfg,
          seed: opts.seed,
          negativePrompt: opts.negativePrompt || ''
        }
      });
    }
  };
`}function et(){return`
  window.sepzok.ocr = {
    recognize: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-ocr', 'recognize', {
        body: {
          source: opts.source
        }
      });
    }
  };
`}function tt(){return`
  window.sepzok.video = {
    edit: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-video', 'edit', {
        body: {
          op: opts.op,
          startMs: opts.startMs,
          endMs: opts.endMs
        }
      });
    }
  };
`}function nt(){return`
  (function () {
    if (window.__sepzokDetectInjected) return;
    window.__sepzokDetectInjected = true;
    var pending = Object.create(null);
    var seq = 0;
    var watchFn = null;

    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || data.source !== 'sepzok-detect') return;
      if (data.type === 'boxes') {
        if (typeof watchFn === 'function') {
          try { watchFn(data.frame || { boxes: [] }); } catch (err) {}
        }
        return;
      }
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
            source: 'sepzok-detect',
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
    window.sepzok.detect = {
      detect: function (options) {
        var opts = options || {};
        return window.sepzok.capability.invoke('sepzok-detect', 'detect', {
          body: {
            source: opts.source,
            kinds: opts.kinds
          }
        });
      },
      watch: function (options) {
        var opts = options || {};
        watchFn = typeof opts.onFrame === 'function' ? opts.onFrame : null;
        return call('watch', { kinds: opts.kinds });
      },
      stop: function () {
        watchFn = null;
        return call('stop');
      }
    };
  })();
`}function rt(){return`
  (function () {
    if (window.__sepzokDecisionInjected) return;
    window.__sepzokDecisionInjected = true;

    window.sepzok = window.sepzok || {};
    window.sepzok.decision = {
      systemOne: function (options) {
        var opts = options || {};
        return window.sepzok.capability.invoke('sepzok-decision', 'systemOne', {
          body: {
            state: opts.state,
            questions: opts.questions,
            packId: opts.packId
          }
        });
      }
    };
  })();
`}function it(){return`
  if (typeof window.requestHostPermission !== 'function' || !window.__sepzokHostPermBridge) {
    var permPending = Object.create(null);
    var permSeq = 0;
    window.__sepzokHostPermBridge = true;
    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || data.source !== 'sepzok-host-perm') return;
      if (data.type !== 'response') return;
      var entry = permPending[data.id];
      if (!entry) return;
      delete permPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    });
    function callHostPerm(method, params) {
      return new Promise(function (resolve, reject) {
        var id = ++permSeq;
        permPending[id] = { resolve: resolve, reject: reject };
        try {
          parent.postMessage({
            source: 'sepzok-host-perm',
            type: 'request',
            id: id,
            method: method,
            params: params || {}
          }, '*');
        } catch (err) {
          delete permPending[id];
          reject(err);
        }
      });
    }
    window.requestHostPermission = function (name) {
      return callHostPerm('request', { name: name });
    };
    window.openHostAppSettings = function () {
      return callHostPerm('openSettings').then(function (result) {
        return !!(result && result.opened);
      });
    };
  }`}var at=`轻应用不能在 iframe 里 getUserMedia / MediaRecorder。录音与电平用 sepzok.speech.record / listen；开镜用 sepzok.camera；选图/扫码用 sepzok.media。请 read_platform_example speech-asr、speech-mic-level 或 camera-preview。`;function ot(){return`
  if (!window.__sepzokHostCaptureGate) {
    window.__sepzokHostCaptureGate = true;
    var __sepzokCaptureBlocked = function () {
      return Promise.reject(new Error(${JSON.stringify(at)}));
    };
    try {
      if (navigator.mediaDevices) {
        try {
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
            configurable: true,
            writable: true,
            value: __sepzokCaptureBlocked
          });
        } catch (e1) {
          navigator.mediaDevices.getUserMedia = __sepzokCaptureBlocked;
        }
      }
    } catch (e2) {}
    try {
      var __MR = window.MediaRecorder;
      if (typeof __MR === 'function') {
        window.MediaRecorder = function () {
          throw new Error(${JSON.stringify(at)});
        };
        if (__MR) {
          try { window.MediaRecorder.prototype = __MR.prototype; } catch (e3) {}
          try { window.MediaRecorder.isTypeSupported = __MR.isTypeSupported; } catch (e4) {}
        }
      }
    } catch (e5) {}
  }`}function st(e){return`
  /* Thin helpers — Sepzok cloud /v1/speech (OpenSpeech key stays server-side) */
  function unwrapSpeechPayload(result) {
    var seen = [];
    function walk(value) {
      if (!value || typeof value !== 'object' || seen.indexOf(value) >= 0) return null;
      seen.push(value);
      if (typeof value.text === 'string' || typeof value.audioBase64 === 'string' ||
          (value.utterances && value.utterances.length >= 0 && Array.isArray(value.utterances))) {
        return value;
      }
      return walk(value.result) || walk(value.data) || walk(value.body);
    }
    return walk(result) || {};
  }

  var recordPending = Object.create(null);
  var recordSeq = 0;
  var recordChunkListeners = Object.create(null);
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-speech-record') return;
    if (data.type === 'response') {
      var entry = recordPending[data.id];
      if (!entry) return;
      delete recordPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'chunk') {
      var sid = data.sessionId ? String(data.sessionId) : '';
      var onChunk = sid && recordChunkListeners[sid];
      if (typeof onChunk === 'function') {
        try { onChunk(data); } catch (e) { /* ignore */ }
      }
      return;
    }
    if (data.type === 'prefs-changed') {
      providerChangeListeners.slice().forEach(function (fn) {
        try { fn(); } catch (e) { /* ignore */ }
      });
    }
  });

  var providerChangeListeners = [];

  function formatSpeechInvokeError(err, kind) {
    var raw = err && err.message ? String(err.message) : String(err || '');
    var isTts = kind === 'tts';
    if (!raw.trim()) return isTts ? '语音合成失败，请再试。' : '语音识别失败，请再试。';
    if (/缺少 text/i.test(raw)) {
      return isTts
        ? '朗读参数未传到本机引擎。请更新应用后重试，或先在设置 → 语音试朗读。'
        : '识别参数未传到本机引擎。请更新应用后重试。';
    }
    if (/缺少 audioBase64/i.test(raw)) {
      return '识别参数未传到本机引擎。请更新应用后重试。';
    }
    if (/emotion_engine_missing|情感朗读引擎|情感朗读还没就绪|模型文件不完整，请重新下载/i.test(raw)) {
      return '情感朗读还没就绪。请到设置 → 语音打开「情感朗读引擎」。';
    }
    if (/${s()}|尚未链接|engine_missing|engine_not_installed|语音引擎尚未|还没有语音引擎|本机语音引擎尚未就绪/i.test(raw)) {
      return isTts
        ? '本机朗读引擎尚未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。'
        : '本机识别引擎尚未就绪。请到设置 → 语音下载识别模型，或切换为豆包云识别。';
    }
    if (/尚未加载语音合成|还没有语音合成包/i.test(raw)) {
      return '请先下载并选用本机朗读模型（设置 → 语音）。';
    }
    if (/尚未加载语音识别|还没有语音识别包/i.test(raw)) {
      return '请先下载并选用本机识别模型（设置 → 语音）。';
    }
    if (/未返回音频|empty_audio|豆包语音合成未返回/i.test(raw)) {
      return '语音合成未返回音频，请换供应商或稍后再试。';
    }
    if (/text_too_long|合成文本过长/i.test(raw)) {
      return isTts ? '这段文字太长，请缩短后再朗读。' : raw;
    }
    if (/unknown_emotion|未知情感/i.test(raw)) {
      return '没有这个情感。';
    }
    if (/emotion.unsupported|不支持情感|当前朗读方式不支持情感/i.test(raw)) {
      return '当前朗读方式不支持情感，请换一种朗读或去掉情感。';
    }
    if (/style.unsupported|不支持语气说明|当前云端合成不支持语气说明/i.test(raw)) {
      return '当前朗读方式不支持语气说明，请换云端朗读或去掉语气说明。';
    }
    if (/style_too_long|语气说明过长|语气说明太长/i.test(raw)) {
      return '语气说明太长，请缩短后再试。';
    }
    if (raw.length > 96) {
      return isTts
        ? '语音合成失败，请到设置 → 语音检查供应商与模型。'
        : '语音识别失败，请到设置 → 语音检查供应商与模型。';
    }
    return raw;
  }

  function callRecord(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++recordSeq;
      recordPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-speech-record',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete recordPending[id];
        reject(err);
      }
    });
  }

  if (typeof window.requestHostPermission !== 'function') {
    window.requestHostPermission = function (name) {
      var group = name || 'microphone';
      if (group !== 'microphone') return Promise.resolve('unsupported');
      return callRecord('requestPermission', { name: 'microphone' });
    };
  }
  if (typeof window.openHostAppSettings !== 'function') {
    window.openHostAppSettings = function () {
      return callRecord('openSettings');
    };
  }

  window.sepzok.speech = {
    ...window.sepzok.speech,
    record: function () {
      return callRecord('start').then(function (started) {
        var sessionId = started && started.sessionId;
        if (!sessionId) throw new Error('无法打开麦克风');
        return {
          stop: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('stop', { sessionId: sessionId });
          },
          cancel: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('cancel', { sessionId: sessionId });
          },
          snapshot: function () { return callRecord('snapshot', { sessionId: sessionId }); },
          // Live RMS 0–1 for meters / noise apps. Prefer this over iframe getUserMedia.
          level: function () {
            return callRecord('level', { sessionId: sessionId }).then(function (row) {
              var n = row && typeof row.rms === 'number' ? row.rms : 0;
              return n > 0 ? n : 0;
            }).catch(function () { return 0; });
          },
          // Live data grades: rms / bars / samples. Spectrum & pitch: DIY from samples.
          probe: function (opts) {
            var params = Object.assign({ sessionId: sessionId }, opts || {});
            return callRecord('probe', params);
          },
          // L4 push stream. One subscriber per session; call stop on the handle to unsubscribe.
          subscribe: function (opts) {
            var o = opts || {};
            if (recordChunkListeners[sessionId]) {
              return Promise.reject(new Error('录音流已有订阅，请先退订'));
            }
            return callRecord('subscribe', {
              sessionId: sessionId,
              hopMs: o.hopMs,
              format: o.format
            }).then(function (started) {
              var onChunk = typeof o.onChunk === 'function' ? o.onChunk : function () {};
              recordChunkListeners[sessionId] = onChunk;
              return {
                hopMs: started && started.hopMs,
                format: started && started.format,
                stop: function () {
                  delete recordChunkListeners[sessionId];
                  return callRecord('unsubscribe', { sessionId: sessionId });
                }
              };
            });
          },
          unsubscribe: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('unsubscribe', { sessionId: sessionId });
          }
        };
      });
    },
    ${e?`localAvailable: function (kind, language) {
      if ((kind !== 'asr' && kind !== 'tts') || typeof language !== 'string') return false;
      var match = /^(zh|en)(?:[-_][a-z0-9]+)*$/i.exec(language);
      if (!match) return false;
      var support = ${JSON.stringify(e)};
      return support[kind][match[1].toLowerCase()] === true;
    },
    speakLocal: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-speech', 'speech_synthesis', {
        localOnly: true, text: opts.text, language: opts.language
      }).then(function (result) {
        var data = unwrapSpeechPayload(result);
        if (!data.audioBase64 || !data.mimeType) throw new Error('Local speech unavailable');
        return {dataUrl: 'data:' + data.mimeType + ';base64,' + data.audioBase64,
          mimeType: data.mimeType, speaker: data.speaker};
      });
    },`:``}
    speak: function (options) {
      var opts = options || {};
      if (opts.localOnly === true) {
        if (!window.sepzok.speech.speakLocal) return Promise.reject(new Error('Local speech unavailable'));
        return window.sepzok.speech.speakLocal(opts);
      }
      return window.sepzok.capability.invoke('sepzok-speech', 'speech_synthesis', {
        text: opts.text,
        speaker: opts.speaker,
        emotion: opts.emotion,
        emotionScale: opts.emotionScale,
        style: opts.style,
        speed: opts.speed,
        format: opts.format,
        pin: opts.pin === true
      }).then(function (result) {
        var data = unwrapSpeechPayload(result);
        var b64 = data.audioBase64;
        var mime = data.mimeType || 'audio/mpeg';
        if (!b64) throw new Error('豆包语音合成未返回音频');
        return {
          dataUrl: 'data:' + mime + ';base64,' + b64,
          speaker: data.speaker,
          mimeType: mime
        };
      }).catch(function (err) {
        throw new Error(formatSpeechInvokeError(err, 'tts'));
      });
    },
    prepare: function (items) {
      var list = Array.isArray(items) ? items : [];
      var ready = 0;
      var pending = 0;
      var tasks = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i] || {};
        var text = String(item.text || '').trim();
        if (!text) continue;
        pending += 1;
        tasks.push(window.sepzok.speech.speak({
          text: text,
          localOnly: item.localOnly === true, language: item.language,
          speaker: item.speaker,
          emotion: item.emotion,
          emotionScale: item.emotionScale,
          style: item.style,
          speed: item.speed,
          format: item.format,
          pin: true
        }).then(function () {
          ready += 1;
        }));
      }
      return Promise.all(tasks).then(function () {
        return { ready: ready, pending: pending };
      });
    },
    recognize: function (options) {
      var opts = options || {};
      if (opts.localOnly === true && !${!!e}) return Promise.reject(new Error('Local speech unavailable'));
      return window.sepzok.capability.invoke('sepzok-speech', 'speech_recognize', {
        localOnly: opts.localOnly === true,
        language: opts.language,
        audioBase64: opts.audioBase64,
        format: opts.format,
        sampleRate: opts.sampleRate
      }).then(function (result) {
        var data = unwrapSpeechPayload(result);
        return {
          text: data.text || '',
          utterances: data.utterances || []
        };
      }).catch(function (err) {
        throw new Error(formatSpeechInvokeError(err, 'asr'));
      });
    },
    getProviders: function (kind) {
      return callRecord('getSpeechProviders', { kind: kind || 'asr' });
    },
    selectProvider: function (kind, pluginId) {
      return callRecord('selectSpeechProvider', {
        kind: kind || 'asr',
        pluginId: pluginId
      });
    },
    getSpeakers: function () {
      return callRecord('getSpeakers');
    },
    selectSpeaker: function (speakerId) {
      return callRecord('selectSpeaker', { speakerId: speakerId });
    },
    getEmotions: function () {
      return callRecord('getEmotions');
    },
    selectEmotion: function (emotionId) {
      return callRecord('selectEmotion', { emotionId: emotionId });
    },
    onProvidersChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      providerChangeListeners.push(listener);
      return function () {
        var idx = providerChangeListeners.indexOf(listener);
        if (idx >= 0) providerChangeListeners.splice(idx, 1);
      };
    },
    listen: function (options) {
      var opts = options || {};
      var inner = null;
      var stopWanted = false;
      var cancelWanted = false;
      var stopOnce = null;
      var started = window.sepzok.speech.record().then(function (rec) {
        if (cancelWanted) {
          if (rec && typeof rec.cancel === 'function') rec.cancel();
          return null;
        }
        var timer = 0;
        var busy = false;
        var stopped = false;
        var localPreview = null;
        var localFailure = null;
        var lastPcm = 0;
        var MIN_PCM = 12800;
        var GROW_PCM = 5760;
        function recognizeClip(wav) {
          return window.sepzok.speech.recognize({
            localOnly: opts.localOnly === true, language: opts.language,
            audioBase64: wav.audioBase64,
            format: wav.format || 'wav',
            sampleRate: wav.sampleRate || 16000
          });
        }
        function tick() {
          if (stopped || busy || typeof rec.snapshot !== 'function') return;
          busy = true;
          Promise.resolve(rec.snapshot()).then(function (wav) {
            if (stopped || !wav || !wav.audioBase64) return;
            var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0;
            if (pcm && pcm < MIN_PCM) return;
            if (pcm && lastPcm && pcm - lastPcm < GROW_PCM) return;
            var preview = recognizeClip(wav);
            if (opts.localOnly === true) {
              localPreview = preview;
              preview.catch(function (err) {
                if (stopped) return;
                localFailure = err;
                inner.cancel();
                if (opts.onError) opts.onError(err.message || String(err));
              });
            }
            return preview.then(function (result) {
              if (stopped) return;
              if (pcm) lastPcm = pcm;
              var text = result && result.text ? String(result.text) : '';
              if (text && opts.onPartial) opts.onPartial(text);
            });
          }).catch(function () {
            /* live preview must not surface mid-utterance errors */
          }).then(function () {
            busy = false;
          });
        }
        function stopInner() {
          if (stopOnce) return stopOnce;
          if (localFailure) return Promise.reject(localFailure);
          stopped = true;
          if (timer) clearInterval(timer);
          timer = 0;
          // Release the microphone immediately. A pending local refusal must also stop final recognition.
          stopOnce = Promise.all([rec.stop(), localPreview]).then(function (results) {
            var wav = results[0];
            return recognizeClip(wav).then(function (result) {
              if (opts.onFinal) opts.onFinal(result.text || '', result.utterances);
              return result;
            });
          }).catch(function (err) {
            if (opts.onError) opts.onError(err && err.message ? err.message : String(err));
            throw err;
          });
          return stopOnce;
        }
        timer = setInterval(tick, 650);
        tick();
        inner = {
          stop: stopInner,
          cancel: function () {
            if (stopped) return;
            stopped = true;
            if (timer) clearInterval(timer);
            timer = 0;
            Promise.resolve(rec.cancel()).catch(function (err) {
              console.error('Speech recorder cancellation failed', err);
            });
          }
        };
        if (stopWanted) return stopInner();
        return inner;
      });
      return {
        stop: function () {
          stopWanted = true;
          if (inner && typeof inner.stop === 'function') return inner.stop();
          return started.then(function (value) {
            if (value && typeof value.stop === 'function') return value.stop();
            return value;
          });
        },
        cancel: function () {
          cancelWanted = true;
          stopWanted = true;
          if (inner && typeof inner.cancel === 'function') inner.cancel();
        }
      };
    },
    recognizeStream: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invokeStream(
        'sepzok-speech',
        'speech_recognize',
        {
          localOnly: opts.localOnly === true,
          audioBase64: opts.audioBase64,
          format: opts.format,
          sampleRate: opts.sampleRate
        },
        {
          onDelta: function (delta) {
            var ev = null;
            try { ev = JSON.parse(delta); } catch (e) { return; }
            if (!ev || !ev.type) return;
            if (ev.type === 'partial' && opts.onPartial) opts.onPartial(ev.text || '');
            else if (ev.type === 'final' && opts.onFinal) opts.onFinal(ev.text || '', ev.utterances);
            else if (ev.type === 'error' && opts.onError) opts.onError(ev.message || ev.error || 'asr_error');
          },
          onDone: opts.onDone,
          onError: opts.onError
        }
      );
    }
  };`}var ct=1280,lt=.85;function C(e){return Math.max(1,Math.floor(e.width),Math.floor(e.height))}function ut(e){let t=e??(typeof window>`u`?null:window),n=Math.max(1,Number(t?.devicePixelRatio)||1),r=Math.max(1,Number(t?.innerWidth)||Number(t?.screen?.width)||390),i=Math.max(1,Number(t?.innerHeight)||Number(t?.screen?.height)||844);return{width:Math.round(r*n),height:Math.round(i*n)}}function w(e){let t=C(e.device),n=Math.round(t*2/3),r=Math.min(ct,Math.max(720,n));return e.image?Math.max(1,Math.min(r,C(e.image))):r}function dt(e){let t=w({device:e.device});return C(e.image)>=Math.round(t*lt)}function ft(e){let t=ut(e),n=w({device:t}),r=C(t);if(r<=n)return t;let i=n/r;return{width:Math.max(1,Math.round(t.width*i)),height:Math.max(1,Math.round(t.height*i))}}var pt=`sepzap-screenshot`,mt=8e3,T=null,E=null,D=null,ht=0;function gt(e){let{view:t,runOrStudioAppId:n,homeAppId:r}=e;return t===`studio`?{kind:`none`}:t===`run`&&n?{kind:`studio`,appId:n}:(t===`home`||t===`scene`)&&r?{kind:`studio`,appId:r}:{kind:`none`}}function _t(e){return E=e,()=>{E===e&&(E=null)}}function vt(){return E?.()??{kind:`none`}}function yt(e){return D=e,()=>{D===e&&(D=null)}}function bt(e){return D?(D(e),!0):!1}function xt(e){return T=e,()=>{T===e&&(T=null)}}function St(e){T?.(e)}function Ct(e){return e===`capture`}function wt(){return typeof window>`u`?!1:!window.SepzokAndroid&&!window.SepzokIos&&!window.SepzokMac}function Tt(e){if(!e||typeof e!=`object`)return{dataUrl:null};let t=e.dataUrl;if(typeof t!=`string`)return{dataUrl:null};let n=t.trim();return n.startsWith(`data:image/`)?{dataUrl:n}:{dataUrl:null}}function Et(e=Date.now()){return e-ht<800?!1:(ht=e,!0)}function Dt(){return typeof window<`u`&&window.__sepzokHostBridgeToken?.trim()||``}function Ot(){if(typeof window>`u`)return null;let e=Dt();if(!e)return null;let t=window.SepzokAndroid,n=window.SepzokIos,r=window.SepzokMac,i=null;try{t&&typeof t.captureVisible==`function`?i=t.captureVisible(e):n&&typeof n.captureVisible==`function`?i=n.captureVisible(e):r&&typeof r.captureVisible==`function`&&(i=r.captureVisible(e))}catch{return null}if(!i||typeof i!=`string`)return null;try{let e=JSON.parse(i);if(!e?.ok)return null;if(typeof e.dataUrl==`string`){let t=e.dataUrl.trim();return t.startsWith(`data:image/`)?t:null}return typeof e.b64==`string`&&e.b64?`data:${typeof e.mime==`string`&&e.mime.startsWith(`image/`)?e.mime:`image/jpeg`};base64,${e.b64}`:null}catch{return null}}async function kt(){if(typeof document>`u`)return null;let e=document.getElementById(`root`)||document.body;if(!e)return null;let t=[];document.querySelectorAll(`[data-pocket-feedback-chrome]`).forEach(e=>{t.push({el:e,prev:e.style.visibility}),e.style.visibility=`hidden`});try{let{width:t,height:n}=ft(window),r=e.cloneNode(!0);r.querySelectorAll(`[data-pocket-feedback-chrome]`).forEach(e=>e.remove());let i=new XMLSerializer().serializeToString(r);if(i.length>2e5)return null;let a=`<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${n}"><foreignObject width="100%" height="100%" requiredExtensions="http://www.w3.org/1999/xhtml">`+i+`</foreignObject></svg>`,o=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(a)}`;return await new Promise(e=>{let r=new Image;r.onload=()=>{try{let i=document.createElement(`canvas`);i.width=t,i.height=n;let a=i.getContext(`2d`);if(!a){e(null);return}a.fillStyle=`#ffffff`,a.fillRect(0,0,t,n),a.drawImage(r,0,0,t,n),e(i.toDataURL(`image/jpeg`,.72))}catch{e(null)}},r.onerror=()=>e(null),r.src=o})}catch{return null}finally{for(let e of t)e.el.style.visibility=e.prev}}async function At(){return Ot()||(wt()?kt():null)}var jt=`sepzok-host`,Mt=`preview-capture`,Nt=`sepzok-preview`,O=`preview-capture-result`,Pt=4e3;function Ft(e){return!e.busy&&!e.captureBusy&&!e.captureImage}function It(e){if(!e||typeof e!=`object`)return null;let t=e;if(t.source!==`sepzok-preview`||t.type!==`preview-capture-result`||typeof t.id!=`number`||!Number.isFinite(t.id))return null;if(typeof t.dataUrl!=`string`)return{id:t.id,dataUrl:null};let n=t.dataUrl.trim();return{id:t.id,dataUrl:n.startsWith(`data:image/`)?n:null}}function Lt(e){let t=e.indexOf(`,`),n=t>=0?e.slice(t+1):e;return Math.floor(n.length*3/4)}function Rt(e,t=16){let n=0,r=0,i=0,a=Math.max(1,t)*4;for(let t=0;t+3<e.length;t+=a){let a=.2126*e[t]+.7152*e[t+1]+.0722*e[t+2];r+=a,i+=a*a,n+=1}if(n<8)return 0;let o=r/n;return i/n-o*o}function zt(e){return Rt(e)<12}function Bt(e,t=requestAnimationFrame){let n=Math.max(0,Math.floor(e));return new Promise(e=>{let r=n=>{n<=0?e():t(()=>r(n-1))};r(n)})}async function Vt(e){return typeof document>`u`||typeof Image>`u`?null:new Promise(t=>{let n=new Image;n.onload=()=>{try{let e=Math.max(1,Math.min(64,n.naturalWidth||n.width||1)),r=Math.max(1,Math.min(64,n.naturalHeight||n.height||1)),i=document.createElement(`canvas`);i.width=e,i.height=r;let a=i.getContext(`2d`);if(!a){t(null);return}a.drawImage(n,0,0,e,r),t(a.getImageData(0,0,e,r).data)}catch{t(null)}},n.onerror=()=>t(null),n.src=e})}async function k(e,t){if(!e||!e.startsWith(`data:image/`)||Lt(e)<800)return null;let n=await(t?.sample??Vt)(e);return!n||zt(n)?null:e}var Ht=[`.studio-create-preview-pane iframe.preview-frame`,`.studio-preview-host iframe.preview-frame`,`.preview-float-host iframe.preview-frame`];function Ut(e=e=>typeof document>`u`?null:document.querySelector(e)){for(let t of Ht){let n=e(t);if(n)return n}return null}function Wt(e,t=Pt){let n=e.contentWindow;if(!n)return Promise.resolve(null);let r=Date.now()+Math.random();return new Promise(e=>{let i=!1,a=t=>{i||(i=!0,window.removeEventListener(`message`,o),window.clearTimeout(s),e(t))},o=e=>{if(e.source!==n)return;let t=It(e.data);t&&t.id===r&&a(t.dataUrl)},s=window.setTimeout(()=>a(null),t);window.addEventListener(`message`,o);try{n.postMessage({source:jt,type:Mt,id:r},`*`)}catch{a(null)}})}async function Gt(e){let t=e?.iframe??Ut();if(t){let e=await k(await Wt(t));if(e)return e}let n=(e?.hide??Array.from(document.querySelectorAll(`[data-pocket-studio-chrome]`))).map(e=>{let t=e.style.visibility;return e.style.visibility=`hidden`,{el:e,visibility:t}});try{return await Bt(2),k(Ot())}finally{for(let e of n)e.el.style.visibility=e.visibility}}var Kt=`<script data-sepzap-unload-guard>
(function () {
  if (window.__sepzokUnloadGuardInjected) return;
  window.__sepzokUnloadGuardInjected = true;
  window.onbeforeunload = null;
  window.addEventListener('beforeunload', function (e) {
    e.stopImmediatePropagation();
    try { delete e.returnValue; } catch (err) {}
  }, true);
})();
<\/script>`,qt=`<script data-sepzok-layout-assist>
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
    if ((!textFocused || hostImeOpen === false) && vvInset >= 150) {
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
<\/script>`,Jt=`<style data-sepzok-layout>
html{--vvh:100dvh;--vv-offset-top:0px;--keyboard-inset:0px;--safe-t:var(--pocket-preview-safe-t,env(safe-area-inset-top,0px));--safe-b:var(--pocket-preview-safe-b,env(safe-area-inset-bottom,0px))}
/* Overlays/sheets: top:var(--vv-offset-top); height:var(--vvh) — not bare 100vh */
/* anywhere/break-all shrink min-content to 1ch → CJK stacks vertically on chips/toasts */
*{overflow-wrap:break-word!important;word-break:normal!important}
</style>`,A=`width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content`,Yt=`<script>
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
<\/script>`,Xt=`<script>
(function () {
  if (window.__sepzokHostInjected) return;
  window.__sepzokHostInjected = true;
  /* Host client API is provided by home preset main.js via createSepzokHostClient.
     This stub only marks the document as home-capable for debugging. */
  document.documentElement.setAttribute('data-sepzap-home', '1');
})();
<\/script>`,Zt=`<script>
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
<\/script>`,Qt=`<script>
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
<\/script>`;function $t(){return`<script>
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
        try { if (stream.onError) stream.onError(data.error || ${JSON.stringify(i(`errors.gateway.streamFailed`))}); } catch (e) {}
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
${Xe()}
${Ze()}
${Qe()}
${$e()}
${et()}
${tt()}
${nt()}
${rt()}
${it()}
${ot()}

${st(r(`ondevice.speech`)&&p(`speechInferRpc`)?f():void 0)}

  document.documentElement.setAttribute('data-sepzap-capability', '1');
})();
<\/script>`}var en=`<script data-sepzok-web>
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
<\/script>`,tn=`<script>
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
<\/script>`,nn=`<script>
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
<\/script>`,rn=`<script data-sepzok-preview-capture>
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
    if (!d || d.source !== '${jt}' || d.type !== '${Mt}') return;
    var id = d.id;
    capture().then(function (dataUrl) {
      parent.postMessage({
        source: '${Nt}',
        type: '${O}',
        id: id,
        dataUrl: dataUrl
      }, '*');
    }).catch(function () {
      parent.postMessage({
        source: '${Nt}',
        type: '${O}',
        id: id,
        dataUrl: null
      }, '*');
    });
  });
})();
<\/script>`;function j(e){return`<script>\n${u(e)}\n<\/script>`}function an(e){return j(g(e??{}))}function M(e,t){return/<head[^>]*>/i.test(e)?e.replace(/<head[^>]*>/i,e=>`${e}\n${t}`):`${t}\n${e}`}function on(e){let t=/<meta\b[^>]*name=["']viewport["'][^>]*>/i;return t.test(e)?e.replace(t,e=>/viewport-fit\s*=\s*cover/i.test(e)&&/interactive-widget\s*=\s*resizes-content/i.test(e)?e:/content\s*=\s*["'][^"']*["']/i.test(e)?e.replace(/content\s*=\s*["'][^"']*["']/i,`content="${A}"`):`<meta name="viewport" content="${A}" />`):M(e,`<meta name="viewport" content="${A}" />`)}function sn(e,n,r,i=!1,a=!1,o=!1,s=!1,c=!1,l=!1,u=!1,ee=!1,te=!1,d=!1,f=!1,ne=!1,p=!1,m=!1,h=!0,re=!1,ae=!1,oe=!1,g=!1,se=!1,ce=!1,le=!1,fe=!1,_=!1,Ne=!1,Pe=!1,Fe=!1,Ie=!1,v=!1,y=!1,b=!1,x,Be){let S=on(e);return S.includes(`__sepzokUnloadGuardInjected`)||(S=M(S,Kt)),S.includes(`data-sepzok-layout`)||(S=M(S,Jt)),S.includes(`__sepzokLayoutAssistBridge`)||(S=M(S,qt)),S.includes(`__sepzokPreviewCaptureInjected`)||(S=M(S,rn)),h&&!S.includes(`__sepzokDeviceInjected`)&&(S=M(S,ue())),oe&&!S.includes(`__sepzokClipboardInjected`)&&(S=M(S,de())),se&&!S.includes(`__sepzokImeInjected`)&&(S=M(S,pe({pinyin:ce}))),g&&!S.includes(`__sepzokConnectionsInjected`)&&(S=M(S,me())),S=M(S,an(t(r)??r??{})),i&&!S.includes(`__sepzokRemindInjected`)&&(S=M(S,he())),Fe&&!S.includes(`__sepzokKeepAliveInjected`)&&(S=M(S,ge())),ee&&!S.includes(`__sepzokListPreviewInjected`)&&(S=M(S,_e())),te&&!S.includes(`__sepzokQuickActionInjected`)&&(S=M(S,ve())),d&&!S.includes(`__sepzokScanInjected`)&&(S=M(S,ye())),f&&!S.includes(`__sepzokHomeInfoInjected`)&&(S=M(S,be())),c&&!S.includes(`__sepzokAlertInjected`)&&(S=M(S,xe())),o&&!S.includes(`__sepzokShareInjected`)&&(S=M(S,Se())),ae&&!S.includes(`__sepzokMediaInjected`)&&(S=M(S,Ce())),v&&!S.includes(`__sepzokFilesInjected`)&&(S=M(S,we())),le&&!S.includes(`__sepzokActivityInjected`)&&(S=M(S,Te())),Ie&&!S.includes(`__sepzokCameraInjected`)&&(S=M(S,Ee())),y&&!S.includes(`__sepzokSessionInjected`)&&(S=M(S,De())),fe&&!S.includes(`__sepzokMotionInjected`)&&(S=M(S,Oe())),_&&!S.includes(`__sepzokGamepadInjected`)&&(S=M(S,ke())),Ne&&!S.includes(`__sepzokShakeInjected`)&&(S=M(S,Ae())),Pe&&!S.includes(`__sepzokTranslateInjected`)&&(S=M(S,je())),p&&!S.includes(`__sepzokDrawInjected`)&&(S=M(S,Me())),m&&!S.includes(`__sepzokVoxelInjected`)&&(S=M(S,Re()+ze()+Le())),l&&!S.includes(`__sepzokPortsInjected`)&&(S=M(S,Zt)),s&&!S.includes(`__sepzokLanInjected`)&&(S=M(S,Qt)),b&&!S.includes(`__sepzokStoreInjected`)&&(S=M(S,ie(e,x,Be))),a&&!S.includes(`__sepzokCapabilityInjected`)&&(S=M(S,$t())),re&&a&&!S.includes(`__sepzokWebInjected`)&&(S=M(S,en)),u&&!S.includes(`__sepzokHarnessInjected`)&&(S=M(S,nn)),!S.includes(`source: 'sepzok-runtime'`)&&!S.includes(`sepzok-runtime`)&&(S=M(S,Yt)),n&&!S.includes(`data-sepzap-home`)&&(S=M(S,Xt)),S}function cn(e){let t=[];return(e.helpers||e.test||e.interact)&&t.push(se),e.test&&t.push(le),e.interact&&t.push(ce),t.map(e=>j(e)).join(`
`)}var ln=8388608;function un(e){return(e/1048576).toFixed(1)}function dn(e,t=`index.html`){let n=typeof e[t]==`string`?t:`index.html`,r=0,i=e[n];typeof i==`string`&&(r+=i.length);for(let[t,i]of Object.entries(e))t!==n&&typeof i==`string`&&(o(t)||(t.endsWith(`.css`)||t.endsWith(`.js`)||t.endsWith(`.mjs`))&&(r+=i.length));return r}function fn(e,t=ln){if(!(e<=t))throw Error(i(`studio.runner.srcdocTooLarge`,{size:un(e),limit:un(t)}))}function pn(e){return`<script>
(function () {
  if (window.__sepzokCloudInjected) return;
  window.__sepzokCloudInjected = true;
  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || (data.source !== 'sepzok-cloud-fn' && data.source !== 'sepzok-cloud-cap')) return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });

  function call(source, method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      var timer = setTimeout(function () {
        if (!pending[id]) return;
        delete pending[id];
        reject(new Error('现在连不上线上服务，请先在设置里登录该后端'));
      }, 8000);
      var wrapResolve = function (value) {
        clearTimeout(timer);
        resolve(value);
      };
      var wrapReject = function (err) {
        clearTimeout(timer);
        reject(err);
      };
      pending[id] = { resolve: wrapResolve, reject: wrapReject };
      try {
        parent.postMessage({
          source: source,
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        reject(err);
      }
    });
  }

  function fnCall(method, params) { return call('sepzok-cloud-fn', method, params); }
  function capCall(method, params) { return call('sepzok-cloud-cap', method, params); }

  window.sepzok = window.sepzok || {};
  window.sepzok.cloud = {
    getApiBase: function () { return ${e?JSON.stringify(e):`null`}; },
    fn: {
      listBackends: function () { return fnCall('listBackends', {}); },
      listFns: function (params) { return fnCall('listFns', params || {}); },
      publish: function (params) { return fnCall('publish', params || {}); },
      invoke: function (params) { return fnCall('invoke', params || {}); },
      createRoom: function (params) { return fnCall('createRoom', params || {}); },
      joinRoom: function (params) { return fnCall('joinRoom', params || {}); },
      send: function (params) { return fnCall('send', params || {}); },
      poll: function (params) { return fnCall('poll', params || {}); }
    },
    capability: {
      ensureAuth: function () { return capCall('ensureAuth', {}); },
      listApps: function () { return capCall('listApps', {}); },
      listProcesses: function () { return capCall('listProcesses', {}); },
      createProcess: function (params) { return capCall('createProcess', params || {}); },
      startProcess: function (id) { return capCall('startProcess', { id: id }); },
      stopProcess: function (id) { return capCall('stopProcess', { id: id }); },
      processStatus: function (id) { return capCall('processStatus', { id: id }); },
      admit: function (processId) { return capCall('admit', { processId: processId }); },
      listNodes: function () { return capCall('listNodes', {}); },
      listData: function (packageKey) { return capCall('listData', { packageKey: packageKey }); }
    }
  };
})();
<\/script>`}var mn=`<script>(function(){
if(window.__sepzokSilenced)return;window.__sepzokSilenced=true;
if(typeof AudioNode!=='undefined'&&typeof AudioDestinationNode!=='undefined'){
var connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(dest){
if(dest instanceof AudioDestinationNode)return dest;
return connect.apply(this,arguments);};}
if(typeof HTMLMediaElement!=='undefined'){
Object.defineProperty(HTMLMediaElement.prototype,'muted',{configurable:true,get:function(){return true},set:function(){}});
Object.defineProperty(HTMLMediaElement.prototype,'volume',{configurable:true,get:function(){return 0},set:function(){}});}
if(window.speechSynthesis){
window.speechSynthesis.speak=function(u){
setTimeout(function(){if(u&&typeof u.onend==='function')u.onend(new Event('end'));},0);};}
})();<\/script>`,hn=new Set([`data`,`blob`,`about`,`file`,`pocket`]),gn=new Set([`http`,`https`,`ws`,`wss`]),_n=new Set([`appassets.androidplatform.net`]),vn=/^(?:.*(?:token|secret|password|passwd|authorization)|api[_-]?key|access[_-]?key|refresh)$/i,N=2e3;function P(){try{if(typeof location<`u`&&location.origin)return location.origin}catch{}return``}function F(e,t=P()){try{return new URL(e,t||void 0).href}catch{return e}}function yn(e,t=P()){let n;try{n=new URL(e,t||void 0)}catch{return`remote`}let r=n.protocol.replace(/:$/,``).toLowerCase();if(hn.has(r)||!gn.has(r)||_n.has(n.hostname.toLowerCase()))return`local`;if(t)try{if(n.origin===new URL(t).origin)return`local`}catch{}return`remote`}function I(e,t=P()){return yn(e,t)===`remote`}function bn(e,t=P()){let n=String(e||``).slice(0,N),r;try{r=new URL(n,t||void 0)}catch{return n}r.hash=``;let i=new URLSearchParams;r.searchParams.forEach((e,t)=>{i.set(t,vn.test(t)?`*`:e)});let a=i.toString();return r.search=a?`?${a}`:``,r.href.slice(0,N)}function L(e,t){if(!p(`networkAuditRpc`))return null;try{let n=ne(`networkAuditRpc`,e,JSON.stringify(t));if(n==null)return null;let r=JSON.parse(n);return r&&typeof r==`object`?r:null}catch{return null}}function xn(e){L(`setBlocked`,{blocked:e})}function Sn(){if(!p(`networkAuditRpc`))return{entries:[],editable:!0};let e=L(`tail`,{}),t=e?.body?.entries;if(!Array.isArray(t))return null;let n=[];for(let e of t){if(!e||typeof e!=`object`)continue;let t=e;typeof t.id==`string`&&typeof t.ts==`number`&&typeof t.method==`string`&&typeof t.url==`string`&&n.push({id:t.id,ts:t.ts,method:t.method,url:t.url,source:`native`,outcome:t.outcome===`blocked`||t.outcome===`error`?t.outcome:`ok`,status:typeof t.status==`number`?t.status:void 0,error:typeof t.error==`string`?t.error:void 0,kind:`http`})}return{entries:n,editable:e?.body?.retention===!0}}function Cn(){return!p(`networkAuditRpc`)||L(`clear`,{})?.ok===!0}function wn(e,t,n){return!p(`networkAuditRpc`)||L(`retention`,{count:e,hours:t,remove:n})?.ok===!0}var Tn=`sepzok.networkAudit.v1`,En=`POCKET_NETWORK_BLOCKED`,R={small:{count:100,hours:0},standard:{count:400,hours:0},large:{count:1e3,hours:0},hour:{count:1e3,hours:1},day:{count:1e3,hours:24},week:{count:1e3,hours:168}},Dn=1048576;function On(e){return typeof e==`string`&&Object.prototype.hasOwnProperty.call(R,e)?e:`standard`}var kn=new WeakMap;function An(e){let t=kn.get(e);return t??(t=new TextEncoder().encode(JSON.stringify(e)).length+1,kn.set(e,t)),t}function z(e,t,n=Date.now()){let{hours:r,count:i}=R[t],a=r?n-r*36e5:-1/0,o=2,s=[];for(let t of e)if(!(t.ts<=a)&&(o+=An(t),o>1048576||(s.push(t),s.length===i)))break;return s}var B=`sepzok.networkAudit.blocked`,V=new Set,jn=0,H=null,U=!1,Mn=!1;function W(){return{blocked:h(B)===`1`,entries:[],retention:`standard`}}function Nn(){try{let e=h(Tn);if(!e)return W();let t=JSON.parse(e);if(!t||typeof t!=`object`)return W();let n=h(B),r=On(t.retention),i=Array.isArray(t.entries)?t.entries.filter(In):[],a=z(i,r);return U=a.length!==i.length,{retention:r,blocked:n==null?t.blocked===!0:n===`1`,entries:a}}catch{return W()}}function G(e){try{return m(Tn,JSON.stringify(e)),U=!1,!0}catch{return!1}}function K(e,t){let n=Y(),r=Sn();if(t&&!r||!r?.editable&&e!==n.retention)return null;let i=r?.entries??[],a=z([...new Map([...i,...n.entries].map(e=>[e.id,e])).values()].sort((e,t)=>t.ts-e.ts),e),o=new Set(a.map(e=>e.id)),s=i.filter(e=>!o.has(e.id)).map(e=>e.id),c=n.entries.filter(e=>o.has(e.id)),l=n.retention!==e||c.length!==n.entries.length,u={...n,retention:e,entries:c};if(t&&(l||U)&&!G(u))return null;if(t&&r?.editable){let t=R[e];if(!wn(t.count,t.hours,s))return l&&(U=!G(n)),null}return!t&&l&&(U=!0),H=u,a}function q(){return Y().retention}function Pn(e){return!K(q(),!0)||!K(e,!0)?!1:(J(),!0)}function J(){for(let e of V)e()}function Y(){return H||=Nn(),Fn(),H}function Fn(){Mn||typeof document<`u`&&(Mn=!0,window.addEventListener(`pagehide`,X),document.addEventListener(`visibilitychange`,()=>{document.visibilityState===`hidden`&&X()}))}function X(){H&&K(H.retention,!0)}function In(e){if(!e||typeof e!=`object`)return!1;let t=e;return typeof t.id==`string`&&typeof t.ts==`number`&&typeof t.method==`string`&&typeof t.url==`string`&&(t.source===`host`||t.source===`app`||t.source===`native`)&&(t.outcome===`ok`||t.outcome===`blocked`||t.outcome===`error`)}function Z(){return Y().blocked}function Ln(e){let t=Y();t.blocked===e?xn(e):(m(B,e?`1`:`0`),H={...t,blocked:e},U=!0,X(),J(),xn(e),Hn(e))}function Rn(){return K(q(),!1)??[]}function Q(e){let t={id:e.id||`js-${Date.now()}-${++jn}`,ts:Number.isFinite(e.ts)?Math.min(e.ts,Date.now()):Date.now(),method:String(e.method||`GET`).slice(0,32).toUpperCase(),url:bn(e.url),source:e.source,outcome:e.outcome};e.appId&&(t.appId=e.appId.slice(0,256)),typeof e.status==`number`&&(t.status=e.status),e.error&&(t.error=String(e.error).slice(0,300)),e.kind&&(t.kind=e.kind);let n=Y();return H={...n,entries:z(t.ts<(n.entries[0]?.ts??0)?[...n.entries,t].sort((e,t)=>t.ts-e.ts):[t,...n.entries],n.retention)},U=!0,J(),t}function zn(){let e=Y();return Cn()?(H={...e,entries:[]},U=!G(H),J(),!U):!1}function Bn(e){return V.add(e),()=>{V.delete(e)}}function Vn(e){if(!e||typeof e!=`object`)return;let t=e;if(typeof t.url!=`string`||!t.url)return;let n=t.outcome===`blocked`||t.outcome===`error`?t.outcome:`ok`;Q({method:typeof t.method==`string`?t.method:`GET`,url:t.url.slice(0,2e3),source:`app`,outcome:n,appId:typeof t.appId==`string`&&t.appId?t.appId:void 0,status:typeof t.status==`number`?t.status:void 0,error:typeof t.error==`string`?t.error:void 0,kind:t.kind===`fetch`||t.kind===`xhr`||t.kind===`ws`||t.kind===`eventsource`||t.kind===`beacon`||t.kind===`resource`||t.kind===`http`?t.kind:`fetch`,ts:typeof t.ts==`number`?t.ts:void 0})}function Hn(e){if(typeof document>`u`)return;let t={source:`sepzap-network-audit`,type:`policy`,blocked:e},n=document.querySelectorAll(`iframe`);for(let e=0;e<n.length;e+=1)try{n[e]?.contentWindow?.postMessage(t,`*`)}catch{}}function $(){let e=TypeError(i(`settings.networkAudit.blockedError`));return e.name=En,e}function Un(e){return typeof e==`string`?e:typeof URL<`u`&&e instanceof URL?e.href:e&&typeof e==`object`&&`url`in e?String(e.url):String(e)}function Wn(e,t){return t?.method?String(t.method).toUpperCase():typeof Request<`u`&&e instanceof Request?e.method.toUpperCase():`GET`}function Gn(e){let t=e.fetch;typeof t==`function`&&(e.fetch=function(n,r){let i=F(Un(n)),a=Wn(n,r);return I(i)?Z()?(Q({method:a,url:i,source:`host`,outcome:`blocked`,kind:`fetch`}),Promise.reject($())):t.call(e,n,r).then(e=>(Q({method:a,url:i,source:`host`,outcome:`ok`,status:e.status,kind:`fetch`}),e),e=>{throw Q({method:a,url:i,source:`host`,outcome:`error`,error:e instanceof Error?e.message:String(e),kind:`fetch`}),e}):t.call(e,n,r)})}function Kn(e){let t=e.XMLHttpRequest;if(!t||!t.prototype)return;let n=t.prototype.open,r=t.prototype.send;t.prototype.open=function(e,t,...r){return this.__sepzokNet={method:String(e||`GET`).toUpperCase(),url:F(String(t))},n.apply(this,[e,t,...r])},t.prototype.send=function(e){let t=this.__sepzokNet,n=t?.url||``,i=t?.method||`GET`;if(n&&I(n)&&Z())Q({method:i,url:n,source:`host`,outcome:`blocked`,kind:`xhr`}),this.dispatchEvent(new Event(`error`));else return n&&I(n)&&this.addEventListener(`loadend`,()=>{let e=this.status===0;Q({method:i,url:n,source:`host`,outcome:e?`error`:`ok`,status:e?void 0:this.status,kind:`xhr`})}),r.call(this,e)}}function qn(e){let t=e.WebSocket;if(!t)return;let n=function(e,n){let r=F(String(e));if(I(r)&&Z())throw Q({method:`WS`,url:r,source:`host`,outcome:`blocked`,kind:`ws`}),$();return I(r)&&Q({method:`WS`,url:r,source:`host`,outcome:`ok`,kind:`ws`}),n===void 0?new t(e):new t(e,n)};n.prototype=t.prototype,Object.defineProperty(n,"CONNECTING",{value:t.CONNECTING}),Object.defineProperty(n,"OPEN",{value:t.OPEN}),Object.defineProperty(n,"CLOSING",{value:t.CLOSING}),Object.defineProperty(n,"CLOSED",{value:t.CLOSED}),e.WebSocket=n}function Jn(e){let t=e.EventSource;if(!t)return;let n=function(e,n){let r=F(String(e));if(I(r)&&Z())throw Q({method:`GET`,url:r,source:`host`,outcome:`blocked`,kind:`eventsource`}),$();return I(r)&&Q({method:`GET`,url:r,source:`host`,outcome:`ok`,kind:`eventsource`}),new t(e,n)};n.prototype=t.prototype,Object.defineProperty(n,"CONNECTING",{value:t.CONNECTING}),Object.defineProperty(n,"OPEN",{value:t.OPEN}),Object.defineProperty(n,"CLOSED",{value:t.CLOSED}),e.EventSource=n}function Yn(e){let t=e.navigator;if(!t||typeof t.sendBeacon!=`function`)return;let n=t.sendBeacon.bind(t);t.sendBeacon=function(e,t){let r=F(String(e));return I(r)?Z()?(Q({method:`POST`,url:r,source:`host`,outcome:`blocked`,kind:`beacon`}),!1):(Q({method:`POST`,url:r,source:`host`,outcome:`ok`,kind:`beacon`}),n(e,t)):n(e,t)}}function Xn(e){let t=e.PerformanceObserver;if(t)try{new t(e=>{for(let t of e.getEntries()){let e=t,n=e.initiatorType;if(n===`fetch`||n===`xmlhttprequest`)continue;let r=e.name;I(r)&&Q({method:`GET`,url:r,source:`host`,outcome:Z()&&yn(r)===`remote`?`blocked`:`ok`,kind:`resource`})}}).observe({type:`resource`,buffered:!0})}catch{}}function Zn(e){e.addEventListener(`message`,e=>{let t=e.data;!t||t.source!==`sepzap-network-audit`&&t.source!==`pocket-network-audit`||t.type!==`event`||Vn(t.entry)})}function Qn(){let e=globalThis;e.__sepzokHostNetworkAuditInstalled||(e.__sepzokHostNetworkAuditInstalled=!0,Gn(e),Kn(e),qn(e),Jn(e),Yn(e),Xn(e),typeof window<`u`&&Zn(window),Ln(Z()))}function $n(e){return e?`<meta data-pocket-network-csp http-equiv="Content-Security-Policy" content="default-src 'unsafe-inline' 'unsafe-eval' data: blob:; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; frame-src 'none';">`:``}function er(e){let t=JSON.stringify(e.appId||``);return`<script data-pocket-network-audit>
(function () {
  if (window.__sepzokNetworkAuditInjected) return;
  window.__sepzokNetworkAuditInjected = true;
  var blocked = ${e.blocked?`true`:`false`};
  var appId = ${t};
  var blockMsg = ${JSON.stringify(i(`settings.networkAudit.blockedError`))};
  function resolveHref(input) {
    try { return new URL(String(input), location.href).href; } catch (e) { return String(input || ''); }
  }
  function isRemote(href) {
    try {
      var u = new URL(href);
      var scheme = u.protocol.replace(':', '');
      if (scheme === 'data' || scheme === 'blob' || scheme === 'about' || scheme === 'file' || scheme === 'pocket') return false;
      if (scheme !== 'http' && scheme !== 'https' && scheme !== 'ws' && scheme !== 'wss') return false;
      if (u.hostname === 'appassets.androidplatform.net') return false;
      return true;
    } catch (e) { return true; }
  }
  function report(entry) {
    if (!isRemote(entry.url)) return;
    try {
      parent.postMessage({
        source: 'sepzap-network-audit',
        type: 'event',
        entry: {
          method: entry.method || 'GET',
          url: String(entry.url || '').slice(0, 2000),
          outcome: entry.outcome || 'ok',
          status: entry.status,
          error: entry.error,
          kind: entry.kind || 'fetch',
          appId: appId,
          ts: Date.now()
        }
      }, '*');
    } catch (e) {}
  }
  function blockedErr() {
    var err = new TypeError(blockMsg);
    err.name = 'POCKET_NETWORK_BLOCKED';
    return err;
  }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-network-audit' || data.type !== 'policy') return;
    blocked = !!data.blocked;
  });
  if (typeof fetch === 'function') {
    var origFetch = fetch;
    window.fetch = function (input, init) {
      var href = resolveHref(input && input.url ? input.url : input);
      var method = (init && init.method) || (input && input.method) || 'GET';
      if (!isRemote(href)) return origFetch.apply(this, arguments);
      if (blocked) {
        report({ method: method, url: href, outcome: 'blocked', kind: 'fetch' });
        return Promise.reject(blockedErr());
      }
      return origFetch.apply(this, arguments).then(function (res) {
        report({ method: method, url: href, outcome: 'ok', status: res.status, kind: 'fetch' });
        return res;
      }, function (err) {
        report({ method: method, url: href, outcome: 'error', error: err && err.message ? err.message : String(err), kind: 'fetch' });
        throw err;
      });
    };
  }
  if (window.XMLHttpRequest && XMLHttpRequest.prototype) {
    var origOpen = XMLHttpRequest.prototype.open;
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__sepzokNet = { method: String(method || 'GET').toUpperCase(), url: resolveHref(url) };
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var meta = this.__sepzokNet || {};
      if (meta.url && isRemote(meta.url) && blocked) {
        report({ method: meta.method, url: meta.url, outcome: 'blocked', kind: 'xhr' });
        this.dispatchEvent(new Event('error'));
        return;
      }
      if (meta.url && isRemote(meta.url)) {
        this.addEventListener('loadend', function () {
          var failed = this.status === 0;
          report({
            method: meta.method,
            url: meta.url,
            outcome: failed ? 'error' : 'ok',
            status: failed ? undefined : this.status,
            kind: 'xhr'
          });
        });
      }
      return origSend.apply(this, arguments);
    };
  }
  if (window.WebSocket) {
    var OrigWS = window.WebSocket;
    window.WebSocket = function (url, protocols) {
      var href = resolveHref(url);
      if (isRemote(href) && blocked) {
        report({ method: 'WS', url: href, outcome: 'blocked', kind: 'ws' });
        throw blockedErr();
      }
      if (isRemote(href)) report({ method: 'WS', url: href, outcome: 'ok', kind: 'ws' });
      return protocols === undefined ? new OrigWS(url) : new OrigWS(url, protocols);
    };
    window.WebSocket.prototype = OrigWS.prototype;
    window.WebSocket.CONNECTING = OrigWS.CONNECTING;
    window.WebSocket.OPEN = OrigWS.OPEN;
    window.WebSocket.CLOSING = OrigWS.CLOSING;
    window.WebSocket.CLOSED = OrigWS.CLOSED;
  }
  if (window.EventSource) {
    var OrigES = window.EventSource;
    window.EventSource = function (url, init) {
      var href = resolveHref(url);
      if (isRemote(href) && blocked) {
        report({ method: 'GET', url: href, outcome: 'blocked', kind: 'eventsource' });
        throw blockedErr();
      }
      if (isRemote(href)) report({ method: 'GET', url: href, outcome: 'ok', kind: 'eventsource' });
      return new OrigES(url, init);
    };
    window.EventSource.prototype = OrigES.prototype;
  }
  if (navigator && typeof navigator.sendBeacon === 'function') {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      var href = resolveHref(url);
      if (!isRemote(href)) return origBeacon(url, data);
      if (blocked) {
        report({ method: 'POST', url: href, outcome: 'blocked', kind: 'beacon' });
        return false;
      }
      report({ method: 'POST', url: href, outcome: 'ok', kind: 'beacon' });
      return origBeacon(url, data);
    };
  }
  try {
    if (typeof PerformanceObserver === 'function') {
      var po = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (entry) {
          if (entry.initiatorType === 'fetch' || entry.initiatorType === 'xmlhttprequest') return;
          if (!isRemote(entry.name)) return;
          report({ method: 'GET', url: entry.name, outcome: blocked ? 'blocked' : 'ok', kind: 'resource' });
        });
      });
      po.observe({ type: 'resource', buffered: true });
    }
  } catch (e) {}
})();
<\/script>`}function tr(e,t=`index.html`,n={}){if(!(e[t]||e[`index.html`]))throw Error(i(`errors.runtime.missingIndexHtml`));fn(dn(e,t));let r=te(e,t);r=ee(r),r=sn(r,!!n.hostBridge,n.storageSnapshot,!!n.remindBridge,!!n.capabilityBridge,!!n.shareBridge,!!n.lanBridge,!!n.alertBridge,!!n.portsBridge,!!n.harnessBridge,!!n.listPreviewBridge,!!n.quickActionBridge,!!n.scanBridge,!!n.homeInfoBridge,!1,!!n.drawBridge,!!n.voxelBridge,n.deviceBridge!==!1,!!n.webBridge,!!n.mediaBridge,n.clipboardBridge===void 0?Object.values(e).some(e=>typeof e==`string`&&e.includes(`sepzok.clipboard`)):n.clipboardBridge===!0,n.connectionsBridge===void 0?Object.values(e).some(e=>typeof e==`string`&&e.includes(`sepzok.connections`)):n.connectionsBridge===!0,!!n.imeBridge,!!n.imePinyinBridge,!!n.activityBridge,!!n.motionBridge,!!n.gamepadBridge,!!n.shakeBridge,!!n.translateBridge,!!n.keepAliveBridge&&n.surface!==`widget`,!!n.cameraBridge,!!n.filesBridge,!!n.sessionBridge,!!n.storeBridge,e[`db-schema.json`],n.testHarness?n.testDeadline:void 0),n.surface===`widget`&&!r.includes(`__sepzokWidgetSurfaceInjected`)&&(r=M(r,tn)),r.includes(`__sepzokNetworkAuditInjected`)||(r=M(r,er({blocked:Z(),appId:n.appId??``})));let o=$n(Z());o&&!r.includes(`data-sepzap-network-csp`)&&(r=M(r,o)),`cloudApiBase`in n&&!r.includes(`__sepzokCloudInjected`)&&(r=M(r,pn(n.cloudApiBase??null))),(n.observeConsole||n.testHarness||n.interactHarness)&&(r=M(r,mn),r=a(r,cn({helpers:!0,test:!!n.testHarness,interact:!!n.interactHarness})));let s=n.appendScripts||[];if(s.length){let e=s.map(e=>j(c(e))).join(`
`);r=a(r,e)}return fn(r.length),{srcdoc:r}}function nr(e){let t=`<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>pocket-unit</title></head><body></body></html>`,n=e.includeScripts.map(([e,t])=>l(e,t)).join(`
`);n&&(t=a(t,n)),t=sn(t,!1,e.storageSnapshot??{},!1,!1,!1,!1,!1,!1,!1),t.includes(`__sepzokNetworkAuditInjected`)||(t=M(t,er({blocked:Z(),appId:``}))),t=a(t,cn({helpers:!0,test:!0}));let r=(e.testScripts||[]).map(e=>j(c(e))).join(`
`);return r&&(t=a(t,r)),{srcdoc:t}}export{gt as A,Je as B,yt as C,vt as D,Tt as E,ut as F,qe as G,S as H,w as I,v as J,Be as K,Ve as L,Ct as M,dt as N,St as O,C as P,He as R,_t as S,At as T,Ge as U,We as V,Ye as W,Ne as X,y as Y,g as Z,k as _,Z as a,mt as b,Ln as c,Dn as d,An as f,M as g,Sn as h,zn as i,Et as j,bt as k,Pn as l,R as m,nr as n,Rn as o,z as p,Ke as q,Qn as r,q as s,tr as t,Bn as u,Ft as v,xt as w,pt as x,Gt as y,Ue as z};