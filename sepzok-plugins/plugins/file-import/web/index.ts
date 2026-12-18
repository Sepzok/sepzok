import { definePlugin, type PluginManifest } from '../../../packages/plugin-api/src/index.ts'
import manifestJson from '../plugin.json' with { type: 'json' }

const manifest = manifestJson as PluginManifest

export const plugin = definePlugin({
  manifest,
  api: { methods: [], events: [] },
  async call() {
    throw new Error('file-import has no host-callable methods')
  },
})