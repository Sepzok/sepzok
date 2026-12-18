/**
 * 随造识图 — commercial demo: sepzok.ai.chat with images
 * storage: sepzap-demo-ai-chat-vision-
 */
const PREFIX = 'sepzap-demo-ai-chat-vision-';
const KEYS = { messages: PREFIX + 'messages', draft: PREFIX + 'draft' };
const MAX_IMAGES = 2;
const PICK_INPUT_FOCUS_CANCEL_MS = 1500;

function byId(id) { return document.getElementById(id); }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch (e) { return fallback; }
}
function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    toast('本地保存失败（空间不足或隐私模式）', 'error');
    return false;
  }
}
function installKeyboardAssist() {
  if (window.__sepzokLayoutAssistInjected) return;
  window.__sepzokLayoutAssistInjected = true;
  var root = document.documentElement;
  function apply() {
    var vv = window.visualViewport;
    if (!vv) {
      root.style.setProperty('--vvh', window.innerHeight + 'px');
      root.style.setProperty('--vv-offset-top', '0px');
      return;
    }
    root.style.setProperty('--vvh', vv.height + 'px');
    root.style.setProperty('--vv-offset-top', vv.offsetTop + 'px');
  }
  apply();
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', apply);
    window.visualViewport.addEventListener('scroll', apply);
  }
  window.addEventListener('resize', apply);
}
var toastTimer = null;
function toast(msg, kind) {
  var el = byId('toast');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
  el.classList.remove('is-ok', 'is-err', 'is-busy');
  if (kind === 'ok') el.classList.add('is-ok');
  else if (kind === 'error') el.classList.add('is-err');
  else if (kind === 'busy') el.classList.add('is-busy');
  if (toastTimer) clearTimeout(toastTimer);
  if (msg) toastTimer = setTimeout(function () { el.hidden = true; }, 2800);
}
function showBanner(msg) {
  var el = byId('api-banner');
  if (!el) return;
  el.hidden = !msg;
  el.textContent = msg || '';
}

function hasChat() {
  return typeof sepzok !== 'undefined' && sepzok.ai && typeof sepzok.ai.chat === 'function';
}
function hasProviderBridge() {
  return typeof sepzok !== 'undefined' && sepzok.ai &&
    typeof sepzok.ai.getProviders === 'function';
}
function selectedLlmProvider(view) {
  if (!view || !Array.isArray(view.options)) return null;
  for (var i = 0; i < view.options.length; i += 1) {
    if (view.options[i].id === view.selectedId) return view.options[i];
  }
  return null;
}
async function refreshChatReadiness() {
  var pill = byId('conn-pill');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-err');
  if (!hasChat()) {
    showBanner('当前环境无 sepzok.ai.chat。请授权 chat_completions；安装版可选本机模型。勿硬编码 Key。');
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    return;
  }
  if (!hasProviderBridge()) {
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
    return;
  }
  try {
    var view = await sepzok.ai.getProviders();
    var selected = selectedLlmProvider(view);
    if (selected && !selected.ready) {
      pill.textContent = '未就绪';
      pill.classList.add('is-err');
      showBanner(selected.hint || '当前模型未就绪。请到设置 → AI 配置支持识图的官方模型。');
      return;
    }
    showBanner('');
    pill.textContent = '已连接';
    pill.classList.add('is-ok');
  } catch (err) {
    pill.textContent = '未连接';
    pill.classList.add('is-err');
    showBanner(err && err.message ? err.message : '无法读取模型状态');
  }
}

async function ensureCameraPermission() {
  if (typeof window.requestHostPermission === 'function') {
    var st = await window.requestHostPermission('camera');
    if (st === 'denied' || st === 'prompt') {
      throw new Error('需允许使用相机');
    }
  }
}

function pickImageFiles(inputEl, mode) {
  var ready = mode === 'camera' ? ensureCameraPermission() : Promise.resolve();
  return ready.then(function () {
    inputEl.value = '';
    if (mode === 'camera') {
      inputEl.setAttribute('accept', 'image/*');
      inputEl.setAttribute('capture', 'environment');
    } else {
      inputEl.setAttribute('accept', 'image/*');
      inputEl.removeAttribute('capture');
    }
    return new Promise(function (resolve, reject) {
      var settled = false;
      function finish(files) {
        if (settled) return;
        settled = true;
        inputEl.removeEventListener('change', onChange);
        window.removeEventListener('focus', onFocus);
        resolve(files);
      }
      function onChange() {
        finish(inputEl.files ? Array.from(inputEl.files) : []);
      }
      function onFocus() {
        window.setTimeout(function () {
          if (!settled) finish([]);
        }, PICK_INPUT_FOCUS_CANCEL_MS);
      }
      inputEl.addEventListener('change', onChange, { once: true });
      window.addEventListener('focus', onFocus, { once: true });
      try {
        inputEl.click();
      } catch (err) {
        settled = true;
        inputEl.removeEventListener('change', onChange);
        window.removeEventListener('focus', onFocus);
        reject(err instanceof Error ? err : new Error('无法打开图片选择器'));
      }
    });
  });
}

function fileToDataUrl(file) {
  if (!file || file.size === 0) return Promise.reject(new Error('图片文件为空，请重试'));
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('读取图片失败'));
    };
    reader.onerror = function () { reject(new Error('读取图片失败')); };
    reader.readAsDataURL(file);
  });
}

function buildUserMessage(text, dataUrls) {
  var urls = (dataUrls || []).slice(0, MAX_IMAGES);
  if (!urls.length) return { role: 'user', content: text || '' };
  var parts = [];
  if (text && String(text).trim()) parts.push({ type: 'text', text: String(text).trim() });
  urls.forEach(function (url) {
    parts.push({ type: 'image_url', image_url: { url: url } });
  });
  return { role: 'user', content: parts };
}

function userPreview(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  var texts = [];
  content.forEach(function (part) {
    if (part && part.type === 'text' && part.text) texts.push(part.text);
  });
  var n = content.filter(function (p) { return p && p.type === 'image_url'; }).length;
  return (n ? '（' + n + ' 张图）' : '') + (texts.length ? ' ' + texts.join(' ') : '');
}

function imageUrlsOf(content) {
  if (!Array.isArray(content)) return [];
  return content.map(function (p) {
    return p && p.type === 'image_url' && p.image_url ? p.image_url.url : '';
  }).filter(Boolean);
}

var pendingImages = [];
var messages = loadJSON(KEYS.messages, []);
if (!Array.isArray(messages)) messages = [];

function renderThumbs() {
  var box = byId('thumbs');
  box.textContent = '';
  box.hidden = pendingImages.length === 0;
  pendingImages.forEach(function (url, idx) {
    var wrap = document.createElement('div');
    wrap.className = 'thumb';
    var img = document.createElement('img');
    img.src = url;
    img.alt = '已选图片 ' + (idx + 1);
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'thumb-x';
    x.setAttribute('aria-label', '去掉这张图');
    x.textContent = '×';
    x.onclick = function () {
      pendingImages.splice(idx, 1);
      renderThumbs();
    };
    wrap.appendChild(img);
    wrap.appendChild(x);
    box.appendChild(wrap);
  });
}

function renderMessages(list) {
  var box = byId('messages');
  var empty = byId('empty');
  box.textContent = '';
  if (!list.length) { empty.hidden = false; return; }
  empty.hidden = true;
  list.forEach(function (m) {
    var el = document.createElement('div');
    el.className = 'bubble ' + (m.role === 'user' ? 'user' : 'assistant');
    var urls = imageUrlsOf(m.content);
    if (urls.length) {
      var row = document.createElement('div');
      row.className = 'bubble-thumbs';
      urls.forEach(function (url) {
        var img = document.createElement('img');
        img.src = url;
        img.alt = '';
        row.appendChild(img);
      });
      el.appendChild(row);
    }
    var text = document.createElement('div');
    text.textContent = m.role === 'user' ? userPreview(m.content) : (m.content || '');
    el.appendChild(text);
    box.appendChild(el);
  });
  box.scrollTop = box.scrollHeight;
}

async function addFiles(files) {
  var room = MAX_IMAGES - pendingImages.length;
  if (room <= 0) {
    toast('本机识图最多 ' + MAX_IMAGES + ' 张', 'error');
    return;
  }
  var take = files.slice(0, room);
  for (var i = 0; i < take.length; i += 1) {
    pendingImages.push(await fileToDataUrl(take[i]));
  }
  renderThumbs();
  if (files.length > room) toast('只保留前 ' + MAX_IMAGES + ' 张', 'error');
}

installKeyboardAssist();
renderMessages(messages);
byId('prompt').value = loadJSON(KEYS.draft, '') || '';
if (typeof installLlmProviderSwitcher === 'function') {
  installLlmProviderSwitcher(toast);
}
if (!hasChat()) {
  showBanner('当前环境无 sepzok.ai.chat。请授权 chat_completions；安装版可选本机模型。勿硬编码 Key。');
  byId('conn-pill').textContent = '未连接';
  byId('conn-pill').classList.add('is-err');
} else {
  void refreshChatReadiness();
}

byId('quick-chips').addEventListener('click', function (e) {
  var btn = e.target.closest('.chip');
  if (!btn) return;
  document.querySelectorAll('#quick-chips .chip').forEach(function (c) { c.classList.remove('is-active'); });
  btn.classList.add('is-active');
  byId('prompt').value = btn.getAttribute('data-q') || '';
  saveJSON(KEYS.draft, byId('prompt').value);
});
byId('prompt').addEventListener('input', function () { saveJSON(KEYS.draft, byId('prompt').value); });
byId('prompt').addEventListener('paste', function (e) {
  var items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  var files = [];
  for (var i = 0; i < items.length; i += 1) {
    if (items[i].type && items[i].type.indexOf('image/') === 0) {
      var f = items[i].getAsFile();
      if (f) files.push(f);
    }
  }
  if (!files.length) return;
  e.preventDefault();
  void addFiles(files).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
});

byId('btn-album').onclick = function () {
  void pickImageFiles(byId('pick-album'), 'album').then(addFiles).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
};
byId('btn-camera').onclick = function () {
  void pickImageFiles(byId('pick-camera'), 'camera').then(addFiles).catch(function (err) {
    toast(err instanceof Error ? err.message : String(err), 'error');
  });
};

byId('btn-clear').onclick = function () {
  byId('confirm-bar').hidden = false;
};
byId('btn-cancel-clear').onclick = function () {
  byId('confirm-bar').hidden = true;
};
byId('btn-confirm-clear').onclick = function () {
  messages = [];
  pendingImages = [];
  saveJSON(KEYS.messages, messages);
  renderMessages(messages);
  renderThumbs();
  byId('confirm-bar').hidden = true;
  toast('已清空', 'ok');
};

byId('btn-send').onclick = async function () {
  var prompt = byId('prompt').value.trim();
  if (!pendingImages.length && !prompt) {
    toast('请先选图或输入问题', 'error');
    return;
  }
  if (!pendingImages.length) {
    toast('识图需要至少一张图', 'error');
    return;
  }
  saveJSON(KEYS.draft, prompt);
  if (!hasChat()) { toast('无 sepzok.ai.chat，未发送', 'error'); return; }
  var userMsg = buildUserMessage(prompt || '这张图里有什么？', pendingImages);
  messages.push(userMsg);
  saveJSON(KEYS.messages, messages);
  pendingImages = [];
  renderThumbs();
  byId('prompt').value = '';
  saveJSON(KEYS.draft, '');
  renderMessages(messages);
  var pending = document.createElement('div');
  pending.className = 'bubble assistant is-pending';
  pending.textContent = '正在看图…';
  byId('messages').appendChild(pending);
  byId('empty').hidden = true;
  byId('btn-send').disabled = true;
  toast('请求中…', 'busy');
  try {
    var result = await sepzok.ai.chat({ messages: [userMsg] });
    var data = (result && result.result && result.result.data) || (result && result.data) || result;
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    pending.remove();
    if (typeof text === 'string' && text.trim()) {
      messages.push({ role: 'assistant', content: text.trim() });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('已收到答复', 'ok');
    } else {
      messages.push({ role: 'assistant', content: '模型返回为空或无法解析。' });
      saveJSON(KEYS.messages, messages);
      renderMessages(messages);
      toast('返回为空', 'error');
    }
  } catch (e) {
    pending.remove();
    var err = e instanceof Error ? e.message : String(e);
    messages.push({ role: 'assistant', content: '出错：' + err });
    saveJSON(KEYS.messages, messages);
    renderMessages(messages);
    toast(err, 'error');
  } finally {
    byId('btn-send').disabled = false;
  }
};
