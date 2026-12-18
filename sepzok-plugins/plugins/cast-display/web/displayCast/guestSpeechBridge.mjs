/**
 * Thin sepzok.speech stub for the display guest iframe.
 * Posts to the parent page; does not call sepzok.capability or tell users to open settings.
 */

function injectGuestSpeechStub(html) {
  var stub =
    '<script>(function(){window.sepzok=window.sepzok||{};' +
    'var pending=Object.create(null);var seq=0;' +
    'window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.source!=="sepzok-speech-record")return;' +
    'if(d.type!=="response")return;var e=pending[d.id];if(!e)return;delete pending[d.id];' +
    'if(d.error)e.reject(new Error(d.error));else e.resolve(d.result);});' +
    'function call(method,params){return new Promise(function(resolve,reject){var id=++seq;pending[id]={resolve:resolve,reject:reject};' +
    'try{parent.postMessage({source:"sepzok-speech-record",type:"request",id:id,method:method,params:params||{}},"*");}' +
    'catch(err){delete pending[id];reject(err);}})};' +
    'function failReady(){return Promise.reject(new Error("设备内语音还没准备好"));}' +
    'window.sepzok.speech={' +
    'record:function(){return call("start").then(function(started){var sid=started&&started.sessionId;if(!sid)throw new Error("打不开麦克风");' +
    'return{stop:function(){return call("stop",{sessionId:sid});},cancel:function(){return call("cancel",{sessionId:sid});},' +
    'snapshot:function(){return call("snapshot",{sessionId:sid});}};});},' +
    'speak:function(opts){opts=opts||{};return call("speak",opts).then(function(data){var b64=data&&data.audioBase64;if(!b64)throw new Error("朗读没有返回音频");' +
    'return{dataUrl:"data:"+(data.mimeType||"audio/wav")+";base64,"+b64,mimeType:data.mimeType||"audio/wav"};});},' +
    'recognize:function(opts){opts=opts||{};return call("recognize",opts).then(function(data){return{text:(data&&data.text)||"",utterances:(data&&data.utterances)||[]};});},' +
    'prepare:function(items){var list=Array.isArray(items)?items:[];var ready=0;var tasks=[];' +
    'for(var i=0;i<list.length;i++){var t=String((list[i]||{}).text||"").trim();if(!t)continue;' +
    'tasks.push(window.sepzok.speech.speak({text:t,speed:list[i].speed}).then(function(){ready+=1;}));}' +
    'return Promise.all(tasks).then(function(){return{ready:ready,pending:tasks.length};});},' +
    'getProviders:function(kind){return call("getSpeechProviders",{kind:kind||"asr"});},' +
    'selectProvider:function(kind,pluginId){return call("selectSpeechProvider",{kind:kind||"asr",pluginId:pluginId});},' +
    'getSpeakers:function(){return call("getSpeakers");},' +
    'selectSpeaker:function(speakerId){return call("selectSpeaker",{speakerId:speakerId});},' +
    'getEmotions:function(){return call("getEmotions");},' +
    'selectEmotion:function(emotionId){return call("selectEmotion",{emotionId:emotionId});},' +
    'onProvidersChange:function(){return function(){};},' +
    'listen:function(options){var opts=options||{};return window.sepzok.speech.record().then(function(rec){var timer=0;var busy=false;var stopped=false;var lastPcm=0;' +
    'function clip(wav){return window.sepzok.speech.recognize({audioBase64:wav.audioBase64,format:wav.format||"wav",sampleRate:wav.sampleRate||16000});}' +
    'function tick(){if(stopped||busy||typeof rec.snapshot!=="function")return;busy=true;' +
    'Promise.resolve(rec.snapshot()).then(function(wav){if(stopped||!wav||!wav.audioBase64)return;var pcm=typeof wav.pcmBytes==="number"?wav.pcmBytes:0;' +
    'if(pcm&&pcm<12800)return;if(pcm&&lastPcm&&pcm-lastPcm<5760)return;return clip(wav).then(function(result){if(stopped)return;if(pcm)lastPcm=pcm;var text=result&&result.text?String(result.text):"";if(text&&opts.onPartial)opts.onPartial(text);});})' +
    '.catch(function(){}).then(function(){busy=false;});}' +
    'timer=setInterval(tick,650);tick();' +
    'return{stop:function(){stopped=true;if(timer)clearInterval(timer);return Promise.resolve(rec.stop()).then(function(wav){return clip(wav).then(function(result){if(opts.onFinal)opts.onFinal(result.text||"",result.utterances);return result;});});},' +
    'cancel:function(){stopped=true;if(timer)clearInterval(timer);rec.cancel();}};});},' +
    'recognizeStream:function(options){var opts=options||{};return window.sepzok.speech.recognize(opts).then(function(result){if(opts.onFinal)opts.onFinal(result.text||"",result.utterances);if(opts.onDone)opts.onDone();return result;});}' +
    '};' +
    'if(typeof window.requestHostPermission!=="function"){window.requestHostPermission=function(name){if(name&&name!=="microphone")return Promise.resolve("unsupported");return call("requestPermission",{name:"microphone"});};}' +
    'void failReady;' +
    '})();</' +
    'script>'
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, function (open) {
      return open + stub
    })
  }
  return stub + html
}

export { injectGuestSpeechStub }

export function getInjectGuestSpeechStubJs() {
  return injectGuestSpeechStub.toString() + '\n'
}
