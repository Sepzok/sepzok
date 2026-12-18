import { speechEngineNativeErrorMark } from '../speech/engineNotReady.ts'

/**
 * Classic-script snippet installed inside the capability IIFE:
 * window.sepzok.speech (record / speak / recognize / recognizeStream).
 * record() posts to the parent (native AudioRecord on installed Android).
 */

export function installSpeechBridge(): string {
  return `
  /* Thin helpers — Sepzok cloud /v1/speech (OpenSpeech key stays server-side) */
  function unwrapSpeechPayload(result) {
    var seen = [];
    function walk(value) {
      if (!value || typeof value !== 'object' || seen.indexOf(value) >= 0) return null;
      seen.push(value);
      if (typeof value.text === 'string' || typeof value.audioBase64 === 'string' ||
          (value.utterances && value.utterances.length >= 0 && Array.isArray(value.utterances))) {
        return value;
      }
      return walk(value.result) || walk(value.data) || walk(value.body);
    }
    return walk(result) || {};
  }

  var recordPending = Object.create(null);
  var recordSeq = 0;
  var recordChunkListeners = Object.create(null);
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-speech-record') return;
    if (data.type === 'response') {
      var entry = recordPending[data.id];
      if (!entry) return;
      delete recordPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'chunk') {
      var sid = data.sessionId ? String(data.sessionId) : '';
      var onChunk = sid && recordChunkListeners[sid];
      if (typeof onChunk === 'function') {
        try { onChunk(data); } catch (e) { /* ignore */ }
      }
      return;
    }
    if (data.type === 'prefs-changed') {
      providerChangeListeners.slice().forEach(function (fn) {
        try { fn(); } catch (e) { /* ignore */ }
      });
    }
  });

  var providerChangeListeners = [];

  function formatSpeechInvokeError(err, kind) {
    var raw = err && err.message ? String(err.message) : String(err || '');
    var isTts = kind === 'tts';
    if (!raw.trim()) return isTts ? '语音合成失败，请再试。' : '语音识别失败，请再试。';
    if (/缺少 text/i.test(raw)) {
      return isTts
        ? '朗读参数未传到本机引擎。请更新应用后重试，或先在设置 → 语音试朗读。'
        : '识别参数未传到本机引擎。请更新应用后重试。';
    }
    if (/缺少 audioBase64/i.test(raw)) {
      return '识别参数未传到本机引擎。请更新应用后重试。';
    }
    if (/emotion_engine_missing|情感朗读引擎|情感朗读还没就绪|模型文件不完整，请重新下载/i.test(raw)) {
      return '情感朗读还没就绪。请到设置 → 语音打开「情感朗读引擎」。';
    }
    if (/${speechEngineNativeErrorMark()}|尚未链接|engine_missing|engine_not_installed|语音引擎尚未|还没有语音引擎|本机语音引擎尚未就绪/i.test(raw)) {
      return isTts
        ? '本机朗读引擎尚未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。'
        : '本机识别引擎尚未就绪。请到设置 → 语音下载识别模型，或切换为豆包云识别。';
    }
    if (/尚未加载语音合成|还没有语音合成包/i.test(raw)) {
      return '请先下载并选用本机朗读模型（设置 → 语音）。';
    }
    if (/尚未加载语音识别|还没有语音识别包/i.test(raw)) {
      return '请先下载并选用本机识别模型（设置 → 语音）。';
    }
    if (/未返回音频|empty_audio|豆包语音合成未返回/i.test(raw)) {
      return '语音合成未返回音频，请换供应商或稍后再试。';
    }
    if (/text_too_long|合成文本过长/i.test(raw)) {
      return isTts ? '这段文字太长，请缩短后再朗读。' : raw;
    }
    if (/unknown_emotion|未知情感/i.test(raw)) {
      return '没有这个情感。';
    }
    if (/emotion.unsupported|不支持情感|当前朗读方式不支持情感/i.test(raw)) {
      return '当前朗读方式不支持情感，请换一种朗读或去掉情感。';
    }
    if (/style.unsupported|不支持语气说明|当前云端合成不支持语气说明/i.test(raw)) {
      return '当前朗读方式不支持语气说明，请换云端朗读或去掉语气说明。';
    }
    if (/style_too_long|语气说明过长|语气说明太长/i.test(raw)) {
      return '语气说明太长，请缩短后再试。';
    }
    if (raw.length > 96) {
      return isTts
        ? '语音合成失败，请到设置 → 语音检查供应商与模型。'
        : '语音识别失败，请到设置 → 语音检查供应商与模型。';
    }
    return raw;
  }

  function callRecord(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++recordSeq;
      recordPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-speech-record',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete recordPending[id];
        reject(err);
      }
    });
  }

  if (typeof window.requestHostPermission !== 'function') {
    window.requestHostPermission = function (name) {
      var group = name || 'microphone';
      if (group !== 'microphone') return Promise.resolve('unsupported');
      return callRecord('requestPermission', { name: 'microphone' });
    };
  }
  if (typeof window.openHostAppSettings !== 'function') {
    window.openHostAppSettings = function () {
      return callRecord('openSettings');
    };
  }

  window.sepzok.speech = {
    record: function () {
      return callRecord('start').then(function (started) {
        var sessionId = started && started.sessionId;
        if (!sessionId) throw new Error('无法打开麦克风');
        return {
          stop: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('stop', { sessionId: sessionId });
          },
          cancel: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('cancel', { sessionId: sessionId });
          },
          snapshot: function () { return callRecord('snapshot', { sessionId: sessionId }); },
          // Live RMS 0–1 for meters / noise apps. Prefer this over iframe getUserMedia.
          level: function () {
            return callRecord('level', { sessionId: sessionId }).then(function (row) {
              var n = row && typeof row.rms === 'number' ? row.rms : 0;
              return n > 0 ? n : 0;
            }).catch(function () { return 0; });
          },
          // Live data grades: rms / bars / samples. Spectrum & pitch: DIY from samples.
          probe: function (opts) {
            var params = Object.assign({ sessionId: sessionId }, opts || {});
            return callRecord('probe', params);
          },
          // L4 push stream. One subscriber per session; call stop on the handle to unsubscribe.
          subscribe: function (opts) {
            var o = opts || {};
            if (recordChunkListeners[sessionId]) {
              return Promise.reject(new Error('录音流已有订阅，请先退订'));
            }
            return callRecord('subscribe', {
              sessionId: sessionId,
              hopMs: o.hopMs,
              format: o.format
            }).then(function (started) {
              var onChunk = typeof o.onChunk === 'function' ? o.onChunk : function () {};
              recordChunkListeners[sessionId] = onChunk;
              return {
                hopMs: started && started.hopMs,
                format: started && started.format,
                stop: function () {
                  delete recordChunkListeners[sessionId];
                  return callRecord('unsubscribe', { sessionId: sessionId });
                }
              };
            });
          },
          unsubscribe: function () {
            delete recordChunkListeners[sessionId];
            return callRecord('unsubscribe', { sessionId: sessionId });
          }
        };
      });
    },
    speak: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-speech', 'speech_synthesis', {
        text: opts.text,
        speaker: opts.speaker,
        emotion: opts.emotion,
        emotionScale: opts.emotionScale,
        style: opts.style,
        speed: opts.speed,
        format: opts.format,
        pin: opts.pin === true
      }).then(function (result) {
        var data = unwrapSpeechPayload(result);
        var b64 = data.audioBase64;
        var mime = data.mimeType || 'audio/mpeg';
        if (!b64) throw new Error('豆包语音合成未返回音频');
        return {
          dataUrl: 'data:' + mime + ';base64,' + b64,
          speaker: data.speaker,
          mimeType: mime
        };
      }).catch(function (err) {
        throw new Error(formatSpeechInvokeError(err, 'tts'));
      });
    },
    prepare: function (items) {
      var list = Array.isArray(items) ? items : [];
      var ready = 0;
      var pending = 0;
      var tasks = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i] || {};
        var text = String(item.text || '').trim();
        if (!text) continue;
        pending += 1;
        tasks.push(window.sepzok.speech.speak({
          text: text,
          speaker: item.speaker,
          emotion: item.emotion,
          emotionScale: item.emotionScale,
          style: item.style,
          speed: item.speed,
          format: item.format,
          pin: true
        }).then(function () {
          ready += 1;
        }));
      }
      return Promise.all(tasks).then(function () {
        return { ready: ready, pending: pending };
      });
    },
    recognize: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-speech', 'speech_recognize', {
        audioBase64: opts.audioBase64,
        format: opts.format,
        sampleRate: opts.sampleRate
      }).then(function (result) {
        var data = unwrapSpeechPayload(result);
        return {
          text: data.text || '',
          utterances: data.utterances || []
        };
      }).catch(function (err) {
        throw new Error(formatSpeechInvokeError(err, 'asr'));
      });
    },
    getProviders: function (kind) {
      return callRecord('getSpeechProviders', { kind: kind || 'asr' });
    },
    selectProvider: function (kind, pluginId) {
      return callRecord('selectSpeechProvider', {
        kind: kind || 'asr',
        pluginId: pluginId
      });
    },
    getSpeakers: function () {
      return callRecord('getSpeakers');
    },
    selectSpeaker: function (speakerId) {
      return callRecord('selectSpeaker', { speakerId: speakerId });
    },
    getEmotions: function () {
      return callRecord('getEmotions');
    },
    selectEmotion: function (emotionId) {
      return callRecord('selectEmotion', { emotionId: emotionId });
    },
    onProvidersChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      providerChangeListeners.push(listener);
      return function () {
        var idx = providerChangeListeners.indexOf(listener);
        if (idx >= 0) providerChangeListeners.splice(idx, 1);
      };
    },
    listen: function (options) {
      var opts = options || {};
      var inner = null;
      var stopWanted = false;
      var cancelWanted = false;
      var stopOnce = null;
      var started = window.sepzok.speech.record().then(function (rec) {
        if (cancelWanted) {
          if (rec && typeof rec.cancel === 'function') rec.cancel();
          return null;
        }
        var timer = 0;
        var busy = false;
        var stopped = false;
        var lastPcm = 0;
        var MIN_PCM = 12800;
        var GROW_PCM = 5760;
        function recognizeClip(wav) {
          return window.sepzok.speech.recognize({
            audioBase64: wav.audioBase64,
            format: wav.format || 'wav',
            sampleRate: wav.sampleRate || 16000
          });
        }
        function tick() {
          if (stopped || busy || typeof rec.snapshot !== 'function') return;
          busy = true;
          Promise.resolve(rec.snapshot()).then(function (wav) {
            if (stopped || !wav || !wav.audioBase64) return;
            var pcm = typeof wav.pcmBytes === 'number' ? wav.pcmBytes : 0;
            if (pcm && pcm < MIN_PCM) return;
            if (pcm && lastPcm && pcm - lastPcm < GROW_PCM) return;
            return recognizeClip(wav).then(function (result) {
              if (stopped) return;
              if (pcm) lastPcm = pcm;
              var text = result && result.text ? String(result.text) : '';
              if (text && opts.onPartial) opts.onPartial(text);
            });
          }).catch(function () {
            /* live preview must not surface mid-utterance errors */
          }).then(function () {
            busy = false;
          });
        }
        function stopInner() {
          if (stopOnce) return stopOnce;
          stopped = true;
          if (timer) clearInterval(timer);
          timer = 0;
          stopOnce = Promise.resolve(rec.stop()).then(function (wav) {
            return recognizeClip(wav).then(function (result) {
              if (opts.onFinal) opts.onFinal(result.text || '', result.utterances);
              return result;
            });
          }).catch(function (err) {
            if (opts.onError) opts.onError(err && err.message ? err.message : String(err));
            throw err;
          });
          return stopOnce;
        }
        timer = setInterval(tick, 650);
        tick();
        inner = {
          stop: stopInner,
          cancel: function () {
            stopped = true;
            if (timer) clearInterval(timer);
            timer = 0;
            rec.cancel();
          }
        };
        if (stopWanted) return stopInner();
        return inner;
      });
      return {
        stop: function () {
          stopWanted = true;
          if (inner && typeof inner.stop === 'function') return inner.stop();
          return started.then(function (value) {
            if (value && typeof value.stop === 'function') return value.stop();
            return value;
          });
        },
        cancel: function () {
          cancelWanted = true;
          stopWanted = true;
          if (inner && typeof inner.cancel === 'function') inner.cancel();
        }
      };
    },
    recognizeStream: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invokeStream(
        'sepzok-speech',
        'speech_recognize',
        {
          audioBase64: opts.audioBase64,
          format: opts.format,
          sampleRate: opts.sampleRate
        },
        {
          onDelta: function (delta) {
            var ev = null;
            try { ev = JSON.parse(delta); } catch (e) { return; }
            if (!ev || !ev.type) return;
            if (ev.type === 'partial' && opts.onPartial) opts.onPartial(ev.text || '');
            else if (ev.type === 'final' && opts.onFinal) opts.onFinal(ev.text || '', ev.utterances);
            else if (ev.type === 'error' && opts.onError) opts.onError(ev.message || ev.error || 'asr_error');
          },
          onDone: opts.onDone,
          onError: opts.onError
        }
      );
    }
  };`
}
