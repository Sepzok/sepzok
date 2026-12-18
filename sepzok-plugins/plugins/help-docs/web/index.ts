import { definePlugin, type PluginManifest } from '../../../packages/plugin-api/src/index.ts'

const manifest = {
  "id": "help-docs",
  "apiVersion": "1",
  "distribution": "open",
  "status": "active",
  "delivery": "compiled",
  "storeSafe": true,
  "license": "MIT",
  "provides": [
    "help.docs"
  ]
} satisfies PluginManifest

export const plugin = definePlugin({
  manifest,
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: manifest.id, method }
  },
})
