import type { PluginMessageBundle } from '../../../../src/lib/i18n/pluginMessages.ts'
import { castDisplayEn } from './en.ts'
import { castDisplayZh } from './zh-CN.ts'

export const messages: PluginMessageBundle = { 'zh-CN': castDisplayZh, en: castDisplayEn }
