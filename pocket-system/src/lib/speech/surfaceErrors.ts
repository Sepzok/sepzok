/** User-facing speech invoke errors (settings + light-app bridge). */
import { isSpeechEngineNotReadyText } from './engineNotReady.ts'
export function formatSpeechInvokeError(err: unknown, kind: 'tts' | 'asr'): string {
  const raw =
    err instanceof Error
      ? err.message || err.name || 'Error'
      : String(err ?? '')
  const isTts = kind === 'tts'
  if (!raw.trim()) {
    return isTts ? '语音合成失败，请再试。' : '语音识别失败，请再试。'
  }
  if (/缺少 text/i.test(raw)) {
    return isTts
      ? '朗读参数未传到本机引擎。请更新应用后重试，或先在设置 → 语音试朗读。'
      : '识别参数未传到本机引擎。请更新应用后重试。'
  }
  if (/缺少 audioBase64/i.test(raw)) {
    return '识别参数未传到本机引擎。请更新应用后重试。'
  }
  if (
    /emotion_engine_missing|情感朗读引擎|情感朗读还没就绪|模型文件不完整，请重新下载/i.test(
      raw,
    )
  ) {
    return '情感朗读还没就绪。请到设置 → 语音打开「情感朗读引擎」。'
  }
  if (isSpeechEngineNotReadyText(raw)) {
    return isTts
      ? '本机朗读引擎尚未就绪。请打开设置 → 语音，先下载上方「语音引擎」，或下载任一离线朗读模型。'
      : '本机识别引擎尚未就绪。请打开设置 → 语音，先下载上方「语音引擎」，或下载任一离线识别模型。'
  }
  if (
    /needs_manual_start|engine_stuck|手动启动|无响应，请完全退出/i.test(raw)
  ) {
    return isTts
      ? '本机朗读已停止。请到设置 → 语音手动启动；若提示无响应，请完全退出应用后再打开。'
      : '本机识别已停止。请到设置 → 语音手动启动；若提示无响应，请完全退出应用后再打开。'
  }
  if (/尚未加载语音合成|还没有语音合成包/i.test(raw)) {
    return '请先下载并选用本机朗读模型（设置 → 语音）。'
  }
  if (/尚未加载语音识别|还没有语音识别包/i.test(raw)) {
    return '请先下载并选用本机识别模型（设置 → 语音）。'
  }
  if (/host slot unavailable: speech\.asr/i.test(raw)) {
    return '语音识别暂不可用：请到设置 → 语音检查识别方式（云端登录，或下载并启用本机识别模型）。'
  }
  if (/host slot unavailable: speech\.tts/i.test(raw)) {
    return '语音合成暂不可用：请到设置 → 语音检查朗读方式（云端登录，或下载并启用本机朗读模型）。'
  }
  if (/wired provider "[^"]+" is not ready/i.test(raw)) {
    return '所选语音方式尚未就绪：请到设置 → 语音重新选择识别 / 朗读方式。'
  }
  if (/multiple providers/i.test(raw)) {
    return '有多个语音方式可选：请到设置 → 语音选定一种。'
  }
  if (/未返回音频|empty_audio|豆包语音合成未返回/i.test(raw)) {
    return '语音合成未返回音频，请换供应商或稍后再试。'
  }
  if (/text_too_long|合成文本过长/i.test(raw)) {
    return isTts ? '这段文字太长，请缩短后再朗读。' : raw
  }
  if (/unknown_emotion|未知情感|没有这个情感/i.test(raw)) {
    return '没有这个情感。'
  }
  if (/emotion.unsupported|不支持情感/i.test(raw)) {
    return '当前朗读方式不支持情感。'
  }
  if (/style.unsupported|不支持语气说明|当前云端合成不支持语气说明/i.test(raw)) {
    return '当前朗读方式不支持语气说明。'
  }
  if (/style_too_long|语气说明过长|语气说明太长/i.test(raw)) {
    return '语气说明太长，请缩短后再试。'
  }
  if (raw.length > 96) {
    return isTts
      ? '语音合成失败，请到设置 → 语音检查供应商与模型。'
      : '语音识别失败，请到设置 → 语音检查供应商与模型。'
  }
  return raw
}

export function isSpeechEngineBusyError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    if (String((err as { code?: unknown }).code || '') === 'engine_busy') return true
  }
  const raw =
    err instanceof Error ? err.message || err.name : String(err ?? '')
  return /engine_busy|语音朗读正在运行|语音识别正在运行/.test(raw)
}

export function isOnDeviceNeedsManualStart(err: unknown): boolean {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: unknown }).code || '')
    if (code === 'needs_manual_start' || code === 'engine_stuck') return true
  }
  const raw =
    err instanceof Error ? err.message || err.name : String(err ?? '')
  return /needs_manual_start|engine_stuck|手动启动|无响应，请完全退出/i.test(raw)
}
