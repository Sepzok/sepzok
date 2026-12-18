/** pocketTest API for light-app run_tests (classic script). */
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

  function finishPayload(ok, extraMessage) {
    if (doneSent) return;
    doneSent = true;
    post('done', {
      ok: !!ok,
      results: results.slice(),
      screenshots: screenshots.slice(),
      invokes: invokes.slice(),
      logs: typeof window.__sepzokReadAgentLogs === 'function' ? window.__sepzokReadAgentLogs() : [],
      message: extraMessage || '',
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

  var assertApi = {
    equal: function (a, b, msg) {
      if (a !== b) throw new Error(msg || 'expected ' + b + ', got ' + a);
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

  var api = {
    assert: assertApi,
    click: function (selector) {
      dom.clickEl(dom.qs(selector));
    },
    fill: function (selector, value) {
      dom.fillEl(dom.qs(selector), value);
    },
    expectVisible: function (selector) {
      var el = dom.qs(selector);
      if (!dom.isVisible(el)) throw new Error('元素不可见：' + selector);
    },
    expectText: function (selector, text) {
      var el = dom.qs(selector);
      var got = (el.textContent || '').trim();
      var want = String(text);
      if (got.indexOf(want) < 0) {
        throw new Error('文本不包含「' + want + '」（实际：' + got.slice(0, 80) + '）');
      }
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
        .then(function () {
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
