/**
 * Voice-first hold-to-talk for official chat light apps.
 * Host capture only (sepzok.speech.record) — never iframe getUserMedia.
 */
(function (global) {
  function hasRecognize() {
    return (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.recognize === 'function'
    )
  }

  async function startWavRecording() {
    if (
      typeof sepzok !== 'undefined' &&
      sepzok.speech &&
      typeof sepzok.speech.record === 'function'
    ) {
      return sepzok.speech.record()
    }
    throw new Error(
      '当前无宿主麦采集。请授权 sepzok-speech；勿在轻应用 iframe 里 getUserMedia。',
    )
  }

  function mount(opts) {
    var textarea = opts.textarea
    if (!textarea || !textarea.parentNode) return { setDisabled: function () {} }
    var onStatus = opts.onStatus || function () {}
    var onDraft = opts.onDraft || function () {}
    var voiceOk = hasRecognize()
    var mode = voiceOk ? 'voice' : 'text'
    var rec = null
    var preparing = false
    var sessionGen = 0
    var pendingAfterStart = 'none'
    var disabled = false
    var recognizing = false
    var liveText = ''
    var liveTimer = 0
    var liveBusy = false
    var liveLastPcm = 0
    var LIVE_MIN_PCM = 12800
    var LIVE_GROW_PCM = 5760

    function stopLivePump() {
      if (liveTimer) clearInterval(liveTimer)
      liveTimer = 0
      liveBusy = false
      liveLastPcm = 0
    }

    function startLivePump(session) {
      stopLivePump()
      liveText = ''
      if (!session || typeof session.snapshot !== 'function' || !hasRecognize()) return
      function tick() {
        if (liveBusy || !rec) return
        liveBusy = true
        Promise.resolve(session.snapshot()).then(function (wav) {
          if (!rec || !wav || !wav.audioBase64) return
          var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0
          if (pcm && pcm < LIVE_MIN_PCM) return
          if (pcm && liveLastPcm && pcm - liveLastPcm < LIVE_GROW_PCM) return
          return sepzok.speech.recognize(wav).then(function (result) {
            if (!rec) return
            if (pcm) liveLastPcm = pcm
            var text = String((result && result.text) || '').trim()
            if (text) {
              liveText = text
              syncHoldLabel()
            }
          })
        }).catch(function () {
          /* live preview must not surface mid-utterance errors */
        }).then(function () {
          liveBusy = false
        })
      }
      liveTimer = setInterval(tick, 650)
      tick()
    }

    var wrap = document.createElement('div')
    wrap.className = 'vf-composer'
    var voiceRow = document.createElement('div')
    voiceRow.className = 'vf-voice-row'
    var btnKb = document.createElement('button')
    btnKb.type = 'button'
    btnKb.className = 'btn btn-ghost vf-side'
    btnKb.textContent = '键盘'
    var hold = document.createElement('button')
    hold.type = 'button'
    hold.className = 'vf-hold'
    hold.textContent = '按住说话'
    voiceRow.appendChild(btnKb)
    voiceRow.appendChild(hold)

    var textRow = document.createElement('div')
    textRow.className = 'vf-text-row'
    var btnMic = document.createElement('button')
    btnMic.type = 'button'
    btnMic.className = 'btn btn-ghost vf-side'
    btnMic.textContent = '语音'
    textarea.parentNode.insertBefore(wrap, textarea)
    if (voiceOk) textRow.appendChild(btnMic)
    textRow.appendChild(textarea)
    wrap.appendChild(voiceRow)
    wrap.appendChild(textRow)

    var note = document.createElement('p')
    note.className = 'vf-note'
    note.textContent = '预览或未授权语音时请用键盘输入。'
    if (!voiceOk) wrap.appendChild(note)

    function holdLabelText() {
      var live = String(liveText || '').trim()
      if (recognizing) return live || '识别中…'
      if (rec) return live || '松开结束'
      return '按住说话'
    }

    function syncHoldLabel() {
      hold.textContent = holdLabelText()
      var live = Boolean(String(liveText || '').trim())
      hold.classList.toggle('has-live', live && (!!rec || recognizing))
      hold.classList.remove('is-preparing')
    }

    function sync() {
      var showVoice = voiceOk && mode === 'voice'
      voiceRow.hidden = !showVoice
      textRow.hidden = showVoice
      hold.disabled = disabled || recognizing
      btnKb.disabled = disabled || recognizing || !!rec
      btnMic.disabled = disabled || recognizing
      syncHoldLabel()
    }

    function fail(msg) {
      onStatus(msg, 'error')
    }

    async function stopAndRecognize() {
      var session = rec
      rec = null
      preparing = false
      stopLivePump()
      hold.classList.remove('is-recording', 'is-preparing')
      if (!session) {
        liveText = ''
        sync()
        return
      }
      recognizing = true
      sync()
      try {
        var wav = await Promise.resolve(session.stop())
        var result = await sepzok.speech.recognize(wav)
        var text = String((result && result.text) || result || '').trim()
        if (!text) {
          fail('听写未识别，请再说一次')
          mode = 'voice'
          return
        }
        var cur = String(textarea.value || '').trim()
        textarea.value = cur ? cur + ' ' + text : text
        mode = 'text'
        onStatus('', '')
        onDraft()
      } catch (err) {
        fail(err instanceof Error ? err.message : '录音或识别失败')
        mode = 'voice'
      } finally {
        recognizing = false
        liveText = ''
        hold.textContent = '按住说话'
        hold.classList.remove('is-busy')
        sync()
      }
    }

    async function startRec(gen) {
      if (disabled || recognizing) {
        preparing = false
        sync()
        return
      }
      onStatus('', '')
      try {
        var session = await startWavRecording()
        var pending = pendingAfterStart
        if (sessionGen !== gen || pending === 'cancel') {
          session.cancel()
          preparing = false
          sync()
          return
        }
        rec = session
        preparing = false
        startLivePump(session)
        hold.classList.add('is-recording')
        syncHoldLabel()
        if (pending === 'stop') {
          void stopAndRecognize()
          return
        }
        sync()
      } catch (err) {
        preparing = false
        fail(err instanceof Error ? err.message : '需允许使用麦克风')
        sync()
      }
    }

    hold.addEventListener('pointerdown', function (e) {
      if (disabled || recognizing) return
      e.preventDefault()
      try { hold.setPointerCapture(e.pointerId) } catch (err) { /* ignore */ }
      sessionGen += 1
      pendingAfterStart = 'none'
      preparing = true
      sync()
      void startRec(sessionGen)
    })
    hold.addEventListener('pointerup', function () {
      if (!rec) {
        pendingAfterStart = 'stop'
        return
      }
      void stopAndRecognize()
    })
    hold.addEventListener('pointercancel', function () {
      pendingAfterStart = 'cancel'
      sessionGen += 1
      if (rec) rec.cancel()
      rec = null
      preparing = false
      stopLivePump()
      liveText = ''
      hold.classList.remove('is-recording', 'is-preparing')
      hold.textContent = '按住说话'
      sync()
    })
    btnKb.addEventListener('click', function () {
      mode = 'text'
      sync()
    })
    btnMic.addEventListener('click', function () {
      mode = 'voice'
      sync()
    })
    sync()
    return {
      setDisabled: function (on) {
        disabled = !!on
        sync()
      },
    }
  }

  global.PocketVoiceInput = { hasRecognize: hasRecognize, mount: mount }
})(typeof window !== 'undefined' ? window : this)
