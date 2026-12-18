/**
 * Experimental Mac Node stand-in: run + store, plus nearby replica and mine circle.
 * The core process in apps/macos-shell/server.ts does not load this file.
 */
import { install as installMine } from '../../node-mine/host/macosCircle.ts'
import { createMacosHost, holdMacosProcess, openMacosServer } from '../../../apps/macos-shell/host.ts'
import { install as installReplica } from './macosReplica.ts'

const started = createMacosHost(process.env)
holdMacosProcess(started.releaseLock)
const gate = installMine(started.host, {
  E2E_MINE_PEER_ORIGINS: process.env.E2E_MINE_PEER_ORIGINS,
})
const server = openMacosServer(started.host, started.releaseLock)
installReplica(server, {
  host: started.host,
  gate,
  peerOwnerToken: process.env.PEER_OWNER_TOKEN,
})
server.listen(started.host.port, started.host.bindHost, () => {
  console.log(
    `macos-shell replica http://${started.host.bindHost}:${started.host.port} bind=${started.host.bindHost}`,
  )
})
