/**
 * story-local LLM helpers (sepzok.ai.chat / chatStream).
 */
;(function (global) {
  function hasAi() {
    return typeof sepzok !== 'undefined' && sepzok.ai
  }

  function hasChatStream() {
    return hasAi() && typeof sepzok.ai.chatStream === 'function'
  }

  function capabilityHint() {
    return '宿主 AI 未就绪：请配对网关并授权 chat_completions。预览环境常见无桥。'
  }

  function buildOutlineMessages(project) {
    return [
      {
        role: 'system',
        content:
          '你是中文网文策划助手。根据用户提供的钩子与人物，输出简洁大纲（分 3～8 个情节点，每点一行）。不要写正文。',
      },
      {
        role: 'user',
        content:
          '标题：' +
          (project.title || '') +
          '\n钩子：' +
          (project.hook || '（无）') +
          '\n人物：' +
          (project.characters || '（无）') +
          '\n请生成大纲。',
      },
    ]
  }

  function buildChapterMessages(project, chapterIndex) {
    var prev = []
    var chapters = project.chapters || []
    for (var i = 0; i < chapters.length && i < chapterIndex; i++) {
      var c = chapters[i]
      if (c && c.body) {
        prev.push('第' + (i + 1) + '章「' + (c.title || '') + '」摘要：' + c.body.slice(0, 400))
      }
    }
    var n = chapterIndex + 1
    return [
      {
        role: 'system',
        content:
          '你是中文小说作者。根据设定与前文，写下一章正文（800～1500 字）。先输出一行标题：标题：xxx，然后空一行再写正文。不要解释。',
      },
      {
        role: 'user',
        content:
          '标题：' +
          (project.title || '') +
          '\n钩子：' +
          (project.hook || '') +
          '\n人物：' +
          (project.characters || '') +
          '\n大纲：' +
          (project.outline || '') +
          '\n已有章节：\n' +
          (prev.length ? prev.join('\n') : '（尚无）') +
          '\n请写第' +
          n +
          '章。',
      },
    ]
  }

  function parseChapterOutput(text) {
    var raw = String(text || '').trim()
    var title = '第?章'
    var body = raw
    var m = raw.match(/^标题[：:]\s*(.+)\s*\n+([\s\S]*)$/)
    if (m) {
      title = m[1].trim() || title
      body = m[2].trim()
    }
    return { title: title, body: body }
  }

  /**
   * @param {{ messages: object[], onDelta?: Function, onDone?: Function, onError?: Function }} opts
   * @returns {{ cancel: Function }}
   */
  function streamChat(opts) {
    var o = opts || {}
    if (!hasChatStream()) {
      if (o.onError) o.onError(capabilityHint())
      return { cancel: function () {} }
    }
    return sepzok.ai.chatStream({
      messages: o.messages || [],
      onDelta: o.onDelta,
      onDone: o.onDone,
      onError: o.onError,
    })
  }

  async function chatOnce(messages) {
    if (!hasAi() || typeof sepzok.ai.chat !== 'function') {
      throw new Error(capabilityHint())
    }
    var result = await sepzok.ai.chat({ messages: messages })
    var data = (result && result.result && result.result.data) || (result && result.data) || result
    var content =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
    if (typeof content === 'string' && content.trim()) return content.trim()
    if (typeof data === 'string') return data
    throw new Error('模型返回为空或格式无法解析')
  }

  global.StoryAi = {
    hasAi: hasAi,
    hasChatStream: hasChatStream,
    capabilityHint: capabilityHint,
    buildOutlineMessages: buildOutlineMessages,
    buildChapterMessages: buildChapterMessages,
    parseChapterOutput: parseChapterOutput,
    streamChat: streamChat,
    chatOnce: chatOnce,
  }
})(typeof window !== 'undefined' ? window : globalThis)
