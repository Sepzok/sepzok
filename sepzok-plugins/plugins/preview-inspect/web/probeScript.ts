/**
 * Preview probe script for preview-inspect.
 * Runs inside the previewed app document (sandboxed), ES5 only: it talks to the
 * host with messages and reports the element the user picked.
 */
export const PREVIEW_INSPECT_PROBE_ID = 'preview-inspect'

export const PREVIEW_INSPECT_PROBE_SCRIPT = `(function () {
  var ID = 'preview-inspect';
  if (window.__sepzokPreviewInspect) return;
  window.__sepzokPreviewInspect = true;
  var parentWin = window.parent;
  if (!parentWin || parentWin === window) return;

  var picking = false;
  var hovered = null;
  var chosen = null;
  var box = null;
  var tag = null;
  var raf = 0;

  function post(type, extra) {
    var msg = { source: 'sepzok-probe', probe: ID, type: type };
    if (extra) for (var k in extra) msg[k] = extra[k];
    try { parentWin.postMessage(msg, '*'); } catch (e) {}
  }

  function ensureBox() {
    if (box && box.isConnected) return;
    box = document.createElement('div');
    box.setAttribute('data-sepzok-probe-ui', '1');
    box.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;box-sizing:border-box;border:2px solid #2f6df6;background:rgba(47,109,246,.14);border-radius:2px;display:none;left:0;top:0;width:0;height:0';
    tag = document.createElement('div');
    tag.style.cssText = 'position:absolute;left:-2px;bottom:100%;margin-bottom:2px;max-width:70vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:11px/16px system-ui,sans-serif;color:#fff;background:#2f6df6;padding:0 6px;border-radius:3px';
    box.appendChild(tag);
    (document.body || document.documentElement).appendChild(box);
  }

  function label(el) {
    var s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    var c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2) : [];
    for (var i = 0; i < c.length; i++) if (c[i]) s += '.' + c[i];
    return s;
  }

  function paint() {
    raf = 0;
    var el = picking ? hovered : chosen;
    if (!el || !el.isConnected) { if (box) box.style.display = 'none'; return; }
    ensureBox();
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = r.left + 'px';
    box.style.top = r.top + 'px';
    box.style.width = r.width + 'px';
    box.style.height = r.height + 'px';
    tag.textContent = label(el);
    tag.style.display = r.top < 20 ? 'none' : 'block';
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(paint); }

  function isUi(el) { return el && el.closest && el.closest('[data-sepzok-probe-ui]'); }
  function targetOf(e) {
    var el = e.target;
    if (!el || el.nodeType !== 1) el = el && el.parentElement;
    if (!el || isUi(el) || el === document.documentElement) return null;
    return el;
  }

  function cut(s, n) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) : s; }

  function selectorOf(el) {
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && node !== document.documentElement && parts.length < 6) {
      var part = node.tagName.toLowerCase();
      if (node.id) { parts.unshift(part + '#' + node.id); break; }
      var cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
      if (cls.length) part += '.' + cls.join('.');
      var p = node.parentElement;
      if (p) {
        var same = 0, idx = 0;
        for (var i = 0; i < p.children.length; i++) {
          if (p.children[i].tagName === node.tagName) { same++; if (p.children[i] === node) idx = same; }
        }
        if (same > 1) part += ':nth-of-type(' + idx + ')';
      }
      parts.unshift(part);
      node = p;
    }
    return parts.join(' > ');
  }

  function describe(el) {
    var cs = window.getComputedStyle(el);
    var r = el.getBoundingClientRect();
    var attrs = {};
    var names = ['role', 'aria-label', 'name', 'type', 'placeholder', 'alt', 'title', 'href', 'value'];
    for (var i = 0; i < names.length; i++) {
      var v = el.getAttribute(names[i]);
      if (v != null && v !== '') attrs[names[i]] = cut(v, 120);
    }
    var clone = el.cloneNode(false);
    var html = clone.outerHTML || '';
    var chain = [];
    var up = el.parentElement;
    while (up && up !== document.documentElement && chain.length < 3) { chain.push(label(up)); up = up.parentElement; }
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      classes: typeof el.className === 'string' ? cut(el.className, 160) : '',
      text: cut(el.innerText || el.textContent, 160),
      selector: selectorOf(el),
      attrs: attrs,
      openTag: cut(html, 300),
      ancestors: chain,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      viewport: { w: window.innerWidth, h: window.innerHeight },
      style: {
        color: cs.color,
        background: cs.backgroundColor,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        display: cs.display,
        position: cs.position
      }
    };
  }

  function swallow(e) {
    if (!picking) return;
    if (isUi(e.target)) return;
    e.stopPropagation();
    if (e.cancelable && (e.type === 'contextmenu' || e.type === 'dblclick' || e.type === 'submit')) e.preventDefault();
  }

  function onMove(e) {
    if (!picking) return;
    var el = targetOf(e);
    if (el !== hovered) { hovered = el; schedule(); }
  }
  function onDown(e) {
    if (!picking) return;
    var el = targetOf(e);
    if (el && el !== hovered) { hovered = el; schedule(); }
    e.stopPropagation();
  }
  function onClick(e) {
    if (!picking) return;
    var el = targetOf(e);
    e.stopPropagation();
    e.stopImmediatePropagation && e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    if (!el) return;
    picking = false;
    chosen = el;
    hovered = null;
    schedule();
    post('picked', { info: describe(el) });
  }
  function onKey(e) {
    if (!picking || e.key !== 'Escape') return;
    e.stopPropagation();
    picking = false;
    hovered = null;
    schedule();
    post('cancel');
  }

  var swallowed = ['mousedown', 'mouseup', 'pointerup', 'touchend', 'dblclick', 'contextmenu', 'submit'];
  window.addEventListener('pointermove', onMove, true);
  window.addEventListener('mouseover', onMove, true);
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('touchstart', onDown, { capture: true, passive: true });
  window.addEventListener('click', onClick, true);
  window.addEventListener('keydown', onKey, true);
  for (var i = 0; i < swallowed.length; i++) window.addEventListener(swallowed[i], swallow, true);
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);

  window.addEventListener('message', function (event) {
    if (event.source !== parentWin) return;
    var d = event.data;
    if (!d || d.source !== 'sepzok-probe-host' || d.probe !== ID) return;
    if (d.type === 'enter') { picking = true; chosen = null; hovered = null; schedule(); post('entered'); }
    else if (d.type === 'exit') { picking = false; hovered = null; schedule(); }
    else if (d.type === 'clear') { picking = false; hovered = null; chosen = null; schedule(); }
  });

  post('ready');
})();`
