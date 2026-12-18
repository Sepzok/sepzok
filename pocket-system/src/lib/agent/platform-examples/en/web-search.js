/**
 * Sepzok platform example: sepzok-web web search / news
 * Dialogue on DeepSeek Pro with your own key uses DeepSeek Responses
 * server web_search and returns { provider:'deepseek', query, results }.
 * Other dialogue models use Sepzok Cloud / Tencent WSA (provider:'tencent_wsa').
 * A missing key or a failed search does not switch engines. news_headlines stays on the cloud.
 * Source of truth for Agent tool read_platform_example id=web-search
 * Runtime: injects sepzok.capability when gateway paired (RunView + Studio).
 * sepzok.web is injected by the host web-search plugin (web.search space).
 * Unpaired / unauthorized / plugin not applied → no bridge; do not hardcode search API keys.
 *
 * Ops sets CLOUD_WSA_API_KEY in the cloud; the device syncs the gateway connection with the signed-in session
 * `sepzok-web`。Never hardcode a search API key in the app.
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-web',
 *     capabilities: ['web_search', 'news_headlines'],
 *     description: 'Web search and timely news',
 *   }],
 * })
 *
 * Studio Agent：list_capabilities → call_capability('sepzok-web', 'web_search', …)
 * Settings → Device Link must grant sepzok-web to the Agent.
 */
function hasSepzokWeb() {
  return typeof sepzok !== 'undefined' && sepzok.web && typeof sepzok.web.search === 'function'
}

function hasSepzokCapability() {
  return typeof sepzok !== 'undefined' && sepzok.capability
}

/**
 * @param {string} query
 * @param {{ count?: number }} [opts]
 * @returns {Promise<{ provider: string, query: string, results: Array<{ title: string, url: string, snippet: string }> }>}
 */
async function webSearch(query, opts) {
  var q = String(query || '').trim()
  if (!q) throw new Error('Need search query')
  if (hasSepzokWeb()) {
    return sepzok.web.search({ query: q, count: opts && opts.count })
  }
  if (!hasSepzokCapability()) {
    throw new Error(
      'Web-search bridge is not available (gateway unpaired or not injected). Pair Device Link, then use RunView/Studio preview; confirm online sign-in, sepzok-web synced on the gateway, and user grant.',
    )
  }
  return sepzok.capability.invoke('sepzok-web', 'web_search', {
    body: { query: q, count: (opts && opts.count) || 8 },
  })
}

/**
 * Timely news (last 24h; cloud maps the Tencent WSA window)
 * @param {string} query
 * @param {{ count?: number }} [opts]
 */
async function newsHeadlines(query, opts) {
  var q = String(query || '').trim()
  if (!q) throw new Error('Need news query')
  if (hasSepzokWeb() && typeof sepzok.web.news === 'function') {
    return sepzok.web.news({ query: q, count: opts && opts.count })
  }
  if (!hasSepzokCapability()) {
    throw new Error('sepzok.capability / sepzok.web is not available here (preview page or not granted)')
  }
  return sepzok.capability.invoke('sepzok-web', 'news_headlines', {
    body: { query: q, count: (opts && opts.count) || 8 },
  })
}

async function renderSearchResults(container, query) {
  var el = typeof container === 'string' ? document.querySelector(container) : container
  if (!el) return
  el.textContent = 'Searching…'
  try {
    var data = await webSearch(query, { count: 8 })
    var results = (data && data.results) || []
    if (!results.length) {
      el.textContent = 'No results (or CLOUD_WSA_API_KEY is not set in the cloud)'
      return
    }
    el.innerHTML = ''
    for (var i = 0; i < results.length; i++) {
      var r = results[i]
      var a = document.createElement('a')
      a.href = r.url || '#'
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = r.title || r.url || 'Untitled'
      var p = document.createElement('p')
      p.textContent = r.snippet || ''
      var div = document.createElement('div')
      div.appendChild(a)
      div.appendChild(p)
      el.appendChild(div)
    }
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    el.textContent = 'Search failed: ' + msg
  }
}

void renderSearchResults
void newsHeadlines
