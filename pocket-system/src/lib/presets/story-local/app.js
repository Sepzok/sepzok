/**
 * 本机小说 — commercial novel desk
 * library → project → setup → chapters → writer/reader → queue → share
 */
;(function () {
  var root = document.getElementById('app')
  var toastEl = document.getElementById('toast')
  var state = {
    screen: 'library',
    projectId: null,
    chapterId: null,
    streamHandle: null,
    draftText: '',
    writing: false,
  }

  function installKeyboardAssist() {
    if (window.__sepzokLayoutAssistInjected) return
    window.__sepzokLayoutAssistInjected = true
    var doc = document.documentElement
    function apply() {
      var vv = window.visualViewport
      if (!vv) {
        doc.style.setProperty('--vvh', window.innerHeight + 'px')
        doc.style.setProperty('--vv-offset-top', '0px')
        return
      }
      doc.style.setProperty('--vvh', vv.height + 'px')
      doc.style.setProperty('--vv-offset-top', vv.offsetTop + 'px')
    }
    apply()
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', apply)
      window.visualViewport.addEventListener('scroll', apply)
    }
    window.addEventListener('resize', apply)
    document.addEventListener('focusin', function (e) {
      var t = e.target
      if (!(t instanceof HTMLElement)) return
      if (!t.matches('input, textarea, select, [contenteditable="true"]')) return
      apply()
      window.setTimeout(function () {
        t.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
      }, 120)
    })
  }

  function toast(msg, kind) {
    toastEl.textContent = msg || ''
    toastEl.hidden = !msg
    toastEl.classList.remove('is-ok', 'is-err', 'is-busy')
    if (kind === 'ok') toastEl.classList.add('is-ok')
    else if (kind === 'error') toastEl.classList.add('is-err')
    else if (kind === 'busy') toastEl.classList.add('is-busy')
    if (msg) {
      clearTimeout(toast._t)
      toast._t = setTimeout(function () {
        toastEl.hidden = true
      }, 3000)
    }
  }

  function go(screen, patch) {
    if (state.streamHandle && state.streamHandle.cancel) {
      try {
        state.streamHandle.cancel()
      } catch (e) {}
      state.streamHandle = null
    }
    state.writing = false
    state.screen = screen
    if (patch) Object.assign(state, patch)
    render()
  }

  function currentProject() {
    return state.projectId ? StoryStore.getProject(state.projectId) : null
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function formatWhen(ts) {
    try {
      return new Date(ts).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch (e) {
      return ''
    }
  }

  function wordCount(p) {
    var n = 0
    ;(p.chapters || []).forEach(function (c) {
      n += String((c && c.body) || '').length
    })
    return n
  }

  function aiPill() {
    if (StoryAi.hasChatStream()) {
      return '<span class="pill is-ok">流式写作就绪</span>'
    }
    return '<span class="pill is-err">宿主 AI 未就绪</span>'
  }

  function aiBannerHtml() {
    if (StoryAi.hasChatStream()) return ''
    return (
      '<div class="banner" role="status">' +
      escapeHtml(StoryAi.capabilityHint()) +
      '</div>'
    )
  }

  function topbar(opts) {
    var o = opts || {}
    if (o.wide) {
      return (
        '<header class="top is-wide">' +
        '<div class="top-brand">' +
        (o.brand ? '<p class="brand">' + escapeHtml(o.brand) + '</p>' : '') +
        '<h1>' +
        escapeHtml(o.title || '') +
        '</h1></div>' +
        '<div class="top-actions">' +
        (o.actions || '') +
        '</div></header>'
      )
    }
    return (
      '<header class="top is-centered">' +
      (o.back
        ? '<button type="button" class="btn btn-ghost btn-icon" data-back="' +
          o.back +
          '" aria-label="返回">←</button>'
        : '<span class="btn-icon-spacer"></span>') +
      '<h1>' +
      escapeHtml(o.title || '') +
      '</h1>' +
      '<span class="btn-icon-spacer"></span></header>'
    )
  }

  function statusLabel(status) {
    if (status === 'pending') return '等待中'
    if (status === 'running') return '写作中'
    if (status === 'done') return '已完成'
    if (status === 'failed') return '失败'
    return status || '未知'
  }

  function renderLibrary() {
    var projects = StoryStore.listProjects()
    var q = StoryStore.getQueue()
    var pending = q.filter(function (j) {
      return j.status === 'pending' || j.status === 'running'
    }).length
    var totalWords = 0
    projects.forEach(function (p) {
      totalWords += wordCount(p)
    })

    var cards = projects.length
      ? projects
          .map(function (p) {
            var ch = p.chapters ? p.chapters.length : 0
            return (
              '<button type="button" class="card" data-open="' +
              escapeHtml(p.id) +
              '">' +
              '<div class="card-row"><strong>' +
              escapeHtml(p.title) +
              '</strong>' +
              (p.isSeed ? '<span class="badge">示例</span>' : '') +
              '</div>' +
              '<span class="meta">' +
              ch +
              ' 章 · 约 ' +
              wordCount(p) +
              ' 字 · ' +
              formatWhen(p.updatedAt || p.createdAt) +
              '</span>' +
              (p.hook
                ? '<span class="meta">' + escapeHtml(String(p.hook).slice(0, 56)) + (p.hook.length > 56 ? '…' : '') + '</span>'
                : '') +
              '</button>'
            )
          })
          .join('')
      : '<p class="empty">书架还是空的。点下方「新建故事」开始写作；数据只保存在本机。</p>'

    root.innerHTML =
      topbar({
        wide: true,
        brand: '本机小说',
        title: '我的书架',
        actions:
          aiPill() +
          (StoryStore.hasSeedProject()
            ? '<button type="button" class="btn btn-quiet" id="btn-clear-seed">清除示例</button>'
            : ''),
      }) +
      aiBannerHtml() +
      '<main class="main">' +
      '<p class="lead">本地写作台：设定与大纲、流式写章、续写队列、导出分享。经宿主 AI，不写死密钥。</p>' +
      '<div class="stats">' +
      '<div class="stat"><strong>' +
      projects.length +
      '</strong><span>故事</span></div>' +
      '<div class="stat"><strong>' +
      totalWords +
      '</strong><span>字数</span></div>' +
      '<div class="stat"><strong>' +
      pending +
      '</strong><span>队列</span></div>' +
      '</div>' +
      '<div class="stack">' +
      cards +
      '</div>' +
      '<p class="colophon">本机小说 · 数据只在本机</p>' +
      '</main>' +
      '<footer class="bar">' +
      '<button type="button" class="btn btn-primary" id="btn-new">新建故事</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-queue">续写队列' +
      (pending ? ' · ' + pending : '') +
      '</button></footer>'

    document.getElementById('btn-new').onclick = function () {
      var p = StoryStore.createProject('新故事')
      toast('已创建故事', 'ok')
      go('project', { projectId: p.id })
    }
    document.getElementById('btn-queue').onclick = function () {
      go('queue')
    }
    var clearSeed = document.getElementById('btn-clear-seed')
    if (clearSeed) {
      clearSeed.onclick = function () {
        StoryStore.clearSeedProjects()
        toast('已清除示例故事', 'ok')
        render()
      }
    }
    root.querySelectorAll('[data-open]').forEach(function (el) {
      el.onclick = function () {
        go('project', { projectId: el.getAttribute('data-open') })
      }
    })
  }

  function renderProject() {
    var p = currentProject()
    if (!p) {
      go('library')
      return
    }
    var chCount = p.chapters ? p.chapters.length : 0
    root.innerHTML =
      topbar({ title: p.title || '故事', back: 'library' }) +
      aiBannerHtml() +
      '<main class="main">' +
      '<p class="lead">' +
      (p.hook
        ? escapeHtml(String(p.hook).slice(0, 100)) + (p.hook.length > 100 ? '…' : '')
        : '还没有一句话钩子。先去设定里写一句，再写章会更稳。') +
      '</p>' +
      '<div class="stats">' +
      '<div class="stat"><strong>' +
      chCount +
      '</strong><span>章节</span></div>' +
      '<div class="stat"><strong>' +
      wordCount(p) +
      '</strong><span>字数</span></div>' +
      '<div class="stat"><strong>' +
      (p.outline ? '有' : '无') +
      '</strong><span>大纲</span></div>' +
      '</div>' +
      '<div class="stack">' +
      '<button type="button" class="card" id="nav-setup"><strong>设定与大纲</strong><span>钩子、人物、情节点；可流式生成大纲</span></button>' +
      '<button type="button" class="card" id="nav-chapters"><strong>章节与写作</strong><span>' +
      chCount +
      ' 章 · 流式写下一章或加入队列</span></button>' +
      '<button type="button" class="card" id="nav-share"><strong>导出分享</strong><span>全文文本经系统分享出口发出</span></button>' +
      '<button type="button" class="card danger" id="nav-delete"><strong>删除故事</strong><span>不可恢复</span></button>' +
      '</div></main>'

    document.getElementById('nav-setup').onclick = function () {
      go('setup')
    }
    document.getElementById('nav-chapters').onclick = function () {
      go('chapters')
    }
    document.getElementById('nav-share').onclick = function () {
      go('share')
    }
    document.getElementById('nav-delete').onclick = function () {
      if (!confirm('确定删除「' + p.title + '」？此操作不可恢复。')) return
      StoryStore.deleteProject(p.id)
      go('library', { projectId: null })
      toast('已删除故事', 'ok')
    }
    bindBack()
  }

  function renderSetup() {
    var p = currentProject()
    if (!p) {
      go('library')
      return
    }
    root.innerHTML =
      topbar({ title: '设定与大纲', back: 'project' }) +
      '<main class="main form">' +
      '<label>标题<input id="f-title" value="' +
      escapeHtml(p.title) +
      '" maxlength="80" /></label>' +
      '<label>一句话钩子<textarea id="f-hook" rows="3" maxlength="400">' +
      escapeHtml(p.hook) +
      '</textarea></label>' +
      '<label>人物<textarea id="f-chars" rows="4" maxlength="2000">' +
      escapeHtml(p.characters) +
      '</textarea></label>' +
      '<label>大纲<textarea id="f-outline" rows="9" maxlength="8000">' +
      escapeHtml(p.outline) +
      '</textarea></label>' +
      '<div id="stream-box" class="stream" hidden></div>' +
      '</main>' +
      '<footer class="bar">' +
      '<button type="button" class="btn btn-ghost" id="btn-save">保存</button>' +
      '<button type="button" class="btn btn-primary" id="btn-gen-outline">流式生成大纲</button>' +
      '</footer>'

    function collect() {
      p.title = document.getElementById('f-title').value.trim() || p.title
      p.hook = document.getElementById('f-hook').value
      p.characters = document.getElementById('f-chars').value
      p.outline = document.getElementById('f-outline').value
      StoryStore.upsertProject(p)
    }

    document.getElementById('btn-save').onclick = function () {
      collect()
      toast('设定已保存', 'ok')
    }
    document.getElementById('btn-gen-outline').onclick = function () {
      collect()
      var box = document.getElementById('stream-box')
      var outlineEl = document.getElementById('f-outline')
      var btn = document.getElementById('btn-gen-outline')
      box.hidden = false
      box.classList.add('is-live')
      box.innerHTML = '<p class="stream-kicker"><span class="status-dot"></span>生成中</p>'
      var body = document.createElement('div')
      body.id = 'stream-body'
      box.appendChild(body)
      state.draftText = ''
      btn.disabled = true
      toast('正在生成大纲…', 'busy')
      state.streamHandle = StoryAi.streamChat({
        messages: StoryAi.buildOutlineMessages(p),
        onDelta: function (t) {
          state.draftText += t
          body.textContent = state.draftText
          outlineEl.value = state.draftText
        },
        onDone: function (payload) {
          var text = (payload && payload.text) || state.draftText
          outlineEl.value = text
          p.outline = text
          StoryStore.upsertProject(p)
          btn.disabled = false
          box.classList.remove('is-live')
          state.streamHandle = null
          toast('大纲已写入', 'ok')
        },
        onError: function (err) {
          btn.disabled = false
          box.classList.remove('is-live')
          state.streamHandle = null
          toast(err || '生成失败', 'error')
        },
      })
    }
    bindBack()
  }

  function renderChapters() {
    var p = currentProject()
    if (!p) {
      go('library')
      return
    }
    var list = (p.chapters || [])
      .map(function (c, i) {
        var preview = String(c.body || '').replace(/\s+/g, ' ').slice(0, 52)
        return (
          '<button type="button" class="card" data-ch="' +
          escapeHtml(c.id) +
          '"><div class="card-row"><strong>第' +
          (i + 1) +
          '章 · ' +
          escapeHtml(c.title || '无标题') +
          '</strong></div><span class="meta">' +
          escapeHtml(preview) +
          (preview.length >= 52 ? '…' : '') +
          '</span></button>'
        )
      })
      .join('')

    root.innerHTML =
      topbar({ title: '章节', back: 'project' }) +
      aiBannerHtml() +
      '<main class="main">' +
      '<p class="lead">点开章节可编辑正文；流式写作会边生成边显示在下方稿纸。</p>' +
      '<div class="stack">' +
      (list || '<p class="empty">还没有章节。用下方「流式写下一章」开笔，或加入续写队列批量生成。</p>') +
      '</div>' +
      '<div id="stream-box" class="stream" hidden></div>' +
      '</main>' +
      '<footer class="bar col">' +
      '<button type="button" class="btn btn-primary" id="btn-write">流式写下一章</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-enqueue">加入续写队列（3 章）</button>' +
      '</footer>'

    root.querySelectorAll('[data-ch]').forEach(function (el) {
      el.onclick = function () {
        go('reader', { chapterId: el.getAttribute('data-ch') })
      }
    })
    document.getElementById('btn-enqueue').onclick = function () {
      StoryQueue.enqueue(p.id, 3)
      toast('已加入 3 章到续写队列', 'ok')
      go('queue')
    }
    document.getElementById('btn-write').onclick = function () {
      var box = document.getElementById('stream-box')
      var btn = document.getElementById('btn-write')
      box.hidden = false
      box.classList.add('is-live')
      box.innerHTML = '<p class="stream-kicker"><span class="status-dot"></span>正在写下一章</p>'
      var body = document.createElement('div')
      body.id = 'stream-body'
      box.appendChild(body)
      state.draftText = ''
      btn.disabled = true
      toast('流式写作中…', 'busy')
      var idx = (p.chapters || []).length
      state.streamHandle = StoryAi.streamChat({
        messages: StoryAi.buildChapterMessages(p, idx),
        onDelta: function (t) {
          state.draftText += t
          body.textContent = state.draftText
          box.scrollTop = box.scrollHeight
        },
        onDone: function (payload) {
          var text = (payload && payload.text) || state.draftText
          var parsed = StoryAi.parseChapterOutput(text)
          p = StoryStore.getProject(p.id)
          p.chapters = p.chapters || []
          var ch = {
            id: StoryStore.uid('ch'),
            title: parsed.title,
            body: parsed.body,
            createdAt: Date.now(),
          }
          p.chapters.push(ch)
          StoryStore.upsertProject(p)
          btn.disabled = false
          box.classList.remove('is-live')
          state.streamHandle = null
          toast('新章已写入', 'ok')
          go('reader', { chapterId: ch.id })
        },
        onError: function (err) {
          btn.disabled = false
          box.classList.remove('is-live')
          state.streamHandle = null
          toast(err || '生成失败', 'error')
        },
      })
    }
    bindBack()
  }

  function renderReader() {
    var p = currentProject()
    if (!p) {
      go('library')
      return
    }
    var ch = (p.chapters || []).find(function (c) {
      return c.id === state.chapterId
    })
    if (!ch) {
      go('chapters')
      return
    }
    root.innerHTML =
      topbar({ title: ch.title || '章节', back: 'chapters' }) +
      '<main class="main form">' +
      '<label>标题<input id="f-ctitle" value="' +
      escapeHtml(ch.title) +
      '" maxlength="120" /></label>' +
      '<label>正文<textarea id="f-cbody" rows="16">' +
      escapeHtml(ch.body) +
      '</textarea></label>' +
      '</main>' +
      '<footer class="bar">' +
      '<button type="button" class="btn btn-primary" id="btn-save-ch">保存章节</button>' +
      '</footer>'

    document.getElementById('btn-save-ch').onclick = function () {
      ch.title = document.getElementById('f-ctitle').value.trim() || ch.title
      ch.body = document.getElementById('f-cbody').value
      StoryStore.upsertProject(p)
      toast('章节已保存', 'ok')
    }
    bindBack()
  }

  function renderQueue() {
    var paused = Boolean(StoryStore.getMeta().paused)
    var jobs = StoryStore.getQueue()
    var rows = jobs.length
      ? jobs
          .map(function (j) {
            var proj = StoryStore.getProject(j.projectId)
            return (
              '<div class="card static">' +
              '<div class="card-row"><strong>' +
              escapeHtml((proj && proj.title) || '未知故事') +
              '</strong>' +
              '<span class="job-status is-' +
              escapeHtml(j.status) +
              '">' +
              escapeHtml(statusLabel(j.status)) +
              '</span></div>' +
              '<span class="meta">' +
              formatWhen(j.updatedAt || j.createdAt) +
              (j.error ? ' · ' + escapeHtml(j.error) : '') +
              '</span>' +
              (j.status === 'failed'
                ? '<button type="button" class="btn btn-ghost" style="margin-top:8px;flex:none" data-retry="' +
                  escapeHtml(j.id) +
                  '">重试</button>'
                : '') +
              '</div>'
            )
          })
          .join('')
      : '<p class="empty">队列为空。在章节页可「加入续写队列」。应用被关闭后，等待中的任务会保留，再次打开继续跑。</p>'

    root.innerHTML =
      topbar({ title: '续写队列', back: 'library' }) +
      aiBannerHtml() +
      '<main class="main"><p class="lead">后台按顺序流式写章。可暂停；失败项可重试。</p><div class="stack">' +
      rows +
      '</div></main>' +
      '<footer class="bar">' +
      '<button type="button" class="btn btn-ghost" id="btn-pause">' +
      (paused ? '继续队列' : '暂停队列') +
      '</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-clear-done">清除已完成</button>' +
      '</footer>'

    document.getElementById('btn-pause').onclick = function () {
      StoryQueue.setPaused(!paused)
      toast(paused ? '队列已继续' : '队列已暂停', 'ok')
      render()
    }
    document.getElementById('btn-clear-done').onclick = function () {
      StoryQueue.clearFinished()
      toast('已清除完成项', 'ok')
      render()
    }
    root.querySelectorAll('[data-retry]').forEach(function (el) {
      el.onclick = function () {
        StoryQueue.retryJob(el.getAttribute('data-retry'))
        toast('已重新排队', 'ok')
        render()
      }
    })
    bindBack()
  }

  async function renderShare() {
    var p = currentProject()
    if (!p) {
      go('library')
      return
    }
    var text = buildExportText(p)
    root.innerHTML =
      topbar({ title: '导出分享', back: 'project' }) +
      '<main class="main">' +
      '<p class="lead">导出全文为文本，经 sepzok.share.send 调起系统分享。预览环境可能无桥，会诚实提示。</p>' +
      '<pre class="preview">' +
      escapeHtml(text.slice(0, 1400)) +
      (text.length > 1400 ? '\n…' : '') +
      '</pre></main>' +
      '<footer class="bar">' +
      '<button type="button" class="btn btn-primary" id="btn-share">分享全文</button>' +
      '</footer>'

    document.getElementById('btn-share').onclick = async function () {
      if (!window.sepzok || !sepzok.share || typeof sepzok.share.send !== 'function') {
        toast('当前无 sepzok.share（请在 RunView / APK 使用）', 'error')
        return
      }
      try {
        toast('打开分享出口…', 'busy')
        var full = buildExportText(p)
        var result = await sepzok.share.send({
          title: p.title || '本机小说',
          text: full.slice(0, 8000),
          file: {
            name: (p.title || 'story') + '.txt',
            mimeType: 'text/plain',
            dataUrl:
              'data:text/plain;charset=utf-8;base64,' +
              btoa(unescape(encodeURIComponent(full))),
          },
        })
        toast('分享完成（' + (result && result.mode ? result.mode : 'ok') + '）', 'ok')
      } catch (err) {
        toast(err instanceof Error ? err.message : String(err), 'error')
      }
    }
    bindBack()
  }

  function buildExportText(p) {
    var lines = [
      '# ' + (p.title || '未命名'),
      '',
      '## 钩子',
      p.hook || '',
      '',
      '## 人物',
      p.characters || '',
      '',
      '## 大纲',
      p.outline || '',
      '',
    ]
    ;(p.chapters || []).forEach(function (c, i) {
      lines.push('## 第' + (i + 1) + '章 ' + (c.title || ''))
      lines.push('')
      lines.push(c.body || '')
      lines.push('')
    })
    return lines.join('\n')
  }

  function bindBack() {
    root.querySelectorAll('[data-back]').forEach(function (el) {
      el.onclick = function () {
        go(el.getAttribute('data-back'))
      }
    })
  }

  function render() {
    if (state.screen === 'library') renderLibrary()
    else if (state.screen === 'project') renderProject()
    else if (state.screen === 'setup') renderSetup()
    else if (state.screen === 'chapters') renderChapters()
    else if (state.screen === 'reader') renderReader()
    else if (state.screen === 'queue') renderQueue()
    else if (state.screen === 'share') renderShare()
  }

  StoryQueue.onChange(function () {
    if (state.screen === 'queue' || state.screen === 'library') render()
  })

  installKeyboardAssist()
  var seeded = StoryStore.ensureSeed()
  if (seeded) toast('已放入示例故事「雨巷书铺」', 'ok')
  render()
})()
