/**
 * Local chapter continuation queue. Runs while the app is open;
 * pending jobs restore from storage after reopen.
 */
;(function (global) {
  var running = false
  var currentCancel = null
  var listeners = []

  function emit() {
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i]()
      } catch (e) {}
    }
  }

  function onChange(fn) {
    listeners.push(fn)
    return function () {
      listeners = listeners.filter(function (f) {
        return f !== fn
      })
    }
  }

  function enqueue(projectId, count) {
    var n = Math.max(1, Math.min(20, Number(count) || 1))
    var q = StoryStore.getQueue()
    for (var i = 0; i < n; i++) {
      q.push({
        id: StoryStore.uid('job'),
        projectId: projectId,
        status: 'pending',
        error: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
    }
    StoryStore.saveQueue(q)
    StoryStore.setMeta({ paused: false })
    emit()
    kick()
  }

  function setPaused(paused) {
    StoryStore.setMeta({ paused: Boolean(paused) })
    if (paused && currentCancel) {
      try {
        currentCancel()
      } catch (e) {}
      currentCancel = null
    }
    emit()
    if (!paused) kick()
  }

  function retryJob(jobId) {
    var q = StoryStore.getQueue()
    var job = q.find(function (j) {
      return j.id === jobId
    })
    if (!job) return
    job.status = 'pending'
    job.error = ''
    job.updatedAt = Date.now()
    StoryStore.saveQueue(q)
    StoryStore.setMeta({ paused: false })
    emit()
    kick()
  }

  function clearFinished() {
    var q = StoryStore.getQueue().filter(function (j) {
      return j.status !== 'done'
    })
    StoryStore.saveQueue(q)
    emit()
  }

  function updateJob(jobId, patch) {
    var q = StoryStore.getQueue()
    for (var i = 0; i < q.length; i++) {
      if (q[i].id === jobId) {
        Object.assign(q[i], patch, { updatedAt: Date.now() })
        break
      }
    }
    StoryStore.saveQueue(q)
    emit()
  }

  function kick() {
    if (running) return
    if (StoryStore.getMeta().paused) return
    var next = StoryStore.getQueue().find(function (j) {
      return j.status === 'pending'
    })
    if (!next) return
    running = true
    runJob(next).finally(function () {
      running = false
      currentCancel = null
      kick()
    })
  }

  function runJob(job) {
    return new Promise(function (resolve) {
      var project = StoryStore.getProject(job.projectId)
      if (!project) {
        updateJob(job.id, { status: 'failed', error: '项目不存在' })
        resolve()
        return
      }
      if (!StoryAi.hasChatStream()) {
        updateJob(job.id, { status: 'failed', error: StoryAi.capabilityHint() })
        resolve()
        return
      }

      updateJob(job.id, { status: 'running', error: '' })
      var chapterIndex = (project.chapters || []).length
      var messages = StoryAi.buildChapterMessages(project, chapterIndex)
      var acc = ''

      var handle = StoryAi.streamChat({
        messages: messages,
        onDelta: function (t) {
          acc += t
        },
        onDone: function (p) {
          var text = (p && p.text) || acc
          var parsed = StoryAi.parseChapterOutput(text)
          project = StoryStore.getProject(job.projectId)
          if (!project) {
            updateJob(job.id, { status: 'failed', error: '项目已删除' })
            resolve()
            return
          }
          project.chapters = project.chapters || []
          project.chapters.push({
            id: StoryStore.uid('ch'),
            title: parsed.title,
            body: parsed.body,
            createdAt: Date.now(),
          })
          StoryStore.upsertProject(project)
          updateJob(job.id, { status: 'done', error: '' })
          resolve()
        },
        onError: function (err) {
          updateJob(job.id, {
            status: 'failed',
            error: err || '生成失败',
          })
          resolve()
        },
      })
      currentCancel = handle.cancel
    })
  }

  // Resume pending after load
  setTimeout(function () {
    kick()
  }, 0)

  global.StoryQueue = {
    enqueue: enqueue,
    setPaused: setPaused,
    retryJob: retryJob,
    clearFinished: clearFinished,
    onChange: onChange,
    kick: kick,
  }
})(typeof window !== 'undefined' ? window : globalThis)
