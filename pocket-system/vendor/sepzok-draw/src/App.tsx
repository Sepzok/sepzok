import { DrawShell } from './shell/DrawShell'
import type { DrawHost } from './shell/host'

const host: DrawHost = { kind: 'standalone' }

export function App() {
  return <DrawShell host={host} />
}
