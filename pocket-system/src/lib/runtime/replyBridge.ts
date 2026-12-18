/**
 * Classic-script snippet: window.sepzok.reply (chat / chatStream / model picker).
 * Separate from sepzok.ai — never routes through sepzok-llm.
 */

export function installReplyBridge(): string {
  return `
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
  };`
}
