/** Shared DOM + console ring for Studio Agent observe (classic script). */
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

  function qs(sel) {
    var el = document.querySelector(sel);
    if (!el) throw new Error('未找到元素：' + sel);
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
      var kf = a.effect && typeof a.effect.getKeyframes === 'function' ? a.effect.getKeyframes() : [];
      if (!kf.some(function (k) { return k.opacity !== undefined; })) return false;
      var end = kf.filter(function (k) { return Number(k.offset) === 1; })[0];
      return !end || String(end.opacity) !== '0';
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

  window.__sepzokDom = {
    qs: qs,
    isVisible: isVisible,
    clickEl: clickEl,
    fillEl: fillEl,
    captureRootDataUrl: captureRootDataUrl,
    captureForHost: captureForHost,
  };
})();
