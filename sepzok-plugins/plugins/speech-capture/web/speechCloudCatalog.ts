import { registerPluginCatalogMeta } from '../../../src/lib/capability/pluginCatalogRegistry.ts'

registerPluginCatalogMeta('speech-asr', {
  groupId: 'speech',
  groupOrder: 40,
  order: 20,
  parentId: 'speech-asr-facade',
  dependsOn: ['speech-asr-facade', 'speech-mic', 'account'],
  manageMode: 'conditional',
  settingsPage: 'speech',
  tier: 'primary',
})