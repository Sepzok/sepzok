import { HOST_PLUGIN_UNITS } from './capability/hostPlugins.assembled.ts'

const nearbyUnit = HOST_PLUGIN_UNITS.find((unit) => unit.plugin.id === 'node-nearby')
if (!nearbyUnit?.registration.install) throw new Error('node.nearby host unit missing')
nearbyUnit.registration.install()
