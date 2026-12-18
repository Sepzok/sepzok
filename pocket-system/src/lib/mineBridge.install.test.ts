import { HOST_PLUGIN_UNITS } from './capability/hostPlugins.assembled.ts'
import { currentMineBridge } from './mineBridge.ts'

const unit = HOST_PLUGIN_UNITS.find((item) => item.plugin.id === 'node-mine')
if (!unit?.registration.install) throw new Error('mine host unit missing')
if (!currentMineBridge()) unit.registration.install()
