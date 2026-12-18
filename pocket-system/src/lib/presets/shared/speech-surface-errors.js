/**
 * Map host/gateway speech errors to short copy for demo light apps.
 * Keep technical detail in issue journal — not in toast/banner.
 */
(function (global) {
  function technical(err) {
    if (err && err.message) return String(err.message);
    return String(err || '');
  }

  function formatSpeechSurfaceError(err, kind) {
    var raw = technical(err).trim();
    var isTts = kind === 'tts';
    if (!raw) return isTts ? '合成失败，请再试。' : '识别失败，请再试。';

    if (/emotion_engine_missing|情感朗读引擎|情感朗读还没就绪|模型文件不完整，请重新下载/i.test(raw)) {
      return '情感朗读还没就绪。请到设置 → 语音打开「情感朗读引擎」。';
    }
    if (/sherpa-onnx|尚未链接|engine_missing|engine_not_installed|语音引擎尚未|还没有语音引擎|本机语音引擎尚未就绪/i.test(raw)) {
      return isTts
        ? '本机朗读引擎尚未就绪。请到设置 → 语音下载朗读模型，或切换为豆包云合成。'
        : '本机识别引擎尚未就绪。请到设置 → 语音下载识别模型，或切换为豆包云识别。';
    }
    if (/尚未加载语音合成|还没有语音合成包|testTtsNeedDownload/i.test(raw)) {
      return '请先下载并选用本机朗读模型（设置 → 语音）。';
    }
    if (/尚未加载语音识别|还没有语音识别包|testAsrNeedDownload/i.test(raw)) {
      return '请先下载并选用本机识别模型（设置 → 语音）。';
    }
    if (/needAi|登录|配对|网关|sepzok-speech|未授权|not_paired|syncNotPaired/i.test(raw)) {
      return isTts
        ? '当前无法合成：请登录并配对本机互联，或到设置 → 语音下载离线模型。'
        : '当前无法识别：请登录并配对本机互联，或到设置 → 语音下载离线模型。';
    }
    if (/缺少 text|需要合成|testTtsNeedText/i.test(raw)) return '请先输入要朗读的文字。';
    if (/未返回音频|no audio|empty_audio|豆包语音合成未返回/i.test(raw)) {
      return '合成未返回音频，请换供应商或稍后再试。';
    }
    if (/network|fetch failed|Failed to fetch|没下载成功|下载失败|HTTP\s*5/i.test(raw)) {
      return '网络不稳定，请稍后重试。';
    }
    if (raw.length > 96) {
      return isTts
        ? '合成失败，请到设置 → 语音检查供应商与模型。'
        : '识别失败，请到设置 → 语音检查供应商与模型。';
    }
    return raw;
  }

  global.formatSpeechSurfaceError = formatSpeechSurfaceError;
})(typeof window !== 'undefined' ? window : globalThis);
