import { definePlugin, type PluginManifest } from 'sepzok-plugin-api'

const manifest = {
  id: 'points-subscription',
  apiVersion: '1',
  distribution: 'open',
  status: 'active',
  delivery: 'compiled',
  storeSafe: true,
  license: 'MIT',
  provides: ['points.subscription'],
  requires: ['points-quota'],
} satisfies PluginManifest

export const plugin = definePlugin({
  manifest,
  api: { methods: [{ name: 'ping', caller: 'host' }], events: [] },
  async call(method) {
    return { id: manifest.id, method }
  },
})