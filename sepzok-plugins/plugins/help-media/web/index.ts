import { definePlugin, type PluginManifest } from '../../../packages/plugin-api/src/index.ts'

const manifest = {
  "id": "help-media",
  "apiVersion": "1",
  "distribution": "open",
  "status": "active",
  "delivery": "compiled",
  "storeSafe": true,
  "license": "MIT",
  "provides": [
    "help.illustrated"
  ]
} satisfies PluginManifest

export const plugin = definePlugin({
  manifest,
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: manifest.id, method }
  },
})
