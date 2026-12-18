import type { AiProviderConfig } from '../types'

/**
 * 「添加自定义提供方」的初始草稿：不预填任何厂商的服务地址与模型。
 * 服务地址为空、模型列表为空是合法中间态，由编辑页提示用户补全。
 */
export function buildCustomProviderDraft(
  id: string,
  name: string,
): AiProviderConfig {
  return {
    id,
    kind: 'chat_completions',
    name,
    baseUrl: '',
    apiKey: '',
    models: [],
  }
}

/** 服务地址未填写时返回 true，编辑页据此显示补全提示。 */
export function customProviderNeedsBaseUrl(provider: {
  kind: string
  baseUrl?: string
}): boolean {
  return (
    (provider.kind === 'chat_completions' || provider.kind === 'messages') &&
    !provider.baseUrl?.trim()
  )
}
