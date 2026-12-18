/**
 * Sepzok platform example: sepzok-web 联网搜索 / 新闻
 * 对话模型是自带 Key 的 DeepSeek Pro 时，web_search 走 DeepSeek Responses
 * 的服务端 web_search，返回 { provider:'deepseek', query, results }。
 * 其它对话模型走随造云 / 腾讯 WSA（provider:'tencent_wsa'）。
 * 缺 Key 或搜索失败不会改走另一边。news_headlines 只走随造云。
 * Source of truth for Agent tool read_platform_example id=web-search
 * Runtime: injects sepzok.capability when gateway paired (RunView + Studio).
 * sepzok.web is injected by the host web-search plugin (web.search space).
 * Unpaired / unauthorized / plugin not applied → no bridge; do not hardcode search API keys.
 *
 * Ops 在云端配置 CLOUD_WSA_API_KEY；设备用登录 session 同步 gateway connection
 * `sepzok-web`。禁止在应用内硬编码搜索 API Key。
 *
 * set_meta({
 *   requestedCapabilities: [{
 *     connectionId: 'sepzok-web',
 *     capabilities: ['web_search', 'news_headlines'],
 *     description: '联网搜索与时效新闻',
 *   }],
 * })
 *
 * Studio Agent：list_capabilities → call_capability('sepzok-web', 'web_search', …)
 * 须设置 → 本机互联 为 Agent 授权 sepzok-web。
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
  if (!q) throw new Error('需要搜索关键词 query')
  if (hasSepzokWeb()) {
    return sepzok.web.search({ query: q, count: opts && opts.count })
  }
  if (!hasSepzokCapability()) {
    throw new Error(
      '当前无联网搜索桥（未配对网关或未注入）。请配对本机互联后在 RunView/Studio 预览使用；并确认已登录线上服务、网关已同步 sepzok-web、用户已授权。',
    )
  }
  return sepzok.capability.invoke('sepzok-web', 'web_search', {
    body: { query: q, count: (opts && opts.count) || 8 },
  })
}

/**
 * 时效新闻（近 24h；云端映射腾讯 WSA 时间窗）
 * @param {string} query
 * @param {{ count?: number }} [opts]
 */
async function newsHeadlines(query, opts) {
  var q = String(query || '').trim()
  if (!q) throw new Error('需要新闻关键词 query')
  if (hasSepzokWeb() && typeof sepzok.web.news === 'function') {
    return sepzok.web.news({ query: q, count: opts && opts.count })
  }
  if (!hasSepzokCapability()) {
    throw new Error('当前无 sepzok.capability / sepzok.web（预览页或未授权）')
  }
  return sepzok.capability.invoke('sepzok-web', 'news_headlines', {
    body: { query: q, count: (opts && opts.count) || 8 },
  })
}

async function renderSearchResults(container, query) {
  var el = typeof container === 'string' ? document.querySelector(container) : container
  if (!el) return
  el.textContent = '搜索中…'
  try {
    var data = await webSearch(query, { count: 8 })
    var results = (data && data.results) || []
    if (!results.length) {
      el.textContent = '无结果（或云端未配置 CLOUD_WSA_API_KEY）'
      return
    }
    el.innerHTML = ''
    for (var i = 0; i < results.length; i++) {
      var r = results[i]
      var a = document.createElement('a')
      a.href = r.url || '#'
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = r.title || r.url || '无标题'
      var p = document.createElement('p')
      p.textContent = r.snippet || ''
      var div = document.createElement('div')
      div.appendChild(a)
      div.appendChild(p)
      el.appendChild(div)
    }
  } catch (err) {
    var msg = err instanceof Error ? err.message : String(err)
    el.textContent = '搜索失败：' + msg
  }
}

void renderSearchResults
void newsHeadlines
