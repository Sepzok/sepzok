/** Step-wise host↔iframe protocol for interact_preview (classic script). */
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
    return String(s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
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
          var lt = (lab.textContent || '').trim().replace(/\s+/g, ' ');
          if (lt) return lt;
        }
      } catch (e) {}
    }
    var ph = el.getAttribute('placeholder');
    var text = (el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ');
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
    return lines.join('\n');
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
