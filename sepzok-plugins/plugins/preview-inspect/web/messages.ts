import type { PluginMessageBundle } from '../../../src/lib/i18n/pluginMessages'

export const previewInspectMessages: PluginMessageBundle = {
  'zh-CN': {
    'previewInspect.pick': '点选元素',
    'previewInspect.pick.hint': '在预览里点选一个元素，然后描述想怎么改。按 Esc 取消。',
    'previewInspect.dialog.title': '描述修改',
    'previewInspect.field.note': '怎么改',
    'previewInspect.send': '发给 Agent 修改',
    'previewInspect.cancel': '取消',
    'previewInspect.close': '关闭',
    'previewInspect.error.title': '点选失败',
    'previewInspect.error.notReady': '预览还未就绪，请稍候再试。',
    'previewInspect.error.badReport': '预览返回的元素信息无法识别，请重试。',
    'previewInspect.error.sendFailed': '发送失败，请重试。',
  },
  en: {
    'previewInspect.pick': 'Pick an element',
    'previewInspect.pick.hint': 'Click an element in the preview, then describe the change. Press Esc to cancel.',
    'previewInspect.dialog.title': 'Describe the change',
    'previewInspect.field.note': 'What to change',
    'previewInspect.send': 'Send to Agent',
    'previewInspect.cancel': 'Cancel',
    'previewInspect.close': 'Close',
    'previewInspect.error.title': 'Picking failed',
    'previewInspect.error.notReady': 'The preview is not ready yet. Please try again shortly.',
    'previewInspect.error.badReport': 'The preview returned element info that could not be read. Please try again.',
    'previewInspect.error.sendFailed': 'Failed to send. Please try again.',
  },
}
