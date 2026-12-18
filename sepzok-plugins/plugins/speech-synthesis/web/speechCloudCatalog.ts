import { registerPluginCatalogMeta } from '../../../src/lib/capability/pluginCatalogRegistry.ts'

registerPluginCatalogMeta('speech-tts', {
  groupId: 'speech',
  groupOrder: 40,
  order: 30,
  parentId: 'speech-tts-facade',
  dependsOn: ['speech-tts-facade', 'account'],
  manageMode: 'conditional',
  settingsPage: 'speech',
  tier: 'primary',
})