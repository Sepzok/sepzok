import { definePlugin, type PluginManifest } from '../../../packages/plugin-api/src/index.ts'
import manifest from '../plugin.json' with { type: 'json' }
import { templates } from './catalog.ts'

export const plugin = definePlugin({
  manifest: manifest as PluginManifest,
  api: { methods: [{ name: 'list', caller: 'host' }], events: [] },
  async call() {
    return templates
  },
})
